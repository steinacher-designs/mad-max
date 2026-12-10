import { useMemo, useRef, useEffect, useState } from 'react';
import { Canvas, useThree, useFrame, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, Html, Edges, GizmoHelper, GizmoViewport } from '@react-three/drei';
import * as THREE from 'three';
import { useStore } from '../store';
import type { Part, Operation, Face, EdgeKey, Project } from '../core/types';
import { partAABB, unionAABB, localToWorld, worldToLocal, faceNormal } from '../core/geom';
import { explodeOffsets } from './explode';
import { useTheme } from './pink';

const selCol = () => (document.body.classList.contains('pink') ? '#ffd0ea' : '#f5c451');

function ClearColor() {
  const theme = useTheme();
  const gl = useThree(st => st.gl);
  useEffect(() => { gl.setClearColor(theme === 'pink' ? '#ffe3f1' : theme === 'at' ? '#e6f0f9' : theme === 'mad' ? '#3a2418' : '#f7f6f3'); }, [theme, gl]);
  return null;
}

THREE.Object3D.DEFAULT_UP.set(0, 0, 1);

// ---------- prozedurale Holztextur (maßstäblich: 1 Kachel ≈ 900 mm) ----------
const TILE_MM = 900;
const texCache = new Map<string, THREE.Texture>();
function shade(hex: string, f: number) { const c = new THREE.Color(hex); c.offsetHSL(0, 0, f); return '#' + c.getHexString(); }
function woodTexture(color: string, grain: boolean, rotate = false): THREE.Texture {
  const key = color + grain + rotate;
  if (texCache.has(key)) return texCache.get(key)!;
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = color; g.fillRect(0, 0, S, S);
  let seed = color.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) % 233280;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  if (grain) {
    // breite, weiche Farbbahnen (Lamellen/Jahrringe) + feine Poren
    for (let i = 0; i < 14; i++) { const y = rnd() * S, h = 8 + rnd() * 40; g.fillStyle = shade(color, (rnd() - 0.5) * 0.06); g.globalAlpha = 0.5; g.fillRect(0, y, S, h); }
    g.globalAlpha = 1;
    for (let i = 0; i < 160; i++) {
      const y0 = rnd() * S, amp = 1 + rnd() * 4, freq = 60 + rnd() * 140, ph = rnd() * 6;
      g.strokeStyle = `rgba(70,40,18,${0.04 + rnd() * 0.1})`; g.lineWidth = 0.4 + rnd() * 1.4; g.beginPath();
      for (let x = 0; x <= S; x += 6) g.lineTo(x, y0 + Math.sin(x / freq + ph) * amp + Math.sin(x / 23 + i) * 0.6);
      g.stroke();
    }
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(60,35,15,${0.05 + rnd() * 0.08})`; g.fillRect(rnd() * S, rnd() * S, 2 + rnd() * 6, 0.8); }
  } else {
    const d = g.getImageData(0, 0, S, S);
    for (let i = 0; i < d.data.length; i += 4) { const n = (rnd() - 0.5) * 8; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; }
    g.putImageData(d, 0, 0);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (rotate) { t.center.set(0.5, 0.5); t.rotation = Math.PI / 2; }
  texCache.set(key, t);
  return t;
}
const scaledCache = new Map<string, THREE.Texture>();
/** Textur mit Wiederholung passend zur Bauteilgröße → Maserung überall gleich groß */
function scaledTexture(base: THREE.Texture, L: number, W: number, rotate: boolean): THREE.Texture {
  const rx = Math.max(0.2, Math.round((L / TILE_MM) * 20) / 20), ry = Math.max(0.2, Math.round((W / TILE_MM) * 20) / 20);
  const key = base.uuid + rx + '|' + ry;
  if (scaledCache.has(key)) return scaledCache.get(key)!;
  const t = base.clone();
  t.needsUpdate = true;
  if (rotate) t.repeat.set(ry, rx); else t.repeat.set(rx, ry);
  scaledCache.set(key, t);
  return t;
}

export const EDGE_COLORS: Record<string, string> = { ABS: '#2f6fdf', PVC: '#4b8be8', Furnier: '#c08a3e', Massivholzanleimer: '#8a5a2b', HPL: '#6b6b6b', Gehrung: '#a040a0', Fase: '#a040a0', Rundung: '#a040a0', Profil: '#a040a0' };

function partMatrix(p: Part): THREE.Matrix4 {
  const f = p.frame;
  const m = new THREE.Matrix4();
  m.makeBasis(new THREE.Vector3(...f.x), new THREE.Vector3(...f.y), new THREE.Vector3(...f.z));
  m.setPosition(...f.origin);
  return m;
}

function OpMesh({ part, op }: { part: Part; op: Operation }) {
  const n = faceNormal(op.face);
  const inward = new THREE.Vector3(-n[0], -n[1], -n[2]);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), inward);
  if (op.kind === 'drill') {
    const depth = op.through ? THREE.MathUtils.clamp(op.depth, 0.1, 1e5) : op.depth;
    const c = new THREE.Vector3(...op.at).addScaledVector(inward, depth / 2);
    const col = op.hardwareId ? '#1d4ed8' : op.through ? '#b91c1c' : '#111111';
    return <mesh position={c} quaternion={q} renderOrder={2}><cylinderGeometry args={[op.diameter / 2, op.diameter / 2, depth + 0.4, 20]} /><meshBasicMaterial color={col} depthTest={true} /></mesh>;
  }
  if (op.kind === 'groove') {
    const a = new THREE.Vector3(...op.from), b = new THREE.Vector3(...op.to);
    const L = a.distanceTo(b);
    const mid = a.clone().add(b).multiplyScalar(0.5).addScaledVector(inward, op.depth / 2);
    const dir = b.clone().sub(a).normalize();
    const side = new THREE.Vector3().crossVectors(dir, inward).normalize();
    const m = new THREE.Matrix4().makeBasis(dir, inward, side);
    const quat = new THREE.Quaternion().setFromRotationMatrix(m);
    return <mesh position={mid} quaternion={quat}><boxGeometry args={[L, op.depth + 0.4, op.width]} /><meshBasicMaterial color="#7c3aed" transparent opacity={0.85} /></mesh>;
  }
  const along = op.alongAxis === 'x' ? new THREE.Vector3(1, 0, 0) : op.alongAxis === 'y' ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
  const side = new THREE.Vector3().crossVectors(along, inward).normalize();
  const m = new THREE.Matrix4().makeBasis(along, inward, side);
  const quat = new THREE.Quaternion().setFromRotationMatrix(m);
  const c = new THREE.Vector3(...op.center).addScaledVector(inward, op.depth / 2);
  return <mesh position={c} quaternion={quat}><boxGeometry args={[op.length, op.depth + 0.4, op.width]} /><meshBasicMaterial color="#0f766e" transparent opacity={0.85} /></mesh>;
}

function EdgeStrips({ part }: { part: Part }) {
  const mats = useStore(st => st.project.materials);
  const strips: JSX.Element[] = [];
  const t = 0.8;
  const map: Record<EdgeKey, { pos: [number, number, number]; size: [number, number, number] }> = {
    front: { pos: [part.length / 2, -t / 2 + 0.3, part.thickness / 2], size: [part.length, t, part.thickness] },
    back: { pos: [part.length / 2, part.width + t / 2 - 0.3, part.thickness / 2], size: [part.length, t, part.thickness] },
    left: { pos: [-t / 2 + 0.3, part.width / 2, part.thickness / 2], size: [t, part.width, part.thickness] },
    right: { pos: [part.length + t / 2 - 0.3, part.width / 2, part.thickness / 2], size: [t, part.width, part.thickness] },
  };
  for (const k of ['front', 'back', 'left', 'right'] as EdgeKey[]) {
    const e = part.edges[k];
    if (e.type === 'keine') continue;
    const col = mats.find(m => m.id === e.materialId)?.color ?? EDGE_COLORS[e.type] ?? '#888';
    strips.push(<mesh key={k} position={map[k].pos}><boxGeometry args={map[k].size} /><meshStandardMaterial color={col} roughness={0.65} /></mesh>);
  }
  return <>{strips}</>;
}

export const FACE_TO_EDGE: Partial<Record<Face, EdgeKey>> = { front: 'front', back: 'back', left: 'left', right: 'right' };

function PartMesh({ part, offset, selected, colliding, color, texture }: { part: Part; offset?: THREE.Vector3; selected: boolean; colliding: boolean; color: string; texture?: THREE.Texture }) {
  const s = useStore();
  const m = useMemo(() => partMatrix(part), [part]);
  const groupRef = useRef<THREE.Group>(null);
  const clip = useClipPlanes();
  useEffect(() => {
    if (!groupRef.current) return;
    groupRef.current.matrixAutoUpdate = false;
    const mm = m.clone();
    if (offset) mm.premultiply(new THREE.Matrix4().makeTranslation(offset.x, offset.y, offset.z));
    groupRef.current.matrix.copy(mm);
  }, [m, offset]);
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (s.tool === 'messen') {
      const p = e.point;
      window.dispatchEvent(new CustomEvent('madmax-measure', { detail: [p.x, p.y, p.z] }));
      return;
    }
    if (s.tool === 'kante' && e.face) {
      const n = e.face.normal; // lokale Normale der Box (Geometrie liegt im lokalen System)
      const face: Face = Math.abs(n.x) > 0.9 ? (n.x > 0 ? 'right' : 'left') : Math.abs(n.y) > 0.9 ? (n.y > 0 ? 'back' : 'front') : n.z > 0 ? 'top' : 'bottom';
      const ek = FACE_TO_EDGE[face];
      s.select([part.id]);
      window.dispatchEvent(new CustomEvent('madmax-edge', { detail: { partId: part.id, edge: ek ?? null, face } }));
      return;
    }
    s.select([part.id], e.shiftKey || e.ctrlKey || e.metaKey);
  };
  const original = useStore(st => st.project.original);
  const customGeo = useMemo(() => {
    if (part.outline?.length) {
      const shape = new THREE.Shape(part.outline.map(([x, y]) => new THREE.Vector2(x, y)));
      for (const h of part.holes ?? []) shape.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
      const g = new THREE.ExtrudeGeometry(shape, { depth: part.thickness, bevelEnabled: false, curveSegments: 1 });
      const uv = g.getAttribute('uv'); const k = 1 / TILE_MM;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k);
      return g;
    }
    // Gehrung an den Stirnenden (Kante links/rechts): Querschnitt im Grundriss (x, z) als Trapez, entlang y extrudiert
    const gl = part.edges.left.type === 'Gehrung', gr = part.edges.right.type === 'Gehrung';
    if (gl || gr) {
      const T = part.thickness, L = part.length;
      const off = (deg?: number) => (deg && Math.abs(deg - 90) > 1e-6 ? T / Math.tan((deg * Math.PI) / 180) : 0);
      const oL = gl ? off(part.edges.left.chamferAngle) : 0, oR = gr ? off(part.edges.right.chamferAngle) : 0;
      const s0 = Math.max(0, -oL); // Verschiebung, falls die Innenseite über die Außenseite hinausragt
      const outerL = L - s0 - Math.max(0, -oR);
      const pts: [number, number][] = [[s0, 0], [s0 + outerL, 0], [s0 + outerL - oR, T], [s0 + oL, T]];
      const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
      const g = new THREE.ExtrudeGeometry(shape, { depth: part.width, bevelEnabled: false });
      // (x, z, Extrusion) → (x, y = Extrusion, z)
      g.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1));
      g.computeVertexNormals();
      const uv = g.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / TILE_MM, uv.getY(i) / TILE_MM);
      return g;
    }
    if (part.freeformMeshId) {
      const m = original?.meshes.find(mm => mm.id === part.freeformMeshId);
      if (!m) return null;
      const loc: number[] = [];
      for (let i = 0; i < m.positions.length; i += 3) loc.push(...worldToLocal(part.frame, [m.positions[i], m.positions[i + 1], m.positions[i + 2]]));
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(loc, 3));
      g.computeVertexNormals();
      return g;
    }
    return null;
  }, [part.outline, part.holes, part.freeformMeshId, part.frame, part.thickness, part.length, part.width, part.edges.left, part.edges.right, original]);
  const mode = s.renderMode;
  const opacity = s.opacity < 1 ? s.opacity : 1;
  // Konturplatten: umlaufende Kante (edges.front) färbt die Seitenflächen
  const edgeMatId = part.edges.front.type !== 'keine' ? part.edges.front.materialId : undefined;
  const edgeColor = part.outline && part.edges.front.type !== 'keine' ? (useStore.getState().project.materials.find(m => m.id === edgeMatId)?.color ?? EDGE_COLORS[part.edges.front.type]) : undefined;
  const isMeshOnly = part.isMeshOnly;
  return (
    <group ref={groupRef} onClick={onClick} onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; }} onPointerOut={() => (document.body.style.cursor = '')}>
      <mesh position={customGeo ? [0, 0, 0] : [part.length / 2, part.width / 2, part.thickness / 2]} geometry={customGeo ?? undefined} castShadow receiveShadow>
        {!customGeo && <boxGeometry args={[part.length, part.width, part.thickness]} />}
        {mode === 'draht'
          ? <meshBasicMaterial color={selected ? '#111' : '#777'} wireframe clippingPlanes={clip} />
          : <meshStandardMaterial
            color={selected ? selCol() : isMeshOnly ? '#bdbdbd' : mode === 'material' ? '#ffffff' : color}
            map={mode === 'material' && !selected && !isMeshOnly && !part.freeformMeshId && texture ? (customGeo ? texture : scaledTexture(texture, part.length, part.width, part.grain === 'width')) : undefined}
            attach={part.outline && edgeColor ? 'material-0' : undefined}
            roughness={0.75} metalness={0}
            transparent={opacity < 1 || isMeshOnly} opacity={isMeshOnly ? Math.min(opacity, 0.6) : opacity}
            clippingPlanes={clip} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />}
        {part.outline && edgeColor && mode !== 'draht' && <meshStandardMaterial attach="material-1" color={selected ? selCol() : edgeColor} roughness={0.7} clippingPlanes={clip} />}
        {(mode === 'kanten' || mode === 'material' || selected || colliding) && mode !== 'draht' && <Edges threshold={15} color={colliding ? '#dc2626' : selected ? '#000' : '#2a2a2a'} lineWidth={colliding ? 2.5 : selected ? 1.6 : 1} />}
      </mesh>
      {mode !== 'draht' && !customGeo && <EdgeStrips part={part} />}
      {s.showOps && part.ops.map(op => <OpMesh key={op.id} part={part} op={op} />)}
      {(s.showLabels || s.explode > 0.05) && (
        <Html position={[part.length / 2, part.width / 2, part.thickness]} center zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
          <div className="tag3d">{part.pos}</div>
        </Html>
      )}
    </group>
  );
}

function useClipPlanes(): THREE.Plane[] {
  const section = useStore(s => s.section);
  const bounds = useStore(s => s.project.parts.length ? unionAABB(s.project.parts.map(partAABB)) : null);
  return useMemo(() => {
    if (!section.on || !bounds) return [];
    const i = { x: 0, y: 1, z: 2 }[section.axis];
    const v = bounds.min[i] + (bounds.max[i] - bounds.min[i]) * section.pos;
    const n = new THREE.Vector3(); n.setComponent(i, -1);
    return [new THREE.Plane(n, v)];
  }, [section.on, section.axis, section.pos, bounds?.min.join(), bounds?.max.join()]);
}

function ImportedMeshes() {
  const original = useStore(s => s.project.original);
  const parts = useStore(s => s.project.parts);
  const used = new Set(parts.filter(p => p.sourceMeshId && !p.isMeshOnly).map(p => p.sourceMeshId));
  const geos = useMemo(() => (original?.meshes ?? []).filter(m => !used.has(m.id) && !parts.some(p => p.sourceMeshId === m.id && p.isMeshOnly)).map(m => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(m.positions, 3));
    if (m.indices) g.setIndex(m.indices);
    g.computeVertexNormals();
    return { id: m.id, g, color: m.color ?? '#9ca3af' };
  }), [original, parts.length]);
  return <>{geos.map(x => <mesh key={x.id} geometry={x.g}><meshStandardMaterial color={x.color} transparent opacity={0.35} /></mesh>)}</>;
}

function MeshOnlyParts() {
  const original = useStore(s => s.project.original);
  const parts = useStore(s => s.project.parts.filter(p => p.isMeshOnly));
  const sel = useStore(s => s.selection);
  const select = useStore(s => s.select);
  const geos = useMemo(() => parts.map(p => {
    const m = original?.meshes.find(mm => mm.id === p.sourceMeshId);
    if (!m) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(m.positions, 3));
    if (m.indices) g.setIndex(m.indices);
    g.computeVertexNormals();
    return { p, g };
  }).filter(Boolean) as { p: Part; g: THREE.BufferGeometry }[], [original, parts.map(p => p.id).join()]);
  return <>{geos.map(({ p, g }) => (
    <mesh key={p.id} geometry={g} onClick={(e) => { e.stopPropagation(); select([p.id], e.shiftKey); }}>
      <meshStandardMaterial color={sel.includes(p.id) ? selCol() : (original?.meshes.find(m => m.id === p.sourceMeshId)?.color ?? '#a3a3a3')} side={THREE.DoubleSide} />
      <Edges threshold={20} color="#333" />
    </mesh>))}</>;
}

function MeasureLayer() {
  const [pts, setPts] = useState<THREE.Vector3[]>([]);
  const tool = useStore(s => s.tool);
  const setS = useStore(s => s.set);
  useEffect(() => { if (tool !== 'messen') { setPts([]); setS({ measure: '' }); } }, [tool]);
  useEffect(() => {
    const h = (e: Event) => {
      const p = new THREE.Vector3(...(e as CustomEvent).detail as [number, number, number]);
      setPts(prev => {
        const next = prev.length >= 3 ? [p] : [...prev, p];
        if (next.length === 2) setS({ measure: `Abstand ${next[0].distanceTo(next[1]).toFixed(1)} mm  (ΔX ${Math.abs(next[1].x - next[0].x).toFixed(1)} · ΔY ${Math.abs(next[1].y - next[0].y).toFixed(1)} · ΔZ ${Math.abs(next[1].z - next[0].z).toFixed(1)})` });
        else if (next.length === 3) {
          const a = next[0].clone().sub(next[1]), b = next[2].clone().sub(next[1]);
          setS({ measure: `Winkel ${(a.angleTo(b) * 180 / Math.PI).toFixed(2)}°  ·  Strecke 2–3: ${next[1].distanceTo(next[2]).toFixed(1)} mm` });
        } else setS({ measure: 'Punkt 1 gesetzt – zweiten Punkt anklicken' });
        return next;
      });
    };
    window.addEventListener('madmax-measure', h);
    return () => window.removeEventListener('madmax-measure', h);
  }, []);
  if (!pts.length) return null;
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  return <group>
    {pts.map((p, i) => <mesh key={i} position={p}><sphereGeometry args={[4, 12, 12]} /><meshBasicMaterial color="#e11d48" depthTest={false} /></mesh>)}
    {pts.length > 1 && <line><primitive object={geo} attach="geometry" /><lineBasicMaterial color="#e11d48" depthTest={false} /></line>}
  </group>;
}

function CameraRig({ bounds }: { bounds: { min: number[]; max: number[] } | null }) {
  const { camera, controls, size } = useThree() as any;
  const preset = useStore(s => s.viewPreset);
  const camMode = useStore(s => s.camMode);
  useEffect(() => {
    if (!bounds) return;
    const c = new THREE.Vector3((bounds.min[0] + bounds.max[0]) / 2, (bounds.min[1] + bounds.max[1]) / 2, (bounds.min[2] + bounds.max[2]) / 2);
    const r = Math.max(bounds.max[0] - bounds.min[0], bounds.max[1] - bounds.min[1], bounds.max[2] - bounds.min[2]);
    const d = r * 2.4;
    const dirs: Record<string, [number, number, number]> = { iso: [0.9, -1.4, 0.9], vorne: [0, -1, 0], hinten: [0, 1, 0], links: [-1, 0, 0], rechts: [1, 0, 0], oben: [0, -0.001, 1], unten: [0.25, -0.35, -1], axo: [1, -1, 1] };
    const v = new THREE.Vector3(...(dirs[preset.name] ?? dirs.iso)).normalize().multiplyScalar(d);
    camera.position.copy(c.clone().add(v));
    camera.up.set(0, 0, 1);
    camera.near = 1; camera.far = d * 20;
    if ((camera as THREE.OrthographicCamera).isOrthographicCamera) {
      const oc = camera as THREE.OrthographicCamera;
      oc.zoom = Math.min(size.width, size.height) / (r * 1.5);
    }
    camera.lookAt(c);
    camera.updateProjectionMatrix();
    if (controls) { controls.target.copy(c); controls.update(); }
  }, [preset.n, preset.name, camMode, bounds ? bounds.min.map(Math.round).join() + bounds.max.map(Math.round).join() : '', controls]);
  return null;
}

function AssemblyAnimator() {
  // animiert das Bauteil des aktuellen Montageschritts
  return null;
}

function SceneContent() {
  const prj = useStore(s => s.project);
  const hidden = useStore(s => s.hidden);
  const isolated = useStore(s => s.isolated);
  const selection = useStore(s => s.selection);
  const explode = useStore(s => s.explode);
  const explodeGroup = useStore(s => s.explodeGroup);
  const step = useStore(s => s.assemblyStep);
  const collisions = useStore(s => (s as any).collisions as Set<string> | undefined);
  const mats = useMemo(() => new Map(prj.materials.map(m => [m.id, m])), [prj.materials]);
  const offsets = useMemo(() => explodeOffsets(prj, explode, explodeGroup), [prj, explode, explodeGroup]);
  const [anim, setAnim] = useState(1);
  useEffect(() => { setAnim(0); }, [step]);
  useFrame((_, dt) => { if (anim < 1) setAnim(a => Math.min(1, a + dt * 1.6)); });
  const order = prj.assemblyOrder;
  const visibleParts = prj.parts.filter(p => !p.isMeshOnly && !hidden.has(p.id) && (!isolated || isolated.includes(p.id)) && (step === null || (order.indexOf(p.id) >= 0 ? order.indexOf(p.id) <= step : true)));
  return <>
    {visibleParts.map(p => {
      const carrier = p.layers.find(l => l.role === 'Deckfurnier') ?? p.layers.find(l => l.role === 'Träger');
      const mat = carrier ? mats.get(carrier.materialId) : undefined;
      const isHw = p.kind === 'Beschlag' || p.kind === 'Metallteil';
      const color = isHw ? '#9aa0a6' : mat?.color ?? '#d9b98c'; // ohne Material: neutrale Holzoptik
      const o0 = offsets.get(p.id);
      let off = o0 ? new THREE.Vector3(...o0) : undefined;
      if (step !== null && order[step] === p.id && anim < 1) {
        const k = (1 - anim) ** 2;
        off = new THREE.Vector3(0, -300 * k, 500 * k).add(off ?? new THREE.Vector3());
      }
      const tex = woodTexture(color, !isHw && (mat ? !!mat.grain : true) && p.grain !== 'none', p.grain === 'width');
      return <PartMesh key={p.id} part={p} offset={off} selected={selection.includes(p.id)} colliding={!!collisions?.has(p.id)} color={color} texture={tex} />;
    })}
    <MeshOnlyParts />
    <ImportedMeshes />
    <MeasureLayer />
    <AssemblyAnimator />
  </>;
}

export function Viewer3D() {
  const theme = useTheme();
  const pink = theme === 'pink';
  const prj = useStore(s => s.project);
  const camMode = useStore(s => s.camMode);
  const select = useStore(s => s.select);
  const bounds = useMemo(() => {
    const list = prj.parts.filter(p => !p.isMeshOnly).map(partAABB);
    if (prj.original?.meshes.length) {
      for (const m of prj.original.meshes) {
        const b = { min: [Infinity, Infinity, Infinity] as [number, number, number], max: [-Infinity, -Infinity, -Infinity] as [number, number, number] };
        for (let i = 0; i < m.positions.length; i += 3) for (let k = 0; k < 3; k++) { b.min[k] = Math.min(b.min[k], m.positions[i + k]); b.max[k] = Math.max(b.max[k], m.positions[i + k]); }
        if (isFinite(b.min[0])) list.push(b);
      }
    }
    return list.length ? unionAABB(list) : null;
  }, [prj.id, prj.parts.length, prj.original]);
  const r = bounds ? Math.max(...[0, 1, 2].map(i => bounds.max[i] - bounds.min[i])) : 1000;
  return (
    <Canvas key={camMode} shadows gl={{ antialias: true, localClippingEnabled: true, preserveDrawingBuffer: true }} orthographic={camMode === 'orthogonal'}
      camera={camMode === 'orthogonal' ? { position: [1500, -2500, 1500], zoom: 0.4, near: -1e5, far: 1e6 } : { position: [1500, -2500, 1500], fov: 35, near: 1, far: 1e6 }}
      onPointerMissed={(e) => { if (e.type === 'click') select([]); }}
      onCreated={({ gl }) => { gl.localClippingEnabled = true; gl.setClearColor('#f7f6f3'); }}>
      <ClearColor />
      <ambientLight intensity={0.55} />
      <hemisphereLight args={['#ffffff', '#d8d2c6', 0.5]} />
      <directionalLight position={[2000, -3000, 4000]} intensity={1.1} castShadow shadow-mapSize={[2048, 2048]} />
      <directionalLight position={[-3000, 2000, 1500]} intensity={0.35} />
      <SceneContent />
      {bounds && <gridHelper key={theme} args={[r * 4, 40, pink ? '#f4a3cf' : theme === 'at' ? '#8fbf7f' : theme === 'mad' ? '#ff5a1f' : '#d6d3cc', pink ? '#fbd0e6' : theme === 'at' ? '#cfe5c4' : theme === 'mad' ? '#6b3a20' : '#e7e5df']} rotation={[Math.PI / 2, 0, 0]} position={[(bounds.min[0] + bounds.max[0]) / 2, (bounds.min[1] + bounds.max[1]) / 2, bounds.min[2] - 0.5]} />}
      <OrbitControls makeDefault enableDamping dampingFactor={0.12} />
      <CameraRig bounds={bounds} />
      <GizmoHelper alignment="bottom-right" margin={[64, 64]}><GizmoViewport axisColors={['#c2410c', '#15803d', '#1d4ed8']} labelColor="#fff" /></GizmoHelper>
    </Canvas>
  );
}

/** Welt-Position eines lokalen Punkts (für Debug/Anzeige) */
export const worldOf = localToWorld;

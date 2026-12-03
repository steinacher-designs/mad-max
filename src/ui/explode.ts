import type { Project, Part, Vec3 } from '../core/types';
import { partAABB, aabbCenter, unionAABB, sub, scale, add, len } from '../core/geom';

/** Explosionsversatz je Bauteil (Welt, mm). Baugruppen werden erst als Ganzes, dann in sich auseinandergezogen. */
export function explodeOffsets(prj: Project, amount: number, onlyGroup: string | null): Map<string, Vec3> {
  const out = new Map<string, Vec3>();
  const parts = prj.parts.filter(p => !p.isMeshOnly);
  if (!parts.length || amount <= 0) return out;
  const boxes = new Map(parts.map(p => [p.id, partAABB(p)]));
  const all = aabbCenter(unionAABB([...boxes.values()]));
  const groups = new Map<string, Part[]>();
  for (const p of parts) { if (!groups.has(p.group)) groups.set(p.group, []); groups.get(p.group)!.push(p); }
  for (const [g, list] of groups) {
    if (onlyGroup && g !== onlyGroup) continue;
    const gc = aabbCenter(unionAABB(list.map(p => boxes.get(p.id)!)));
    const gOff: Vec3 = onlyGroup ? [0, 0, 0] : scale(sub(gc, all), amount * 0.9);
    for (const p of list) {
      let d = sub(aabbCenter(boxes.get(p.id)!), gc);
      if (len(d) < 1) d = [0, 0, 0];
      out.set(p.id, add(gOff, scale(d, amount * 1.1)));
    }
  }
  return out;
}

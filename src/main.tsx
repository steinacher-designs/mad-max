import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { useStore } from './store';
(window as any).__madmax = useStore; // für Diagnose / automatisierte Tests
createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);

// Offline/Installierbar (PWA) – nur im Browser, nicht in der Desktop-App
if ('serviceWorker' in navigator && location.protocol === 'https:' && !(window as any).madmaxDesktop) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => undefined));
}

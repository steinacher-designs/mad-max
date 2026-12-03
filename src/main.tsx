import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { useStore } from './store';
(window as any).__madmax = useStore; // für Diagnose / automatisierte Tests
createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);

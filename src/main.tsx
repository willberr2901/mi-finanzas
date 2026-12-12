import './utils/polyfills';
import './utils/simDate'; // 🧪 solo pruebas: reloj simulado (debe ir antes que todo)
/**
 * ════════════════════════════════════════════════════════════════════
 * 🚀 ARRANQUE
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: Activa las protecciones, pone el tema (claro/oscuro) antes de pintar y monta <App />.
 * Dónde se ve: Al abrir la app.
 * Si lo cambias: Si falla, la app queda en blanco.
 * ════════════════════════════════════════════════════════════════════
 */
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { applyHardening } from './utils/hardening';
import { startSeasons } from './services/season';

// 🛡️ Protecciones antes de todo (ver utils/hardening.ts)
applyHardening();

// 🎨 Diseño V3 "Claro y fluido": una sola vez pasa a tema claro a quien tenía el oscuro de antes
// (el oscuro era el que venía por defecto). Después cada uno elige en Ajustes → Apariencia.
try {
  if (!localStorage.getItem('mf_v3_claro')) {
    const p = JSON.parse(localStorage.getItem('mf_prefs') || '{}');
    if (!p.theme || p.theme === 'dark') { p.theme = 'light'; localStorage.setItem('mf_prefs', JSON.stringify(p)); }
    localStorage.setItem('mf_v3_claro', '1');
  }
} catch { /* sin almacenamiento */ }

// Aplica el tema antes de pintar para que no se vea un destello del tema contrario.
try {
  const pref = JSON.parse(localStorage.getItem('mf_prefs') || '{}').theme || 'light';
  const light = pref === 'light' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.classList.add(light ? 'light' : 'dark');
} catch { document.documentElement.classList.add('light'); }

// 🎃🎄 Tema de temporada según la fecha (octubre: brujas · diciembre: Navidad). Ver services/season.ts
startSeasons();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
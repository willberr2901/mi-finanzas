/**
 * ════════════════════════════════════════════════════════════════════
 * 🔝 ENCABEZADO DE CADA MÓDULO
 * ────────────────────────────────────────────────────────────────────
 * Qué hace (diseño V3): Menú ☰ redondo, nombre grande con su descripción, botón Guíame,
 *   botón extra (ej. Hogar) y campana redonda. El ícono de colores solo sale si hideIcon=false.
 * Dónde se ve: Arriba de cada pantalla.
 * Si lo cambias: Cambia el encabezado de TODAS las pantallas.
 * ════════════════════════════════════════════════════════════════════
 */
import { createContext, useContext, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft, Menu, Sparkles } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { NAV_PATHS } from '../v2/BottomNav';
import { MODULES } from '../../utils/modules';
import { useTour } from '../tour/Tour';
import NotificationBell from '../notifications/NotificationBell';

export const AppMenuContext = createContext<{ openMenu: () => void }>({ openMenu: () => {} });

/** Encabezado de cada módulo: menú, ícono propio animado, nombre, ayuda y notificaciones. */
export default function ModuleHeader({ module, title, subtitle, right, hideIcon = true }: { module: keyof typeof MODULES; title?: string; subtitle?: string; right?: ReactNode; hideIcon?: boolean }) {
  const m = MODULES[module];
  const Icon = m.icon;
  const { openMenu } = useContext(AppMenuContext);
  const { start } = useTour();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  // En las pantallas que no están en la barra de abajo sale la flecha ← para volver (V3 ronda 2).
  const inner = !NAV_PATHS.includes(pathname);
  const goBack = () => { const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0; if (idx > 0) navigate(-1); else navigate('/'); };
  const menuBtn = (
    <button data-tour="menu" onClick={openMenu} aria-label="Abrir menú" className="w-11 h-11 shrink-0 rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] flex items-center justify-center text-white active:scale-95 transition-transform">
      <Menu size={20} />
    </button>
  );

  return (
    <div className="flex items-center gap-3 mb-5">
      {inner ? (
        <button onClick={goBack} aria-label="Volver" className="w-11 h-11 shrink-0 rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] flex items-center justify-center text-white active:scale-95 transition-transform">
          <ChevronLeft size={22} />
        </button>
      ) : menuBtn}
      {!hideIcon && <motion.div
        initial={{ scale: 0.5, rotate: -15, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', damping: 12, stiffness: 220 }}
        className={`xmas-hat relative w-11 h-11 shrink-0 rounded-2xl bg-gradient-to-br ${m.gradient} flex items-center justify-center shadow-lg ${m.glow}`}>
        <motion.span animate={{ y: [0, -2, 0] }} transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }} className="flex">
          <Icon size={22} className="text-brand-lime" strokeWidth={2.2} />
        </motion.span>
      </motion.div>}
      <motion.div className="flex-1 min-w-0" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 }}>
        <div className="flex items-center gap-1.5">
          <h1 className="v3-head text-[22px] leading-7 font-semibold text-white truncate">{title ?? m.label}</h1>
          <button onClick={() => start()} aria-label={`Guíame en ${m.label}`} title="Guíame"
            className="shrink-0 flex items-center gap-1 text-[10.5px] font-semibold text-white bg-surface ring-1 ring-black/[0.08] [html:not(.light)_&]:ring-white/10 rounded-full px-2 py-0.5 active:scale-95">
            <Sparkles size={11} />{!right && <span className="hidden min-[390px]:inline">Guíame</span>}
          </button>
        </div>
        <p className="text-[13px] text-slate-400 truncate">{subtitle ?? m.tagline}</p>
      </motion.div>
      {right}
      {inner && menuBtn}
      <NotificationBell />
    </div>
  );
}

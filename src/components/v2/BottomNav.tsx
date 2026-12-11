/**
 * ════════════════════════════════════════════════════════════════════
 * 🧭 BARRA DE ABAJO (diseño tecnológico V2)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: píldora flotante con Inicio, Finanzas, el botón lima "+" en el
 *   centro (registro rápido: gasto, ingreso, dictar…), Mercado y Hogar en vivo.
 *   La pestaña donde estás se ve como una píldora clara.
 * Dónde se ve: solo en esas 4 pantallas (NAV_PATHS). En las demás sigue el
 *   botón "+" flotante de siempre.
 * Avisa su alto en la variable CSS --v2-nav para que otras barras fijas
 *   (como la del Mercado) se suban y no queden tapadas.
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Home, Wallet, Plus, ShoppingCart, Users, type LucideIcon } from 'lucide-react';
import { haptic } from '../../utils/haptics';

export const NAV_PATHS = ['/', '/finanzas', '/mercado', '/hogar-en-vivo'];
const TABS: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Inicio', icon: Home },
  { to: '/finanzas', label: 'Finanzas', icon: Wallet },
  { to: '/mercado', label: 'Mercado', icon: ShoppingCart },
  { to: '/hogar-en-vivo', label: 'Hogar', icon: Users },
];

function Tab({ to, label, icon: Icon }: { to: string; label: string; icon: LucideIcon }) {
  return (
    <NavLink to={to} end onClick={() => haptic('light')} aria-label={label}
      className={({ isActive }) => `flex-1 min-w-0 h-12 rounded-full flex flex-col items-center justify-center gap-0.5 transition-all duration-200 ${isActive
        ? 'bg-gradient-to-b from-[#F4F9FF] to-[#C9DBF5] text-[#0B1430] shadow-[0_4px_0_#7A93C2,0_8px_18px_rgba(0,0,0,.45)]'
        : 'text-[#A9BCE2] active:scale-95'}`}>
      <Icon size={19} strokeWidth={2.2} aria-hidden="true" />
      <span className="text-[10px] font-bold leading-none">{label}</span>
    </NavLink>
  );
}

export default function BottomNav() {
  const { pathname } = useLocation();
  const show = NAV_PATHS.includes(pathname);

  useEffect(() => {
    document.documentElement.style.setProperty('--v2-nav', show ? '92px' : '0px');
  }, [show]);

  if (!show) return null;
  return (
    <nav aria-label="Secciones principales" className="theme-dark fixed left-0 right-0 bottom-0 z-50 px-4 pb-[max(14px,env(safe-area-inset-bottom))] pointer-events-none">
      <div className="pointer-events-auto max-w-md mx-auto h-[66px] rounded-full px-2 flex items-center gap-1 bg-gradient-to-b from-[rgba(27,50,114,.96)] to-[rgba(10,21,54,.97)] backdrop-blur-xl border border-[rgba(127,227,255,.22)] shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_6px_0_#040B20,0_18px_36px_rgba(0,0,0,.55)]">
        <Tab {...TABS[0]} />
        <Tab {...TABS[1]} />
        <button onClick={() => { haptic('light'); window.dispatchEvent(new CustomEvent('mf:quick-add')); }} aria-label="Registro rápido: gasto, ingreso o dictar"
          className="shrink-0 -mt-[30px] w-14 h-14 rounded-full bg-gradient-to-b from-[#E4FF8A] to-[#9BD12A] text-[#071236] flex items-center justify-center shadow-[inset_0_2px_0_rgba(255,255,255,.6),0_6px_0_#4E7A0E,0_14px_26px_rgba(198,244,50,.35)] active:translate-y-1 active:shadow-[inset_0_2px_0_rgba(255,255,255,.6),0_2px_0_#4E7A0E] transition-all">
          <Plus size={28} strokeWidth={2.8} aria-hidden="true" />
        </button>
        <Tab {...TABS[2]} />
        <Tab {...TABS[3]} />
      </div>
    </nav>
  );
}

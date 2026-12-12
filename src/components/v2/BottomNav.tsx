/**
 * ════════════════════════════════════════════════════════════════════
 * 🧭 BARRA DE ABAJO (diseño V3 "Claro y fluido")
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: píldora negra flotante con Inicio, Finanzas, el botón lima "+"
 *   en el centro (registro rápido: gasto, ingreso, dictar…), Mercado y Hogar.
 *   La pestaña donde estás es una píldora blanca con su nombre; las demás
 *   son solo el ícono.
 * Dónde se ve: solo en esas 4 pantallas (NAV_PATHS). En las demás sigue el
 *   botón "+" flotante de siempre.
 * Avisa su alto en la variable CSS --v2-nav para que otras barras fijas
 *   (como la del Mercado) se suban y no queden tapadas.
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Home, BarChart3, Plus, ShoppingCart, Users, type LucideIcon } from 'lucide-react';
import { haptic } from '../../utils/haptics';

export const NAV_PATHS = ['/', '/finanzas', '/mercado', '/hogar-en-vivo'];
const TABS: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Inicio', icon: Home },
  { to: '/finanzas', label: 'Finanzas', icon: BarChart3 },
  { to: '/mercado', label: 'Mercado', icon: ShoppingCart },
  { to: '/hogar-en-vivo', label: 'Hogar', icon: Users },
];

function Tab({ to, label, icon: Icon }: { to: string; label: string; icon: LucideIcon }) {
  return (
    <NavLink to={to} end onClick={() => haptic('light')} aria-label={label}
      className={({ isActive }) => `h-[46px] rounded-full flex items-center justify-center transition-all duration-200 ${isActive
        ? 'px-4 gap-1.5 bg-[#FFFFFF] text-[#111216] text-[13.5px] font-semibold'
        : 'w-[46px] bg-[rgba(255,255,255,0.08)] text-[#C9CDD6] active:scale-95'}`}>
      {({ isActive }) => <><Icon size={19} strokeWidth={2.1} aria-hidden="true" />{isActive && <span>{label}</span>}</>}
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
    <nav aria-label="Secciones principales" className="fixed left-0 right-0 bottom-0 z-50 px-[18px] pb-[max(14px,env(safe-area-inset-bottom))] pointer-events-none">
      <div className="pointer-events-auto max-w-md mx-auto h-16 rounded-full px-[9px] flex items-center justify-between bg-[#111216] shadow-[0_14px_30px_rgba(17,18,22,0.28)] [html:not(.light)_&]:bg-[#000000] [html:not(.light)_&]:ring-1 [html:not(.light)_&]:ring-white/10">
        <Tab {...TABS[0]} />
        <Tab {...TABS[1]} />
        <button onClick={() => { haptic('light'); window.dispatchEvent(new CustomEvent('mf:quick-add')); }} aria-label="Registro rápido: gasto, ingreso o dictar"
          className="shrink-0 -mt-[34px] w-[58px] h-[58px] rounded-full bg-[#C6F432] text-[#111216] flex items-center justify-center shadow-[0_0_0_6px_rgb(var(--c-appbg)),0_10px_22px_rgba(198,244,50,0.45)] active:scale-95 transition-transform">
          <Plus size={26} strokeWidth={2.6} aria-hidden="true" />
        </button>
        <Tab {...TABS[2]} />
        <Tab {...TABS[3]} />
      </div>
    </nav>
  );
}

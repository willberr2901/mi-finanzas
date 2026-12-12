/**
 * ════════════════════════════════════════════════════════════════════
 * 🎬 NOVEDADES (Fase 5: portada + un módulo por pantalla)
 * ────────────────────────────────────────────────────────────────────
 * 1. Portada "Tu app se renovó": los 4 módulos grandes en sus colores.
 *    Tocas uno y vas directo a lo que cambió, o ves el recorrido.
 * 2. Cada módulo ocupa toda la pantalla con su color: título corto, el
 *    celular inclinado con la pantalla nueva y 3 cosas que puedes hacer.
 *    "Probarlo ahora" abre el módulo; "Siguiente" sigue el recorrido.
 * Toca a la derecha para avanzar, a la izquierda para volver; mantén presionado para pausar.
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ArrowRight, Pause, Check } from 'lucide-react';
import { APP_VERSION } from '../../version';
import { IS_TEST } from '../../utils/env';
import { haptic } from '../../utils/haptics';

const MS = 8000;
const INK = '#111216';

interface Slide { id: string; bg: string; fg: string; tag: string; title: string; points: string[]; to: string; cta: string; screen: ReactNode }

// Pantallitas dentro del celular (dibujos fijos de ejemplo)
const Box = ({ children, bg = '#171A22', fg = '#FFFFFF', className = '' }: { children: ReactNode; bg?: string; fg?: string; className?: string }) => (
  <div className={`rounded-[14px] px-2.5 py-2 ${className}`} style={{ background: bg, color: fg }}>{children}</div>
);
const Row = ({ l, r }: { l: string; r: string }) => <Box className="mt-1.5 flex justify-between text-[10px]"><span>{l}</span><b>{r}</b></Box>;

const SLIDES: Slide[] = [
  { id: 'finanzas', bg: '#C6F432', fg: INK, tag: 'Finanzas', title: 'Tu mes, claro de un vistazo', to: '/finanzas', cta: 'Abrir Finanzas',
    points: ['Cambias de mes con las flechas', 'Movimientos, Metas, Reportes y Análisis', 'Anotas con los botones de la tarjeta'],
    screen: <><Box bg="#000"><span className="block text-[8.5px] opacity-70">Te queda en noviembre</span><b className="v3-head text-[19px]">$1.240.300</b></Box><div className="grid grid-cols-4 gap-1 mt-1.5">{['#C6F432', '#171A22', '#171A22', '#171A22'].map((c, i) => <span key={i} className="h-9 rounded-[9px]" style={{ background: c }} />)}</div><Row l="🛒 Mercado" r="−$84.300" /><Row l="💼 Sueldo" r="+$2.000.000" /></> },
  { id: 'pagos', bg: '#2F6BFF', fg: '#FFFFFF', tag: 'Pagos', title: 'Ningún pago se te pasa', to: '/pagos', cta: 'Abrir Pagos',
    points: ['Lo que te falta pagar arriba', 'Tu mes día por día', 'Créditos con cada cuota'],
    screen: <><Box bg="#000"><span className="block text-[8.5px] opacity-70">Te falta pagar</span><b className="v3-head text-[19px]">$596.000</b><span className="block text-[8.5px] text-[#C6F432]">3 de 7 pagados</span></Box><Row l="💡 Luz · hoy" r="$96.000" /><Row l="🏠 Arriendo · 30 dic" r="$500.000" /><Row l="📺 Netflix · 5 ene" r="$38.900" /></> },
  { id: 'prestamos', bg: '#8B6CFF', fg: '#FFFFFF', tag: 'Préstamos', title: 'Cuentas claras con todos', to: '/prestamos', cta: 'Abrir Préstamos',
    points: ['Te deben y debes lado a lado', 'Tus personas en círculos', 'Recordarle por WhatsApp'],
    screen: <><Box bg="#000" className="flex gap-2"><span className="flex-1"><span className="block text-[8.5px] opacity-70">Te deben</span><b className="text-[14px] text-[#C6F432]">$670.000</b></span><span className="flex-1"><span className="block text-[8.5px] opacity-70">Debes</span><b className="text-[14px] text-[#FF8A3D]">$150.000</b></span></Box><div className="flex gap-1.5 mt-1.5">{['A', 'J', 'M', 'C'].map((l, i) => <span key={l} className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold" style={{ background: ['#C6F432', '#2F6BFF', '#FF8A3D', '#F472B6'][i], color: INK }}>{l}</span>)}</div><Row l="Ana · pagó 35 %" r="$300.000" /></> },
  { id: 'nomina', bg: '#FF8A3D', fg: INK, tag: 'Mi nómina', title: 'Tu prima, sin adivinar', to: '/nomina', cta: 'Abrir Mi nómina',
    points: ['Cuántos días faltan para tu prima', 'Simulas un domingo o horas extra', 'Registras lo que te pagaron'],
    screen: <><Box bg="#FF8A3D" fg={INK}><span className="block text-[8.5px] opacity-70">Tu próximo pago de ley</span><b className="v3-head text-[19px]">$190.917</b><span className="block text-[8.5px] font-bold">Prima · antes del 20 dic</span></Box><Row l="🎁 Prima" r="20 dic" /><Row l="💵 Intereses" r="31 ene" /><Row l="🏦 Cesantías" r="14 feb" /></> },
  { id: 'tarjetas', bg: '#FDDA24', fg: INK, tag: 'Mis tarjetas', title: 'Tus tarjetas, en detalle', to: '/tarjetas', cta: 'Ver mis tarjetas',
    points: ['Con el nombre que tú les pones', 'El color de tu banco', 'En qué la usaste y en qué cuota vas'],
    screen: <><div className="rounded-[14px] p-2.5 aspect-[1.586] flex flex-col justify-between" style={{ background: 'linear-gradient(135deg,#A78BFF,#5136E0)', color: '#FFF' }}><b className="text-[11px]">La del mercado</b><span><span className="block text-[8px] opacity-80">Debes</span><b className="text-[15px]">$760.000</b></span></div><div className="flex h-2 rounded-full overflow-hidden mt-2">{[['45%', '#C6F432'], ['25%', '#2F6BFF'], ['18%', '#FF8A3D'], ['12%', '#8B6CFF']].map(([w, c]) => <span key={c} style={{ width: w, background: c }} />)}</div><Row l="🛒 Éxito" r="$184.000" /></> },
  { id: 'mas', bg: '#171A22', fg: '#FFFFFF', tag: 'Y además', title: 'Todo con el mismo estilo', to: '/', cta: 'Ir al Inicio',
    points: ['Inicio con tus módulos en vivo', 'Mercado, Kai y recordatorios nuevos', 'Registrar con categorías y fecha'],
    screen: <><Box bg="#000"><span className="block text-[8.5px] opacity-70">Te queda este mes</span><b className="v3-head text-[17px]">$1.240.300</b></Box><div className="grid grid-cols-3 gap-1 mt-1.5">{['#C6F432', '#2F6BFF', '#FF8A3D', '#8B6CFF', '#171A22', '#171A22'].map((c, i) => <span key={i} className="h-10 rounded-[9px]" style={{ background: c, border: c === '#171A22' ? '1px solid #262A35' : undefined }} />)}</div></> },
];
const COVER = SLIDES.slice(0, 4);

export default function WhatsNewStory({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const [i, setI] = useState(-1); // −1 = portada
  const [paused, setPaused] = useState(false);
  const n = SLIDES.length;
  const s = i >= 0 ? SLIDES[i] : null;

  useEffect(() => {
    if (paused || i < 0) return;
    const t = setTimeout(() => (i < n - 1 ? setI(i + 1) : undefined), MS);
    return () => clearTimeout(t);
  }, [i, paused, n]);

  const go = (d: number) => { haptic(); setI(x => Math.max(0, Math.min(n - 1, x + d))); };
  const open = (to: string) => { onClose(); navigate(to); };
  const top = IS_TEST ? 'pt-[max(44px,calc(env(safe-area-inset-top)+30px))]' : 'pt-[max(14px,env(safe-area-inset-top))]';

  if (!s) {
    return (
      <motion.div role="dialog" aria-modal="true" aria-label={`Novedades de la versión ${APP_VERSION}`}
        className={`theme-dark fixed inset-0 z-[170] bg-[#0B0D12] flex flex-col px-5 ${top}`}
        initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ type: 'spring', damping: 22, stiffness: 240 }}>
        <div className="flex items-center justify-between mt-2">
          <span className="text-[12px] font-bold tracking-[.12em] text-[#C6F432]">VERSIÓN {APP_VERSION}</span>
          <button onClick={onClose} aria-label="Cerrar novedades" className="w-10 h-10 rounded-full bg-[#FFFFFF]/10 text-[#FFFFFF] flex items-center justify-center"><X size={18} /></button>
        </div>
        <h2 className="v3-head text-[#FFFFFF] text-[34px] font-semibold leading-[38px] mt-3">Tu app<br />se renovó 🎉</h2>
        <p className="text-[#A1A6B4] text-[14px] mt-2">Todo tiene ahora el mismo estilo del Inicio. Toca un módulo para ver qué cambió.</p>
        <div className="grid grid-cols-2 gap-2 mt-5">
          {COVER.map((c, k) => (
            <motion.button key={c.id} whileTap={{ scale: 0.96 }} onClick={() => { haptic(); setI(k); }}
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + k * 0.07 }}
              className="h-[118px] rounded-[24px] p-3 flex flex-col justify-between text-left" style={{ background: c.bg, color: c.fg }}>
              <span className="text-[11px] font-bold opacity-80">Ver qué cambió →</span>
              <span><b className="v3-head block text-[17px]">{c.tag}</b><span className="text-[11px] opacity-80">{c.points[0]}</span></span>
            </motion.button>
          ))}
        </div>
        <button onClick={() => { haptic(); setI(4); }} className="mt-2 h-14 rounded-[22px] bg-[#171A22] text-[#FFFFFF] px-4 flex items-center gap-3 text-left">
          <span className="text-[20px]">✨</span><span className="flex-1 text-[13px]">Y además: tarjetas, Mercado, Kai, recordatorios y más</span><ArrowRight size={16} className="text-[#A1A6B4]" />
        </button>
        <motion.button whileTap={{ scale: 0.97 }} onClick={() => { haptic(); setI(0); }}
          className="mt-auto mb-[max(18px,env(safe-area-inset-bottom))] h-14 rounded-full bg-[#C6F432] text-[#111216] font-bold flex items-center justify-center gap-2">
          Ver el recorrido · 1 min <ArrowRight size={18} />
        </motion.button>
      </motion.div>
    );
  }

  const dark = s.fg === INK;
  return (
    <motion.div role="dialog" aria-modal="true" aria-label={`Novedades de la versión ${APP_VERSION}`}
      className={`fixed inset-0 z-[170] flex flex-col transition-colors duration-500 ${top}`} style={{ background: s.bg, color: s.fg }}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.96 }}>
      <div className="flex gap-1.5 px-4">
        {SLIDES.map((_, k) => (
          <div key={k} className="flex-1 h-1 rounded-full overflow-hidden" style={{ background: dark ? 'rgba(17,18,22,0.18)' : 'rgba(255,255,255,0.2)' }}>
            {k < i && <div className="h-full w-full" style={{ background: s.fg }} />}
            {k === i && <motion.div key={`${i}-${paused}`} className="h-full" style={{ background: s.fg }} initial={{ width: 0 }} animate={{ width: paused ? undefined : '100%' }} transition={{ duration: MS / 1000, ease: 'linear' }} />}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between px-4 mt-3">
        <span className="text-[12.5px] font-bold">{i + 1} de {n} · {s.tag}</span>
        <div className="flex items-center gap-1">
          {paused && <Pause size={16} />}
          <button onClick={onClose} aria-label="Cerrar novedades" className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: dark ? 'rgba(17,18,22,0.12)' : 'rgba(255,255,255,0.15)' }}><X size={18} /></button>
        </div>
      </div>

      <div className="relative flex-1 overflow-hidden" onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} onPointerLeave={() => setPaused(false)}>
        <button aria-label="Anterior" onClick={() => (i === 0 ? setI(-1) : go(-1))} className="absolute left-0 top-0 bottom-0 w-1/3 z-10" />
        <button aria-label="Siguiente" onClick={() => go(1)} className="absolute right-0 top-0 bottom-0 w-1/3 z-10" />
        <AnimatePresence mode="wait">
          <motion.div key={i} className="absolute inset-0 px-6 flex flex-col" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.3 }}>
            <h2 className="v3-head text-[30px] font-semibold leading-[34px] mt-4">{s.title}</h2>
            <div className="flex-1 flex items-center justify-center py-3">
              <motion.div initial={{ rotate: 0, y: 20 }} animate={{ rotate: -4, y: 0 }} transition={{ type: 'spring', damping: 14 }}
                className="w-[220px] rounded-[30px] bg-[#0B0D12] p-3 text-[#FFFFFF] shadow-[0_24px_40px_rgba(0,0,0,0.3)]" style={{ border: '6px solid #111216' }}>
                {s.screen}
              </motion.div>
            </div>
            <div className="space-y-2 mb-3">
              {s.points.map((p, k) => (
                <motion.div key={p} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + k * 0.08 }}
                  className="h-10 rounded-full px-4 flex items-center gap-2 text-[13px] font-semibold" style={{ background: dark ? 'rgba(17,18,22,0.1)' : 'rgba(255,255,255,0.14)' }}>
                  <Check size={15} strokeWidth={3} /> {p}
                </motion.div>
              ))}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="relative z-20 px-6 pb-[max(18px,env(safe-area-inset-bottom))] flex gap-2">
        <motion.button whileTap={{ scale: 0.96 }} onClick={() => open(s.to)} className="flex-1 h-14 rounded-full font-bold" style={{ background: dark ? 'rgba(17,18,22,0.12)' : 'rgba(255,255,255,0.16)' }}>{s.cta}</motion.button>
        <motion.button whileTap={{ scale: 0.96 }} onClick={() => (i < n - 1 ? go(1) : onClose())} className="flex-1 h-14 rounded-full font-bold flex items-center justify-center gap-2"
          style={{ background: dark ? INK : '#FFFFFF', color: dark ? '#FFFFFF' : INK }}>
          {i < n - 1 ? <>Siguiente <ArrowRight size={18} /></> : '¡A usarla!'}
        </motion.button>
      </div>
    </motion.div>
  );
}

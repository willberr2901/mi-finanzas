/**
 * ════════════════════════════════════════════════════════════════════
 * 👋 BIENVENIDA
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: Pantalla animada de bienvenida (una vez por sesión) y el primer recorrido.
 * Dónde se ve: Al abrir la app.
 * Si lo cambias: Si se traba, la app no pasa de la bienvenida.
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useState } from 'react';
import Kai from '../assistant/Kai';
import { motion, AnimatePresence, useMotionValue, useTransform } from 'framer-motion';
import { getProfile, getMonth, ymOf } from '../../services/payroll/payrollStore';
import { cycleFor, cycleProgress, getPrefs } from '../../utils/prefs';
import { formatCOP } from '../../utils/format';
import { ArrowRight } from 'lucide-react';
import { MODULES } from '../../utils/modules';

const APP_NAME = 'Mi Finanzas';

const TOUR: { key: keyof typeof MODULES; text: string }[] = [
  { key: 'mercado', text: 'Haz tu lista, mira en vivo cuánto llevas y te avisamos si algo subió de precio.' },
  { key: 'finanzas', text: 'Registra lo que entra y sale. Cada gasto se clasifica solo: obligatorios, necesarios, gustos o ahorro.' },
  { key: 'pagos', text: 'Arriendo, servicios y deudas en un calendario, con avisos antes de cada vencimiento.' },
  { key: 'legal', text: 'Sin registro y sin servidores: todo lo que anotes se queda solo en tu celular.' },
];

/** Letras que aparecen una por una. */
const Letters = ({ text, delay = 0, className = '' }: { text: string; delay?: number; className?: string }) => (
  <span role="img" className={className} aria-label={text}>
    {text.split('').map((ch, i) => (
      <motion.span key={i} aria-hidden="true" className="inline-block" initial={{ opacity: 0, y: 18, rotateX: 90 }} animate={{ opacity: 1, y: 0, rotateX: 0 }}
        transition={{ delay: delay + i * 0.045, type: 'spring', damping: 14, stiffness: 200 }}>{ch === ' ' ? ' ' : ch}</motion.span>
    ))}
  </span>
);

const Backdrop = () => (
  <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
    <motion.div className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-[#C6F432]/20 blur-3xl" animate={{ x: [0, 40, 0], y: [0, 30, 0] }} transition={{ duration: 9, repeat: Infinity }} />
    <motion.div className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-[#2F6BFF]/20 blur-3xl" animate={{ x: [0, -30, 0], y: [0, -40, 0] }} transition={{ duration: 11, repeat: Infinity }} />
  </div>
);


/** Datos del día que dejó el Inicio la última vez (solo si son de hoy): para las tarjetas de la apertura. */
interface TodaySnap { t: string | null; bill: { name: string; days: number; amount: string; due?: string } | null; market: number }
/** Datos que dejó el Inicio la última vez. "Hoy puedes gastar" solo si son de hoy; el pago se recalcula con su fecha. */
const todaySnap = (): TodaySnap | null => {
  try {
    const v = JSON.parse(localStorage.getItem('mf_hoy') || 'null');
    if (!v) return null;
    const d = new Date(); const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const fresh = v.d === key;
    let bill = v.bill ?? null;
    if (bill?.due) { const days = Math.round((new Date(`${bill.due}T12:00:00`).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime()) / 86400000); bill = days < -1 ? null : { ...bill, days }; }
    else if (!fresh) bill = null;
    return { t: fresh ? v.t ?? null : null, bill, market: fresh ? v.market ?? 0 : 0 };
  } catch { return null; }
};
const MON = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
/** Próximo pago de nómina (si configuró Mi nómina). */
const nextPay = () => {
  try {
    const p = getProfile(); if (!p) return null;
    const now = new Date(); const mk = (y: number, m: number) => new Date(y, m, Math.min(p.payDay, new Date(y, m + 1, 0).getDate()));
    let d = mk(now.getFullYear(), now.getMonth());
    if (d < new Date(now.getFullYear(), now.getMonth(), now.getDate())) d = mk(now.getFullYear(), now.getMonth() + 1);
    const net = getMonth(ymOf(d)).estimatedNet;
    return { d, net };
  } catch { return null; }
};
const shortCOP = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 2 })} M` : formatCOP(n));

/** Botón que se desliza para entrar (también funciona con un toque). */
function SlideToEnter({ onDone }: { onDone: () => void }) {
  const x = useMotionValue(0);
  const fade = useTransform(x, [0, 160], [1, 0]);
  return (
    <div className="relative h-[62px] rounded-full bg-[#171A22] p-[6px] overflow-hidden" onClick={e => e.stopPropagation()}>
      <motion.span style={{ opacity: fade }} className="absolute inset-0 flex items-center justify-center text-[15px] font-semibold text-[#A1A6B4] pointer-events-none">Desliza para entrar  ›››</motion.span>
      <motion.button drag="x" dragConstraints={{ left: 0, right: 240 }} dragElastic={0.05} dragSnapToOrigin style={{ x }}
        onDragEnd={(_, info) => { if (info.offset.x > 140) onDone(); }} onClick={onDone} aria-label="Entrar a mi app"
        className="relative w-[50px] h-[50px] rounded-full bg-[#C6F432] text-[#111216] flex items-center justify-center shadow-[0_6px_16px_rgba(198,244,50,0.4)]">
        <ArrowRight size={22} strokeWidth={2.8} />
      </motion.button>
    </div>
  );
}

/**
 * Primera vez: bienvenida animada → nombre (opcional) → recorrido por los módulos.
 * Las siguientes veces: un saludo corto de "qué bueno verte de nuevo".
 */
export default function WelcomeExperience({ firstTime, onDone }: { firstTime: boolean; onDone: () => void }) {
  const [step, setStep] = useState<'intro' | 'name' | 'tour'>('intro');
  const [slide, setSlide] = useState(0);
  const [name, setName] = useState('');
  const savedName = localStorage.getItem('miFinanzasUserName');

  // Regreso: saludo breve que se cierra solo.
  useEffect(() => {
    if (firstTime) return;
    const t = setTimeout(onDone, 9000);
    return () => clearTimeout(t);
  }, [firstTime, onDone]);

  const finish = () => {
    localStorage.setItem('miFinanzasWelcomeDone', 'true');
    localStorage.setItem('miFinanzasTutorialSeen', 'true');
    onDone();
  };

  if (!firstTime) {
    const hour = new Date().getHours();
    const greet = hour < 5 ? 'Buenas noches' : hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';
    const snap = todaySnap();
    const pay = nextPay();
    const cyc = cycleFor(new Date(), getPrefs().payDay);
    const prog = cycleProgress(cyc);
    const pct = Math.round((prog.day / cyc.days) * 100);
    const tiles: { bg: string; fg: string; emoji: string; top: string; label: string; value: string }[] = [];
    if (snap?.bill) { const due = snap.bill.due ? new Date(`${snap.bill.due}T12:00:00`) : null; tiles.push({ bg: '#2F6BFF', fg: '#FFFFFF', emoji: '🗓️', top: due ? `${due.getDate()} ${MON[due.getMonth()]}` : snap.bill.days <= 0 ? 'HOY' : `${snap.bill.days} DÍAS`, label: snap.bill.days < 0 ? 'Venció' : snap.bill.days === 0 ? 'Vence hoy' : `En ${snap.bill.days} ${snap.bill.days === 1 ? 'día' : 'días'}`, value: snap.bill.name }); }
    if (pay) tiles.push({ bg: '#8B6CFF', fg: '#FFFFFF', emoji: '💼', top: `${pay.d.getDate()} ${MON[pay.d.getMonth()]}`, label: 'Te pagan', value: pay.net ? shortCOP(pay.net) : 'tu nómina' });
    if (snap && snap.market > 0) tiles.push({ bg: '#FF8A3D', fg: '#111216', emoji: '🛒', top: 'Mercado', label: snap.market === 1 ? 'Te falta' : 'Te faltan', value: `${snap.market} ${snap.market === 1 ? 'cosa' : 'cosas'}` });
    // ✨ Fase 5: portada oscura con saludo grande, Kai al lado, lo de hoy en verde y 3 cuadros de colores
    return (
      <motion.div className="theme-dark fixed inset-0 z-[160] bg-[#0B0D12] overflow-hidden" onClick={onDone}
        initial={{ opacity: 1 }} exit={{ opacity: 0, scale: 1.04 }} transition={{ duration: 0.4 }} role="dialog" aria-label="Bienvenida">
        <motion.div aria-hidden="true" className="absolute -right-16 top-10 w-80 h-80 rounded-full bg-[#C6F432]/25 blur-3xl" animate={{ opacity: [0.5, 1, 0.5] }} transition={{ duration: 3, repeat: Infinity }} />
        <div className="relative max-w-md mx-auto h-full flex flex-col px-5 pt-[max(env(safe-area-inset-top),28px)] text-[#FFFFFF]">
          <div className="flex items-start mt-3">
            <div className="flex-1 min-w-0">
              <p className="text-[13px] text-[#A1A6B4] capitalize">{new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
              <motion.h1 className="v3-head text-[38px] font-semibold leading-[42px] mt-1.5" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 }}>
                {greet.split(' ')[0]}<br />{greet.split(' ').slice(1).join(' ')}{savedName ? ',' : ''}{savedName && <><br /><span className="text-[#C6F432]">{savedName}</span></>}
              </motion.h1>
            </div>
            <motion.div className="-mr-3 mt-1 shrink-0" initial={{ y: -200, scale: 0.6 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', damping: 12, stiffness: 120 }}>
              <Kai mood="hablando" size={136} title="Kai" />
            </motion.div>
          </div>
          <motion.p className="mt-2 self-start max-w-full rounded-[20px] rounded-bl-md bg-[#171A22] px-4 py-3 text-[14px]" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.55, type: 'spring', damping: 14 }}>
            {snap?.t ? 'Hoy vas bien 💪 Te cuento lo importante:' : tiles.length ? 'Qué bueno verte. Esto es lo importante:' : 'Qué bueno verte de nuevo 💚'}
          </motion.p>
          {snap?.t && (
            <motion.div className="mt-3 rounded-[28px] bg-[#C6F432] text-[#111216] p-[18px]" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8, type: 'spring', damping: 18 }}>
              <div className="flex justify-between items-center"><span className="text-[13px] font-semibold opacity-75">Hoy puedes gastar</span><span className="h-[26px] px-2.5 rounded-full bg-[#111216]/[0.12] text-[11.5px] font-bold flex items-center">Vas bien</span></div>
              <p className="v3-head text-[40px] font-bold leading-[46px]">{snap.t}</p>
              <div className="h-2 rounded-full bg-[#111216]/15 mt-2"><motion.div className="h-full rounded-full bg-[#111216]" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ delay: 1, duration: 0.8 }} /></div>
              <div className="flex justify-between text-[11.5px] font-semibold mt-1.5 opacity-75"><span>Vas en el día {prog.day} de {cyc.days}</span><span>Quedan {prog.left} {prog.left === 1 ? 'día' : 'días'}</span></div>
            </motion.div>
          )}
          {tiles.length > 0 && (
            <div className={`mt-2.5 grid gap-2 ${tiles.length === 1 ? 'grid-cols-1' : tiles.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
              {tiles.map((c, i) => (
                <motion.div key={c.label + c.value} className="h-[112px] rounded-[22px] p-3 flex flex-col justify-between min-w-0" style={{ background: c.bg, color: c.fg }}
                  initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1 + i * 0.15, type: 'spring', damping: 18 }}>
                  <span className="flex justify-between items-start text-[10.5px] font-bold opacity-85"><span className="text-[18px] leading-none">{c.emoji}</span>{c.top}</span>
                  <span className="min-w-0"><span className="block text-[11px] opacity-85">{c.label}</span><b className="v3-head block text-[15px] truncate">{c.value}</b></span>
                </motion.div>
              ))}
            </div>
          )}
          <motion.div className="mt-auto mb-[max(env(safe-area-inset-bottom),24px)]" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.4 }}>
            <SlideToEnter onDone={onDone} />
          </motion.div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div className="theme-dark fixed inset-0 z-[160] bg-appbg flex flex-col items-center justify-center px-7" exit={{ opacity: 0 }}>
      <Backdrop />
      <AnimatePresence mode="wait">
        {step === 'intro' && (
          <motion.div key="intro" className="relative flex flex-col items-center text-center" exit={{ opacity: 0, y: -20 }}>
            {/* 🤖 Kai "arranca": se enciende mientras su anillo se llena */}
            <div className="relative w-[200px] h-[200px] flex items-center justify-center">
              <svg className="absolute inset-0 -rotate-90" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="92" stroke="rgba(255,255,255,.08)" strokeWidth="7" fill="none" />
                <motion.circle cx="100" cy="100" r="92" stroke="#C6F432" strokeWidth="7" fill="none" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 8px #C6F432)' }}
                  initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.3, ease: 'easeInOut' }} /></svg>
              <motion.div initial={{ filter: 'brightness(.3) saturate(0)', scale: 0.85 }} animate={{ filter: 'brightness(1) saturate(1)', scale: 1 }} transition={{ duration: 1.2 }}>
                <Kai mood="celebra" size={140} title="Kai" />
              </motion.div>
            </div>
            <motion.p className="mt-3 rounded-2xl bg-[#fff] text-[#0B1026] px-4 py-2 font-extrabold text-[15px]" initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 1.2, type: 'spring', damping: 14 }}>¡Hola! Soy Kai 👋 Te ayudo con tu plata</motion.p>
            <motion.p className="text-slate-300 mt-5" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}>Te damos la bienvenida a</motion.p>
            <h1 className="text-white text-4xl font-extrabold mt-1 tracking-tight"><Letters text={APP_NAME} delay={0.7} /></h1>
            <motion.p className="text-slate-400 mt-3 max-w-xs" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.4 }}>
              El mercado, los pagos y las cuentas de tu hogar, claros y en un solo lugar.
            </motion.p>
            <motion.button onClick={() => setStep('name')} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.7 }}
              className="mt-10 px-10 py-4 rounded-2xl bg-[#C6F432] text-[#111216] font-bold text-lg flex items-center gap-2 active:scale-95">
              Empezar <ArrowRight size={20} />
            </motion.button>
          </motion.div>
        )}

        {step === 'name' && (
          <motion.div key="name" className="relative w-full max-w-sm text-center" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
            <motion.div className="text-5xl" animate={{ rotate: [0, 18, -8, 18, 0] }} transition={{ duration: 1.4, delay: 0.2 }}>👋</motion.div>
            <h2 className="text-white text-2xl font-bold mt-4">¿Cómo quieres que te llamemos?</h2>
            <p className="text-slate-400 text-sm mt-1">Es opcional y queda solo en tu celular.</p>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="Tu nombre o apodo" autoFocus maxLength={24}
              onKeyDown={e => { if (e.key === 'Enter') { if (name.trim()) localStorage.setItem('miFinanzasUserName', name.trim()); setStep('tour'); } }}
              className="mt-6 w-full p-4 bg-white/5 border border-white/15 rounded-2xl text-white text-center text-lg outline-none focus:border-[#C6F432]" />
            <button onClick={() => { if (name.trim()) localStorage.setItem('miFinanzasUserName', name.trim()); setStep('tour'); }}
              className="mt-4 w-full py-4 rounded-2xl bg-[#C6F432] text-[#111216] font-bold">{name.trim() ? `Mucho gusto, ${name.trim()}` : 'Continuar'}</button>
            <button onClick={() => setStep('tour')} className="mt-2 text-slate-400 text-sm py-2">Saltar</button>
          </motion.div>
        )}

        {step === 'tour' && (
          <motion.div key={`tour-${slide}`} className="relative w-full max-w-sm text-center" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }}>
            {(() => {
              const m = MODULES[TOUR[slide].key]; const Icon = m.icon;
              return (
                <>
                  <motion.div initial={{ scale: 0.3, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', damping: 10 }}
                    className="w-28 h-28 mx-auto rounded-full bg-[#111216] ring-4 ring-[#C6F432]/30 flex items-center justify-center shadow-2xl">
                    <Icon size={52} className="text-brand-lime" />
                  </motion.div>
                  <p className={`mt-8 text-xs uppercase tracking-[0.2em] font-bold ${m.accent}`}>{m.label}</p>
                  <h2 className="text-white text-2xl font-bold mt-1">{m.tagline}</h2>
                  <p className="text-slate-300 mt-3 leading-relaxed">{TOUR[slide].text}</p>
                </>
              );
            })()}
            <div className="flex justify-center gap-2 mt-8" aria-hidden="true">
              {TOUR.map((_, i) => <span key={i} className={`h-2 rounded-full transition-all ${i === slide ? 'w-6 bg-white' : 'w-2 bg-white/25'}`} />)}
            </div>
            <button onClick={() => (slide < TOUR.length - 1 ? setSlide(s => s + 1) : finish())}
              className="mt-8 w-full py-4 rounded-2xl bg-[#C6F432] text-[#111216] font-bold flex items-center justify-center gap-2">
              {slide < TOUR.length - 1 ? 'Siguiente' : '¡Vamos!'} <ArrowRight size={18} />
            </button>
            {slide < TOUR.length - 1 && <button onClick={finish} className="mt-2 text-slate-400 text-sm py-2">Saltar recorrido</button>}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

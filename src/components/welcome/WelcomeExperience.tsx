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
import { motion, AnimatePresence } from 'framer-motion';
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


/** Monedas que suben detrás de Kai en el saludo. */
const COINS = Array.from({ length: 9 }, (_, i) => ({ x: (i * 37 + 8) % 92, s: 10 + ((i * 7) % 10), d: (i % 5) * 0.12 }));
/** Datos del día que dejó el Inicio la última vez (solo si son de hoy): para las tarjetas de la apertura. */
interface TodaySnap { t: string | null; bill: { name: string; days: number; amount: string } | null; market: number }
const todaySnap = (): TodaySnap | null => {
  try {
    const v = JSON.parse(localStorage.getItem('mf_hoy') || 'null');
    const d = new Date(); const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    return v && v.d === key ? { t: v.t ?? null, bill: v.bill ?? null, market: v.market ?? 0 } : null;
  } catch { return null; }
};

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
    const t = setTimeout(onDone, 6500);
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
    const cards: { emoji: string; bg: string; top: string; main: string; tag: string; tagCls: string }[] = [];
    if (snap?.t) cards.push({ emoji: '💸', bg: 'bg-[#ECF9C6]', top: 'Hoy puedes gastar', main: snap.t, tag: 'Vas bien', tagCls: 'bg-[#C6F432] text-[#111216]' });
    if (snap?.bill) cards.push({ emoji: '📅', bg: 'bg-[#DCE6FF]', top: snap.bill.days <= 0 ? 'Vence hoy' : `Vence en ${snap.bill.days} día${snap.bill.days === 1 ? '' : 's'}`, main: `${snap.bill.name} · ${snap.bill.amount}`, tag: 'Pagos', tagCls: 'bg-[#2F6BFF] text-[#FFFFFF]' });
    if (snap && snap.market > 0) cards.push({ emoji: '🛒', bg: 'bg-[#FFE4D2]', top: 'Mercado', main: `Faltan ${snap.market} cosa${snap.market === 1 ? '' : 's'}`, tag: 'Ver lista', tagCls: 'bg-[#F4F5F8] text-[#111216]' });
    // ✨ V3: parte negra arriba con Kai Gotita que aparece, saluda y te muestra tu día en tarjetas
    return (
      <motion.div className="fixed inset-0 z-[160] bg-[#EEF0F5] overflow-hidden" onClick={onDone}
        initial={{ opacity: 1 }} exit={{ opacity: 0, scale: 1.04 }} transition={{ duration: 0.4 }} role="dialog" aria-label="Bienvenida">
        <div className="absolute inset-x-0 top-0 h-[52%] bg-[#111216] rounded-b-[44px] overflow-hidden" aria-hidden="true">
          <motion.div className="absolute left-1/2 top-[30%] -translate-x-1/2 w-64 h-64 rounded-full bg-[#C6F432]/25 blur-3xl" animate={{ opacity: [0.5, 1, 0.5] }} transition={{ duration: 3, repeat: Infinity }} />
          {COINS.slice(0, 5).map((c, i) => (
            <motion.span key={i} className="absolute rounded-full bg-[#FFFFFF]" style={{ left: `${c.x}%`, top: `${20 + (i * 13) % 60}%`, width: 4, height: 4 }}
              animate={{ opacity: [0.15, 1, 0.15] }} transition={{ duration: 2.4, delay: i * 0.4, repeat: Infinity }} />
          ))}
        </div>
        <div className="relative max-w-md mx-auto h-full flex flex-col px-5 pt-[max(env(safe-area-inset-top),20px)]">
          <span className="self-start mt-2 h-8 px-3 rounded-full bg-[#FFFFFF]/10 text-[#FFFFFF] text-xs font-semibold flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#C6F432] v2-live" />{new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })}
          </span>
          <motion.div className="mx-auto mt-4" initial={{ y: -260, scale: 0.6 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', damping: 12, stiffness: 120 }}>
            <Kai mood="hablando" size={170} title="Kai" />
          </motion.div>
          <motion.div className="mx-auto mt-2 w-[300px] max-w-full rounded-[22px] rounded-bl-md bg-[#FFFFFF] px-4 py-3 text-center shadow-xl"
            initial={{ opacity: 0, scale: 0.7, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ delay: 0.55, type: 'spring', damping: 14 }}>
            <p className="v3-head text-[20px] font-semibold text-[#111216]">¡{greet}{savedName ? `, ${savedName}` : ''}! 👋</p>
            <p className="text-[13.5px] text-[#6B7280]">{cards.length ? 'Ya te tengo listo tu día' : 'Qué bueno verte de nuevo'}</p>
          </motion.div>
          <div className="mt-5 flex flex-col gap-2.5">
            {cards.map((c, i) => (
              <motion.div key={c.top} className="h-[66px] rounded-[22px] bg-[#FFFFFF] shadow-[0_6px_18px_rgba(16,24,40,0.07)] px-3 flex items-center gap-3"
                initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 + i * 0.18, type: 'spring', damping: 18 }}>
                <span className={`w-[46px] h-[46px] rounded-[15px] ${c.bg} flex items-center justify-center text-[21px]`} aria-hidden="true">{c.emoji}</span>
                <span className="flex-1 min-w-0"><span className="block text-xs text-[#6B7280]">{c.top}</span><span className="block text-[15px] font-bold text-[#111216] truncate">{c.main}</span></span>
                <span className={`h-[30px] px-3 rounded-full text-xs font-bold flex items-center shrink-0 ${c.tagCls}`}>{c.tag}</span>
              </motion.div>
            ))}
          </div>
          <motion.button onClick={e => { e.stopPropagation(); onDone(); }} className="mt-auto mb-[max(env(safe-area-inset-bottom),24px)] h-[58px] rounded-full bg-[#111216] text-[#FFFFFF] text-base font-semibold flex items-center justify-between pl-6 pr-2 active:scale-[0.98]"
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.5 }}>
            Entrar a mi app<span className="w-11 h-11 rounded-full bg-[#C6F432] text-[#111216] flex items-center justify-center"><ArrowRight size={20} /></span>
          </motion.button>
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

/**
 * 🎬 MINI "VIDEOS" ANIMADOS DE CADA NOVEDAD
 * Son animaciones dibujadas con código (se repiten solas, como un video corto),
 * así no pesan nada y se ven nítidas en cualquier celular.
 * Para una novedad nueva: agrega aquí su demo y úsala en services/releaseStories.ts.
 */
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import KaiCoffee, { KaiSays } from '../support/KaiCoffee';
import Kai, { type KaiMood } from '../assistant/Kai';
import { Jar } from '../goals/PiggyCounter';
import { ShieldCheck, Smartphone, FileLock2 } from 'lucide-react';
import { DemoV3Plus, DemoV3KaiChat, DemoV3Back, DemoV3Payroll, DemoV3Market, DemoV3Gotita } from './V3Demos';

const loop = { repeat: Infinity, repeatDelay: 0.8 };
const Phone = ({ children }: { children: React.ReactNode }) => (
  <div className="relative w-[170px] h-[230px] rounded-[28px] bg-[#0B1026] ring-[6px] ring-[#1A2140] shadow-2xl shadow-black/60 overflow-hidden mx-auto p-3">{children}</div>
);

/** 📊 Resumen del mes: barras que crecen y número que sube. */
export function DemoRecap() {
  const bars = [{ c: '#C6F432', w: 92, l: 'Arriendo' }, { c: '#7DD3FC', w: 60, l: 'Mercado' }, { c: '#F9A8D4', w: 38, l: 'Salidas' }];
  return (
    <Phone>
      <p className="text-[8px] font-extrabold tracking-widest text-slate-400">TU OCTUBRE</p>
      <p className="text-[11px] text-white font-extrabold mt-1">Ahorraste</p>
      <motion.p className="text-[22px] font-extrabold text-brand-lime leading-none" initial={{ opacity: 0, y: 8 }} animate={{ opacity: [0, 1, 1, 0], y: [8, 0, 0, 0] }} transition={{ duration: 4, times: [0, 0.15, 0.9, 1], ...loop }}>$950.000</motion.p>
      <div className="mt-3 space-y-2.5">
        {bars.map((b, i) => (
          <div key={b.l}>
            <p className="text-[8px] text-slate-300 font-bold">{b.l}</p>
            <div className="h-2.5 rounded-full bg-white/10 overflow-hidden"><motion.div className="h-full rounded-full" style={{ background: b.c }} animate={{ width: ['0%', `${b.w}%`, `${b.w}%`, '0%'] }} transition={{ duration: 4, times: [0, 0.3 + i * 0.08, 0.9, 1], ...loop }} /></div>
          </div>
        ))}
      </div>
      <motion.div className="mt-3 rounded-xl bg-emerald-500/15 p-2" animate={{ opacity: [0, 0, 1, 1, 0] }} transition={{ duration: 4, times: [0, 0.45, 0.55, 0.9, 1], ...loop }}>
        <p className="text-[8px] text-emerald-300 font-extrabold">👏 BAJÓ</p><p className="text-[10px] text-white font-extrabold">Mercado −$100.000</p>
      </motion.div>
    </Phone>
  );
}

/** 🎯 Anillos que se llenan. */
export function DemoRings() {
  const r = [{ p: 0.62, c: 'stroke-brand-lime', l: 'Mercado' }, { p: 0.86, c: 'stroke-amber-400', l: 'Salidas' }, { p: 1, c: 'stroke-rose-400', l: 'Ropa' }];
  const C = 2 * Math.PI * 22;
  return (
    <div className="flex justify-center gap-3">
      {r.map((x, i) => (
        <div key={x.l} className="w-[86px] rounded-2xl bg-white/[0.06] p-2 text-center">
          <svg viewBox="0 0 50 50" className="w-16 h-16 mx-auto -rotate-90"><circle cx="25" cy="25" r="22" fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="6" />
            <motion.circle cx="25" cy="25" r="22" fill="none" strokeWidth="6" strokeLinecap="round" strokeDasharray={C} className={x.c}
              animate={{ strokeDashoffset: [C, C * (1 - x.p), C * (1 - x.p), C] }} transition={{ duration: 3.6, times: [0, 0.35 + i * 0.08, 0.9, 1], ...loop }} /></svg>
          <p className="text-[11px] text-white font-bold mt-1">{x.l}</p>
          <p className="text-[10px] text-slate-400">{Math.round(x.p * 100)}%</p>
        </div>
      ))}
    </div>
  );
}

/** 📳 Vibración suave al tocar. */
export function DemoHaptics() {
  return (
    <div className="relative h-[200px] flex items-center justify-center">
      {[0, 1, 2].map(i => (
        <motion.span key={i} className="absolute w-28 h-28 rounded-full border-2 border-brand-lime" animate={{ scale: [0.6, 1.8], opacity: [0.7, 0] }} transition={{ duration: 1.8, delay: i * 0.6, repeat: Infinity }} />
      ))}
      <motion.div animate={{ x: [0, -4, 4, -3, 3, 0, 0], rotate: [0, -3, 3, -2, 2, 0, 0] }} transition={{ duration: 1.8, times: [0, 0.05, 0.1, 0.15, 0.2, 0.25, 1], repeat: Infinity }}>
        <Smartphone size={80} className="text-white" strokeWidth={1.5} />
      </motion.div>
      <motion.span className="absolute bottom-6 px-3 py-1 rounded-full bg-brand-lime text-brand-ink text-xs font-extrabold" animate={{ opacity: [0, 1, 1, 0] }} transition={{ duration: 1.8, times: [0, 0.1, 0.6, 1], repeat: Infinity }}>✓ Gasto guardado</motion.span>
    </div>
  );
}

/** 💾 Respaldo: tu celular → candado → archivo seguro. */
export function DemoBackup() {
  return (
    <div className="h-[200px] flex items-center justify-center gap-4">
      <Smartphone size={58} className="text-white" strokeWidth={1.5} />
      <div className="relative w-24 h-6">
        <motion.div className="absolute top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg bg-sky-300 flex items-center justify-center" animate={{ left: ['0%', '75%'], opacity: [0, 1, 1, 0] }} transition={{ duration: 2, repeat: Infinity, repeatDelay: 0.4 }}>
          <ShieldCheck size={14} className="text-[#06122B]" />
        </motion.div>
        <div className="absolute inset-x-0 top-1/2 border-t-2 border-dashed border-white/20" />
      </div>
      <motion.div animate={{ scale: [1, 1.12, 1] }} transition={{ duration: 2, repeat: Infinity, repeatDelay: 0.4, times: [0, 0.9, 1] }}>
        <FileLock2 size={58} className="text-sky-300" strokeWidth={1.5} />
      </motion.div>
    </div>
  );
}

/** ☕ Apóyanos: monedas que caen en la taza y un corazón. */
export function DemoSupport() {
  const lines: [KaiMood, string][] = [['feliz', '¿Me invitas un tintico? ☕'], ['feliz', '¡Desde $100 ya me alegras!'], ['celebra', '¡Gracias por apoyarnos! 💚']];
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI(x => (x + 1) % lines.length), 1900); return () => clearInterval(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex flex-col items-center pt-1">
      <KaiCoffee mood={lines[i][0]} size={130} />
      <div className="h-11 mt-1 w-full"><KaiSays text={lines[i][1]} k={i} /></div>
    </div>
  );
}

/** 🤖 Kai: cambia de cara y dice lo que hace en cada paso. */
export function DemoKai() {
  const steps: [KaiMood, string][] = [['feliz', '¡Hola! Soy Kai 👋'], ['pensando', '¿Cuánto te entra y cuándo te pagan?'], ['normal', 'Ahorrar 10% = $280.000 al mes'], ['calma', 'No te preocupes 💚 primero liberamos deuda'], ['celebra', '¡Plan listo!']];
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI(x => (x + 1) % steps.length), 1700); return () => clearInterval(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex flex-col items-center">
      <Kai mood={steps[i][0]} size={150} />
      <div className="h-12 -mt-2 flex items-start">
        <AnimatePresence mode="wait">
          <motion.p key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="px-4 py-2 rounded-[4px_16px_16px_16px] bg-[#1B2350] ring-1 ring-white/10 text-white text-[13px] font-semibold">{steps[i][1]}</motion.p>
        </AnimatePresence>
      </div>
    </div>
  );
}

/** 🔔 Aviso con botón: llega la notificación y se toca "Sí, registrar". */
export function DemoNotif() {
  return (
    <div className="h-[200px] flex flex-col items-center justify-center gap-2">
      <motion.div className="w-[250px] rounded-[18px] bg-white/95 text-[#0B1026] p-3 shadow-xl" animate={{ y: [-40, 0, 0, 0], opacity: [0, 1, 1, 0] }} transition={{ duration: 3.4, times: [0, 0.15, 0.85, 1], repeat: Infinity }}>
        <p className="text-[10px] font-extrabold text-slate-500">MI FINANZAS · ahora</p>
        <p className="text-[13px] font-extrabold mt-0.5">💚 ¡Hoy te pagan!</p>
        <p className="text-[11px] text-slate-600">¿Ya te llegaron los $1.400.000?</p>
        <div className="flex gap-1.5 mt-2">
          <motion.span className="flex-1 text-center text-[11px] font-extrabold rounded-lg py-1.5 bg-[#0B1026] text-[#C6F432]" animate={{ scale: [1, 1, 0.9, 1] }} transition={{ duration: 3.4, times: [0, 0.45, 0.5, 0.55], repeat: Infinity }}>✅ Sí, registrar</motion.span>
          <span className="flex-1 text-center text-[11px] font-extrabold rounded-lg py-1.5 bg-black/5">⏰ Más tarde</span>
        </div>
      </motion.div>
      <motion.p className="text-[12px] font-extrabold text-brand-lime" animate={{ opacity: [0, 0, 1, 1, 0] }} transition={{ duration: 3.4, times: [0, 0.5, 0.6, 0.9, 1], repeat: Infinity }}>✅ Sueldo registrado · anillos al día</motion.p>
    </div>
  );
}

/** 🔄 Deudas del hogar: dos celulares que se pasan la deuda. */
export function DemoDebts() {
  const P = ({ n, c }: { n: string; c: string }) => (
    <div className="w-[92px] h-[150px] rounded-[20px] bg-[#0B1026] ring-4 ring-[#1A2140] p-2 flex flex-col gap-1.5">
      <p className="text-[9px] font-extrabold" style={{ color: c }}>{n}</p>
      <div className="rounded-lg bg-white/[0.07] p-1.5"><p className="text-[9px] font-bold text-white">🏦 Crédito</p><p className="text-[8px] text-slate-400">$420.000</p></div>
      <div className="rounded-lg bg-white/[0.07] p-1.5"><p className="text-[9px] font-bold text-white">💳 Tarjeta</p><p className="text-[8px] text-slate-400">$250.000</p></div>
    </div>
  );
  return (
    <div className="h-[200px] flex items-center justify-center gap-3">
      <P n="GATO" c="#C6F432" />
      <div className="relative w-16 h-8">
        <motion.span className="absolute top-0 text-xl" animate={{ left: ['0%', '70%'], opacity: [0, 1, 1, 0] }} transition={{ duration: 1.8, repeat: Infinity }}>🔒</motion.span>
        <motion.span className="absolute bottom-0 text-sm font-extrabold text-emerald-300" animate={{ opacity: [0, 1, 0] }} transition={{ duration: 1.8, repeat: Infinity }}>✅ pagó</motion.span>
      </div>
      <P n="SU PAREJA" c="#F9A8D4" />
    </div>
  );
}

/** 🪙 Alcancía: el frasco se llena y el total sube. */
export function DemoPiggy() {
  return (
    <div className="h-[230px] flex flex-col items-center justify-center scale-[0.78] -my-6">
      <Jar level={0.8} />
      <motion.p className="text-[30px] font-extrabold text-brand-lime -mt-1" animate={{ opacity: [0, 1] }} transition={{ delay: 1 }}>$50.250</motion.p>
    </div>
  );
}

/** ⭐ Estrellas que se llenan una por una. */
export function DemoStars() {
  return (
    <div className="h-[200px] flex flex-col items-center justify-center gap-3">
      <div className="flex gap-1.5">
        {[0, 1, 2, 3, 4].map(i => (
          <motion.span key={i} className="text-[40px]" animate={{ scale: [0.6, 1.3, 1], opacity: [0.25, 1, 1] }} transition={{ delay: 0.3 + i * 0.25, duration: 0.5, repeat: Infinity, repeatDelay: 2.4 }}>⭐</motion.span>
        ))}
      </div>
      <p className="text-[14px] font-bold text-yellow-300">¡Me encanta! 😍</p>
    </div>
  );
}


/** 🎡 Botón + en rueda: los botones salen alrededor de Kai. */
export function DemoWheel() {
  const ic = ['🎙️', '➖', '➕', '🛒', '🗓️', '🏦'];
  return (
    <Phone>
      <div className="absolute left-1/2 top-1/2 w-0 h-0">
        <div className="absolute -left-[70px] -top-[70px] w-[140px] h-[140px] rounded-full border border-[#8B5CF6]/40 bg-[radial-gradient(circle,rgba(79,70,229,.35),transparent_70%)]" />
        {ic.map((e, i) => {
          const a = (Math.PI / 180) * (90 - 60 * i); const x = 56 * Math.cos(a), y = -56 * Math.sin(a);
          return <motion.span key={i} className="absolute -left-[15px] -top-[15px] w-[30px] h-[30px] rounded-full flex items-center justify-center text-[13px] ring-1 ring-white/25" style={{ background: i % 2 ? 'linear-gradient(135deg,#7C3AED,#4F46E5)' : 'linear-gradient(135deg,#4F46E5,#0EA5E9)' }}
            animate={{ x: [0, x, x, 0], y: [0, y, y, 0], scale: [0, 1, 1, 0] }} transition={{ duration: 3.6, times: [0, 0.2 + i * 0.03, 0.85, 1], ...loop }}>{e}</motion.span>;
        })}
        <span className="absolute -left-[26px] -top-[26px] w-[52px] h-[52px] rounded-full bg-[#0B1026] ring-2 ring-brand-lime flex items-center justify-center"><Kai mood="feliz" size={40} /></span>
      </div>
      <span className="absolute bottom-3 right-3 w-8 h-8 rounded-[10px] bg-brand-lime text-brand-ink font-extrabold flex items-center justify-center">+</span>
    </Phone>
  );
}

/** 🎄 Navidad: Kai Noel con nieve cayendo. */
export function DemoXmas() {
  return (
    <Phone>
      {Array.from({ length: 14 }, (_, i) => (
        <motion.span key={i} className="absolute w-1.5 h-1.5 rounded-full bg-white/80" style={{ left: `${(i * 37) % 100}%` }}
          animate={{ y: [-10, 240], opacity: [0, 1, 1, 0] }} transition={{ duration: 3 + (i % 4) * 0.5, repeat: Infinity, delay: (i % 7) * 0.4, ease: 'linear' }} />
      ))}
      <div className="flex justify-center mt-4"><Kai mood="celebra" size={110} /></div>
      <p className="text-center text-[13px] font-extrabold text-white mt-1">¡Llegó Kai Noel! 🎅</p>
      <p className="text-center text-[9px] font-bold text-red-300">Del 1 de diciembre al 6 de enero</p>
    </Phone>
  );
}

/** 🛡️ Seguridad: aviso de intentos con PIN y pantalla que se oculta. */
export function DemoShield() {
  return (
    <Phone>
      <motion.div className="rounded-xl bg-white/[0.06] p-2.5 text-center" animate={{ filter: ['blur(0px)', 'blur(0px)', 'blur(6px)', 'blur(6px)', 'blur(0px)'] }} transition={{ duration: 4.5, times: [0, 0.4, 0.5, 0.85, 1], ...loop }}>
        <p className="text-[8px] text-slate-400 font-bold">TU SALDO</p><p className="text-[18px] font-extrabold text-brand-lime">$1.250.000</p>
      </motion.div>
      <motion.p className="text-center text-[8.5px] font-bold text-slate-300 mt-1" animate={{ opacity: [0, 0, 1, 1, 0] }} transition={{ duration: 4.5, times: [0, 0.45, 0.5, 0.85, 1], ...loop }}>🙈 Oculto al cambiar de app</motion.p>
      <motion.div className="mt-3 rounded-xl bg-[#3B0D16] ring-1 ring-rose-400/40 p-2.5 text-center" animate={{ opacity: [0, 1, 1, 0], y: [10, 0, 0, 0] }} transition={{ duration: 4.5, times: [0, 0.12, 0.9, 1], ...loop }}>
        <p className="text-[10px] font-extrabold text-white">🚨 Alguien intentó entrar</p><p className="text-[8.5px] text-slate-300 font-semibold">3 intentos · hoy 6:48 p. m.</p>
      </motion.div>
    </Phone>
  );
}

/** 🤝 Préstamos: verde abonos, rojo "le presté más", con fecha y hora. */
export function DemoLoans() {
  const rows: [string, string, string, string][] = [['#22C55E', '↓', 'Abonó', '−$70.000'], ['#F43F5E', '↑', 'Le prestaste más', '+$50.000'], ['#22C55E', '↓', 'Abonó', '−$130.000']];
  return (
    <Phone>
      <p className="text-[9px] font-extrabold text-slate-400 tracking-wider">JUAN TE DEBE</p>
      <p className="text-[20px] font-extrabold text-brand-lime leading-none">$100.000</p>
      <div className="mt-2 space-y-1.5">
        {rows.map(([c, ic, t, a], i) => (
          <motion.div key={i} className="flex items-center gap-1.5 rounded-lg px-1.5 py-1" style={{ background: `${c}22`, border: `1px solid ${c}66` }}
            animate={{ opacity: [0, 1, 1, 0], x: [-12, 0, 0, 0] }} transition={{ duration: 4.2, times: [0, 0.12 + i * 0.08, 0.9, 1], ...loop }}>
            <span className="w-4 h-4 rounded-full text-[9px] font-black text-white flex items-center justify-center" style={{ background: c }}>{ic}</span>
            <span className="flex-1 text-[9px] font-bold text-white">{t}<span className="block text-[7.5px] text-slate-400">14 nov · 9:40 p. m.</span></span>
            <span className="text-[9.5px] font-extrabold" style={{ color: c }}>{a}</span>
          </motion.div>
        ))}
      </div>
    </Phone>
  );
}

export function DemoCards() {
  const cards: [string, string, string][] = [['#7C3AED,#C026D3', 'Principal', '4821'], ['#F59E0B,#EAB308', 'Compras', '1290'], ['#0D9488,#06B6D4', 'Crédito', '7755']];
  return (
    <Phone>
      <div className="relative h-[120px]">
        {cards.map(([g, n, l], i) => (
          <motion.div key={i} className="absolute left-0 right-0 h-[74px] rounded-xl p-2 text-white shadow-lg" style={{ background: `linear-gradient(135deg,${g})`, top: i * 22 }}
            animate={{ y: [30, 0, 0, 30], opacity: [0, 1, 1, 0] }} transition={{ duration: 4.2, times: [0, 0.15 + i * 0.08, 0.9, 1], ...loop }}>
            <span className="block w-5 h-3.5 rounded-[3px] bg-yellow-200/80" />
            <span className="absolute left-2 bottom-1.5 text-[9px] font-extrabold">{n}</span>
            <span className="absolute right-2 bottom-1.5 text-[9px] font-bold">•••• {l}</span>
          </motion.div>
        ))}
      </div>
      <div className="flex gap-1 mt-1 text-[8px] font-bold"><span className="px-1.5 py-0.5 rounded-full bg-white/10 text-white">✂️ Corte 20</span><span className="px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300">⏰ Paga el 5</span></div>
    </Phone>
  );
}

export function DemoDonut() {
  const parts: [string, number, string][] = [['#60A5FA', 0.32, '🛒'], ['#F472B6', 0.28, '🏠'], ['#FBBF24', 0.18, '💡'], ['#34D399', 0.12, '🚌'], ['#E879F9', 0.1, '🎬']];
  const R = 34, C = 2 * Math.PI * R; let acc = 0;
  return (
    <Phone>
      <div className="relative w-[110px] h-[110px] mx-auto">
        <svg width="110" height="110" className="-rotate-90">
          {parts.map(([c, f], i) => { const off = acc; acc += f; return <motion.circle key={i} cx="55" cy="55" r={R} fill="none" stroke={c} strokeWidth="13" strokeDasharray={`${f * C - 2} ${C}`} strokeDashoffset={-off * C} animate={{ opacity: [0, 1, 1, 0] }} transition={{ duration: 4.2, times: [0, 0.1 + i * 0.06, 0.9, 1], ...loop }} />; })}
        </svg>
        {(() => { let a2 = 0; return parts.map(([c, f, e], i) => { const ang = 2 * Math.PI * (a2 + f / 2) - Math.PI / 2; a2 += f; return <span key={i} className="absolute w-5 h-5 -ml-2.5 -mt-2.5 rounded-full bg-[#0B1026] text-[10px] flex items-center justify-center" style={{ left: 55 + 48 * Math.cos(ang), top: 55 + 48 * Math.sin(ang), border: `1.5px solid ${c}` }}>{e}</span>; }); })()}
        <span className="absolute inset-0 flex flex-col items-center justify-center text-white text-[13px] font-extrabold">$2,4M</span>
      </div>
    </Phone>
  );
}

export function DemoPayroll() {
  const bars = [0.5, 0.68, 0.57, 0.79, 0.9, 1];
  return (
    <Phone>
      <p className="text-[8px] text-slate-400">Te llegaría el 30</p>
      <motion.p className="text-[17px] font-extrabold text-white tabular-nums" animate={{ opacity: [0, 1, 1, 0] }} transition={{ duration: 4, times: [0, 0.15, 0.9, 1], ...loop }}>$3.141.224</motion.p>
      <div className="flex items-end gap-1 h-14 mt-2">
        {bars.map((h, i) => (
          <motion.span key={i} className="flex-1 rounded-t-[4px]" style={{ height: `${h * 100}%`, transformOrigin: 'bottom', ...(i === 5 ? { border: '1.5px dashed #C6F432', background: 'rgba(198,244,50,.12)' } : { background: 'linear-gradient(180deg,#7C7CFF,#3B3B9E)' }) }}
            animate={{ scaleY: [0, 1, 1, 0] }} transition={{ duration: 4, times: [0, 0.2 + i * 0.05, 0.9, 1], ...loop }} />
        ))}
      </div>
      <div className="flex gap-1 mt-2 text-[7.5px] font-bold"><span className="px-1.5 py-0.5 rounded-full bg-[#7C7CFF33] text-[#C4C4FF]">Prima +$473 mil</span><span className="px-1.5 py-0.5 rounded-full bg-[#4ADE8033] text-[#86EFAC]">✓ cuadra</span></div>
    </Phone>
  );
}

export const DEMOS = { v3plus: DemoV3Plus, v3kaichat: DemoV3KaiChat, v3back: DemoV3Back, v3payroll: DemoV3Payroll, v3market: DemoV3Market, v3gotita: DemoV3Gotita, payroll: DemoPayroll, cards: DemoCards, donut: DemoDonut, loans: DemoLoans, wheel: DemoWheel, xmas: DemoXmas, shield: DemoShield, kai: DemoKai, piggy: DemoPiggy, stars: DemoStars, notif: DemoNotif, debts: DemoDebts, recap: DemoRecap, rings: DemoRings, haptics: DemoHaptics, backup: DemoBackup, support: DemoSupport } as const;
export type DemoId = keyof typeof DEMOS;

/**
 * ════════════════════════════════════════════════════════════════════
 * ⬆️ VENTANA DE ACTUALIZACIÓN v2 (con Kai)
 * ────────────────────────────────────────────────────────────────────
 * Sale cuando hay una VERSIÓN GRANDE lista (version.json con silent=false):
 *   1) "Tu app tiene cosas nuevas": Kai dentro de un anillo, chip de versión,
 *      la novedad estrella y las demás en mosaico. [Actualizar ahora] [Más tarde]
 *   2) Instalando: el anillo se llena con el % (como los anillos del Inicio).
 *   3) "¡Ya tienes la vX!" → recarga y se abren las Novedades (historia).
 * "Más tarde": se instala sola cuando sales de la app.
 * En la app de pruebas se puede ver desde el botón 🧪 → "Ver ventana de actualización".
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import Kai from '../assistant/Kai';
import { haptic } from '../../utils/haptics';

export interface UpdateInfo { version: string; notes: string[] }
type Step = 'ask' | 'installing' | 'done';

const split = (n: string) => { const i = n.indexOf(' '); return i > 0 && i <= 4 ? [n.slice(0, i), n.slice(i + 1)] : ['✨', n]; };
const short = (v: string) => v.replace(/\.0$/, '');

/** Kai dentro de un anillo que se llena (0–100). */
function KaiRing({ pct, mood, size = 168 }: { pct: number; mood: 'celebra' | 'pensando' | 'feliz'; size?: number }) {
  const r = size / 2 - 9, c = 2 * Math.PI * r;
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90" aria-hidden="true">
        <defs><linearGradient id="upd-ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#C6F432" /><stop offset="100%" stopColor="#C6F432" /></linearGradient></defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.10)" strokeWidth="10" />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="url(#upd-ring)" strokeWidth="10" strokeLinecap="round"
          strokeDasharray={c} animate={{ strokeDashoffset: c * (1 - pct / 100) }} transition={{ ease: 'easeOut', duration: 0.5 }} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center"><Kai mood={mood} size={size * 0.62} /></div>
    </div>
  );
}

export default function UpdateWindow({ info, onInstall, onLater, demo }: { info: UpdateInfo; onInstall: () => void; onLater: () => void; demo?: boolean }) {
  const [step, setStep] = useState<Step>('ask');
  const [pct, setPct] = useState(0);
  const timer = useRef<number>();
  const v = short(info.version);
  const [star, ...rest] = info.notes;
  const tiles = rest.slice(0, 5);
  const more = rest.length - tiles.length;

  // Al terminar (la app avisa con 'mf:update-done') llena el anillo y celebra.
  useEffect(() => {
    const done = () => { window.clearInterval(timer.current); setPct(100); setStep('done'); haptic('success'); };
    window.addEventListener('mf:update-done', done);
    return () => { window.removeEventListener('mf:update-done', done); window.clearInterval(timer.current); };
  }, []);

  const install = () => {
    haptic('light'); setStep('installing'); setPct(4);
    timer.current = window.setInterval(() => setPct(p => (p < 92 ? p + Math.max(1, Math.round((92 - p) / 9)) : p)), 140);
    onInstall();
    if (demo) window.setTimeout(() => window.dispatchEvent(new Event('mf:update-done')), 2600);
  };

  return createPortal(
    <motion.div className="theme-dark fixed inset-0 z-[200] bg-[#0B0D12] flex items-center justify-center p-5 overflow-hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div role="dialog" aria-modal="true" aria-labelledby="upd-title" initial={{ y: 40, scale: 0.94 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', damping: 22 }}
        className="relative w-full max-w-sm text-white max-h-[92vh] overflow-y-auto">
        <motion.div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-24 -translate-x-1/2 w-72 h-72 rounded-full bg-[#2F6BFF]/30 blur-3xl" animate={{ opacity: [0.5, 1, 0.5] }} transition={{ duration: 3, repeat: Infinity }} />
        <AnimatePresence mode="wait">
          {step === 'ask' ? (
            <motion.div key="ask" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.96 }}>
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-extrabold tracking-[2px] text-slate-300">⬆️ ACTUALIZACIÓN</p>
                <span className="h-7 px-3 rounded-full bg-[#C6F432] text-[#111216] text-[12px] font-bold flex items-center">Versión {v}</span>
              </div>
              <div className="mt-2"><KaiRing pct={78} mood="celebra" size={150} /></div>
              <h2 id="upd-title" className="v3-head text-center text-[26px] font-semibold leading-tight mt-1">Hay una versión <span className="text-[#C6F432]">nueva</span></h2>
              <p className="text-center text-[13px] text-[#A1A6B4] mt-1">Tarda unos segundos y tus datos se quedan como están</p>
              {star && (
                <div className="mt-3 flex items-center gap-3 rounded-[20px] bg-[#FFFFFF]/[0.06] px-3 py-2.5">
                  <span className="text-2xl" aria-hidden="true">⭐</span>
                  <span><span className="block text-[10px] font-extrabold tracking-[1.5px] text-brand-lime">LA ESTRELLA</span><span className="block text-[13px] font-bold leading-snug">{split(star)[1]}</span></span>
                </div>
              )}
              <div className="grid grid-cols-3 gap-2 mt-2.5">
                {tiles.map(n => { const [e, t] = split(n); return (
                  <div key={n} className="rounded-[18px] bg-[#FFFFFF]/[0.06] p-2.5 min-h-[78px]">
                    <span className="text-lg leading-none" aria-hidden="true">{e}</span>
                    <p className="text-[10.5px] font-bold leading-tight mt-1 line-clamp-3">{t}</p>
                  </div>
                ); })}
                {more > 0 && <div className="rounded-[18px] bg-[#FFFFFF]/[0.06] p-2.5 flex items-center justify-center text-[13px] font-bold text-[#C6F432]">+{more} más</div>}
              </div>
              <motion.button whileTap={{ scale: 0.96 }} onClick={install} className="mt-4 w-full h-14 rounded-full bg-[#C6F432] text-[#111216] font-bold text-base">Actualizar ahora</motion.button>
              <button onClick={onLater} className="mt-1.5 w-full h-11 text-sm font-bold text-slate-400">Más tarde</button>
            </motion.div>
          ) : (
            <motion.div key="inst" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="py-3 text-center">
              <KaiRing pct={pct} mood={step === 'done' ? 'celebra' : 'pensando'} size={176} />
              {step === 'done' ? (
                <>
                  <p className="v3-head text-[26px] font-semibold mt-3">¡Listo! 🎉</p>
                  <p className="text-[14px] text-[#A1A6B4]">Ya tienes la versión {v} con tus datos completos</p>
                  <p className="text-[12.5px] text-slate-400 font-semibold mt-1">Abriendo las novedades…</p>
                </>
              ) : (
                <>
                  <p className="v3-head text-[38px] font-semibold text-[#C6F432] leading-none mt-3" aria-live="polite">{pct}%</p>
                  <p className="text-[16px] font-extrabold mt-1">Instalando la v{v}…</p>
                  <ul className="mt-4 mx-auto max-w-[280px] rounded-[20px] bg-[#FFFFFF]/[0.06] px-4 py-1 text-left">
                    {[['Guardar una copia de tus datos', pct >= 10], ['Descargar la versión nueva', pct >= 60], ['Revisar que no falte nada', false]].map(([l, ok], k) => (
                      <li key={k} className="h-11 flex items-center gap-2.5 text-[14px]">
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[12px] font-extrabold ${ok ? 'bg-[#C6F432] text-[#111216]' : 'border-2 border-[#FFFFFF]/25'}`}>{ok ? '✓' : ''}</span>
                        <span className={ok ? '' : 'opacity-60'}>{l as string}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3 inline-block rounded-full bg-[#FFFFFF] text-[#111216] text-[12.5px] font-semibold px-4 py-2">Tus datos se quedan donde están 🔒</div>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>,
    document.body,
  );
}

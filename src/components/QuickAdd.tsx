/**
 * ════════════════════════════════════════════════════════════════════
 * ➕ BOTÓN FLOTANTE "+"
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: Botón redondo abajo a la derecha para registrar un gasto o ingreso rápido, dictarlo por voz 🎤
 *           ("gasté 25 mil en almuerzo") o pegar la notificación del banco.
 * Dónde se ve: Inicio, Finanzas, Pagos y Ajustes (se oculta en Mercado, Escáner y Privacidad).
 * Cómo se ve: al tocar el + se abre la RUEDA CON KAI en el centro de la pantalla
 *   (Dictar, Gasto, Ingreso, Mercado, Pago fijo, Del banco alrededor; tocar a Kai = dictar).
 *   Gasto/Ingreso abren abajo la hoja para escribir el valor. El + se vuelve × en la misma esquina.
 * Si lo cambias: Cambia el registro rápido de movimientos.
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, X, ArrowDownCircle, ArrowUpCircle, ShoppingCart, CalendarPlus, Check, MessageSquareText, ChevronRight, Mic } from 'lucide-react';
import { openPasteMovement } from './quick/PasteMovementSheet';
import VoiceSheet from './voice/VoiceSheet';
import MoneyInput from './ui/MoneyInput';
import { db } from '../utils/database';
import { guessCategory, segmentOf, SEGMENT_INFO } from '../utils/categories';
import { formatCOP, todayISO } from '../utils/format';
import { notify } from '../services/notificationService';
import { findMatchingBill, markPaidFromTransaction } from '../services/billsService';
import { haptic } from '../utils/haptics';
import Kai from './assistant/Kai';
import { Landmark } from 'lucide-react';

/** Botón flotante "+": registra rápido un gasto o ingreso, o salta a Mercado / Pagos, desde cualquier pantalla. */
export default function QuickAdd({ hidden }: { hidden?: boolean }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<null | 'expense' | 'income'>(null);
  const [amount, setAmount] = useState(0);
  const [desc, setDesc] = useState('');
  const [saved, setSaved] = useState(false);
  const [voice, setVoice] = useState(false);
  const navigate = useNavigate();
  // Otras pantallas pueden abrir el registro directo en gasto o ingreso (ej: Salud financiera → "Registrar un ingreso").
  useEffect(() => {
    const on = (e: Event) => { const m = (e as CustomEvent).detail; if (m === 'voice') { setVoice(true); return; } setOpen(true); setSaved(false); if (m === 'income' || m === 'expense') setMode(m); };
    window.addEventListener('mf:quick-add', on);
    return () => window.removeEventListener('mf:quick-add', on);
  }, []);

  const reset = () => { setMode(null); setAmount(0); setDesc(''); setSaved(false); };
  const close = () => { setOpen(false); setTimeout(reset, 250); };
  const category = mode ? guessCategory(desc, mode) ?? (mode === 'income' ? 'Otros ingresos' : 'Otros') : 'Otros';

  const save = async () => {
    if (!mode || !amount || !desc.trim()) return notify({ title: 'Escribe el valor y qué fue', type: 'info' });
    const tx = { id: crypto.randomUUID(), date: todayISO(), type: mode, amount, category, description: desc.trim(), createdAt: Date.now() };
    await db.transactions.add(tx);
    haptic('success');
    if (mode === 'expense') {
      const bill = await findMatchingBill(tx.description, category);
      if (bill && await markPaidFromTransaction(bill, amount, new Date())) notify({ title: `${bill.name} quedó pagado`, message: 'Lo marcamos en Pagos.', type: 'info' });
    }
    window.dispatchEvent(new Event('mf:data-changed'));
    setSaved(true);
    setTimeout(close, 1100);
  };

  const actions = [
    { id: 'expense', label: 'Gasto', desc: 'Algo que pagaste', icon: ArrowDownCircle, grad: 'from-rose-500 to-pink-600', onClick: () => setMode('expense') },
    { id: 'income', label: 'Ingreso', desc: 'Sueldo, recargos, ventas', icon: ArrowUpCircle, grad: 'from-emerald-500 to-teal-500', onClick: () => setMode('income') },
    { id: 'market', label: 'Mercado', desc: 'Agregar a la lista', icon: ShoppingCart, grad: 'from-emerald-500 to-lime-400', onClick: () => { close(); navigate('/mercado'); } },
    { id: 'bill', label: 'Pago fijo', desc: 'Arriendo, tarjeta, crédito', icon: CalendarPlus, grad: 'from-amber-500 to-orange-500', onClick: () => { close(); navigate('/pagos'); } },
  ];

  /** 🎡 Rueda: en el sentido del reloj desde arriba. */
  const wheel = [
    { id: 'voice', label: 'Dictar', icon: Mic, onClick: () => setVoice(true) },
    { id: 'expense', label: 'Gasto', icon: ArrowDownCircle, onClick: () => setMode('expense') },
    { id: 'income', label: 'Ingreso', icon: ArrowUpCircle, onClick: () => setMode('income') },
    { id: 'market', label: 'Mercado', icon: ShoppingCart, onClick: () => { close(); navigate('/mercado'); } },
    { id: 'bill', label: 'Pago fijo', icon: CalendarPlus, onClick: () => { close(); navigate('/pagos'); } },
    { id: 'bank', label: 'Del banco', icon: Landmark, onClick: () => { close(); setTimeout(() => openPasteMovement(), 200); } },
  ];
  const R = 122;
  const showWheel = open && !mode && !saved;

  return (
    <>
      <AnimatePresence>
        {!hidden && (
          <motion.button data-tour="fab" onClick={() => setOpen(true)} aria-label="Registro rápido"
            initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} whileTap={{ scale: 0.88 }}
            className="fixed bottom-6 right-5 z-50 w-16 h-16 rounded-[22px] bg-gradient-to-br from-violet-600 via-indigo-500 to-cyan-500 shadow-2xl shadow-violet-600/50 flex items-center justify-center">
            <motion.span animate={{ rotate: open ? 45 : 0 }}><Plus size={30} className="text-brand-ink" strokeWidth={2.6} /></motion.span>
            <motion.span className="absolute inset-0 rounded-[22px] border-2 border-violet-300/60" animate={{ scale: [1, 1.25], opacity: [0.7, 0] }} transition={{ duration: 2.2, repeat: Infinity, repeatDelay: 1.5 }} />
          </motion.button>
        )}
      </AnimatePresence>

      {createPortal(
        <AnimatePresence>
          {showWheel && (
            <motion.div key="wheel" className="theme-dark fixed inset-0 z-[115] bg-[#040713]/80 backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close}
              role="dialog" aria-modal="true" aria-label="Registro rápido">
              <motion.div className="absolute left-1/2 top-[46%] w-0 h-0" initial={{ x: 120, y: 260, scale: 0.2 }} animate={{ x: 0, y: 0, scale: 1 }} exit={{ x: 120, y: 260, scale: 0.2, opacity: 0 }}
                transition={{ type: 'spring', damping: 22, stiffness: 240 }}>
                <div aria-hidden="true" className="absolute -left-[172px] -top-[172px] w-[344px] h-[344px] rounded-full bg-[radial-gradient(circle,rgba(79,70,229,.32),rgba(11,16,38,0)_70%)] border border-[#8B5CF6]/40" />
                {wheel.map((w, i) => {
                  const a = (Math.PI / 180) * (90 - 60 * i);
                  const x = Math.round(R * Math.cos(a)), y = Math.round(-R * Math.sin(a));
                  return (
                    <motion.button key={w.id} onClick={e => { e.stopPropagation(); haptic('light'); w.onClick(); }}
                      initial={{ x: 0, y: 0, scale: 0, opacity: 0 }} animate={{ x, y, scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 16, stiffness: 260, delay: 0.05 + i * 0.04 }}
                      whileTap={{ scale: 0.88 }} className="absolute -left-[40px] -top-[30px] w-[80px] flex flex-col items-center">
                      <span className={`w-[58px] h-[58px] rounded-full flex items-center justify-center ring-2 ring-white/25 shadow-xl shadow-black/60 ${i % 2 ? 'bg-[linear-gradient(135deg,#7C3AED,#4F46E5)]' : 'bg-[linear-gradient(135deg,#4F46E5,#0EA5E9)]'}`}>
                        <w.icon size={25} className="text-white" strokeWidth={2.2} />
                      </span>
                      <span className="mt-1 text-[12px] font-extrabold text-white [text-shadow:0_2px_6px_#000]">{w.label}</span>
                    </motion.button>
                  );
                })}
                <motion.button onClick={e => { e.stopPropagation(); haptic('light'); setVoice(true); }} aria-label="Toca a Kai para dictar"
                  initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', damping: 12, delay: 0.12 }} whileTap={{ scale: 0.92 }}
                  className="absolute -left-[54px] -top-[54px] w-[108px] h-[108px] rounded-full bg-[#0B1026] ring-[3px] ring-brand-lime shadow-[0_0_40px_rgba(198,244,50,.35)] flex items-center justify-center">
                  <Kai mood="feliz" size={84} />
                </motion.button>
                <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }} className="absolute -left-[90px] top-[62px] w-[180px] text-center text-[11px] font-extrabold text-brand-lime pointer-events-none">Toca a Kai para dictar</motion.p>
              </motion.div>
              <motion.button onClick={close} aria-label="Cerrar" initial={{ rotate: -45, scale: 0.6 }} animate={{ rotate: 0, scale: 1 }}
                className="absolute bottom-6 right-5 w-16 h-16 rounded-[22px] bg-brand-lime shadow-2xl shadow-black/60 flex items-center justify-center">
                <X size={30} className="text-brand-ink" strokeWidth={2.6} />
              </motion.button>
            </motion.div>
          )}
          {open && !showWheel && (
            <motion.div key="sheet" className="fixed inset-0 z-[115] bg-black/70 backdrop-blur-sm flex items-end justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close}>
              <motion.div onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Registro rápido"
                className="w-full max-w-md bg-surface2 border border-white/10 rounded-t-[32px] p-5 pb-10"
                initial={{ y: 300 }} animate={{ y: 0 }} exit={{ y: 300 }} transition={{ type: 'spring', damping: 26, stiffness: 260 }}>
                <div className="w-10 h-1.5 rounded-full bg-white/20 mx-auto mb-4" />
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-white text-lg font-bold">{mode === 'expense' ? 'Nuevo gasto' : mode === 'income' ? 'Nuevo ingreso' : '¿Qué quieres registrar?'}</h2>
                  <button onClick={close} aria-label="Cerrar" className="p-2 text-slate-400"><X size={20} /></button>
                </div>

                <AnimatePresence mode="wait">
                  {saved ? (
                    <motion.div key="ok" initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="py-8 text-center">
                      <motion.div initial={{ scale: 0 }} animate={{ scale: [0, 1.3, 1] }} className={`w-16 h-16 mx-auto rounded-full flex items-center justify-center ${mode === 'income' ? 'bg-emerald-500' : 'bg-rose-500'}`}><Check size={34} className="text-white" strokeWidth={3} /></motion.div>
                      <p className="text-white font-bold mt-3">{mode === 'income' ? 'Ingreso' : 'Gasto'} registrado</p>
                      <p className="text-slate-400 text-sm">{desc} · {formatCOP(amount)}</p>
                    </motion.div>
                  ) : !mode ? (
                    <motion.div key="grid" className="grid grid-cols-2 gap-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                      {actions.map((a, i) => (
                        <motion.button key={a.id} onClick={a.onClick} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} whileTap={{ scale: 0.95 }}
                          className="text-left p-4 rounded-3xl bg-white/[0.04] border border-white/10">
                          <span className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${a.grad} flex items-center justify-center shadow-lg`}><a.icon size={22} className="text-white" /></span>
                          <span className="block text-white font-bold mt-3">{a.label}</span>
                          <span className="block text-[11px] text-slate-400">{a.desc}</span>
                        </motion.button>
                      ))}
                      <motion.button onClick={() => setVoice(true)} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} whileTap={{ scale: 0.97 }}
                        className="col-span-2 flex items-center gap-3 text-left p-4 rounded-3xl bg-gradient-to-r from-violet-500/20 to-transparent ring-1 ring-violet-400/30">
                        <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-500 flex items-center justify-center shrink-0"><Mic size={22} className="text-white" /></span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-white font-bold">Dictar por voz</span>
                          <span className="block text-[11px] text-slate-400">"Gasté 25 mil en almuerzo"</span>
                        </span>
                        <ChevronRight size={18} className="text-slate-400" />
                      </motion.button>
                      <motion.button onClick={() => { close(); setTimeout(() => openPasteMovement(), 200); }} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.24 }} whileTap={{ scale: 0.97 }}
                        className="col-span-2 flex items-center gap-3 text-left p-4 rounded-3xl bg-gradient-to-r from-brand-lime/15 to-transparent ring-1 ring-brand-lime/30">
                        <span className="w-11 h-11 rounded-2xl bg-brand-lime flex items-center justify-center shrink-0"><MessageSquareText size={22} className="text-brand-ink" /></span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-white font-bold">Desde notificación del banco</span>
                          <span className="block text-[11px] text-slate-400">Pega el mensaje de TD, TC, Nequi o Bre-B, o sube el comprobante</span>
                        </span>
                        <ChevronRight size={18} className="text-slate-400" />
                      </motion.button>
                    </motion.div>
                  ) : (
                    <motion.div key="form" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
                      <MoneyInput value={amount} onChange={setAmount} prefix placeholder="$ 0" ariaLabel="Valor"
                        className="w-full bg-transparent text-center text-4xl font-extrabold text-white outline-none py-3 placeholder:text-slate-600" />
                      <div className="relative mt-2">
                        <input value={desc} maxLength={80} onChange={e => setDesc(e.target.value)} placeholder={mode === 'expense' ? '¿En qué? Ej: Uber, almuerzo, luz' : '¿De dónde? Ej: sueldo, recargos'} autoFocus
                          onKeyDown={e => e.key === 'Enter' && save()}
                          className="w-full h-14 pl-4 pr-14 rounded-2xl bg-white/5 border border-white/10 text-white outline-none focus:border-violet-400" />
                        <button onClick={() => setVoice(true)} aria-label="Dictar por voz" className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-xl bg-violet-500/20 text-violet-200 flex items-center justify-center"><Mic size={18} /></button>
                      </div>
                      {mode === 'expense' && desc && (
                        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-[11px] text-slate-400 mt-2">
                          Categoría: <span className="text-white font-semibold">{category}</span> · <span className={SEGMENT_INFO[segmentOf('expense', category) as 'obligatorio'].color}>{SEGMENT_INFO[segmentOf('expense', category) as 'obligatorio'].short}</span>
                        </motion.p>
                      )}
                      <div className="flex gap-2 mt-5">
                        <button onClick={reset} className="px-5 py-3.5 rounded-2xl border border-white/15 text-white">Atrás</button>
                        <button onClick={save} className={`flex-1 py-3.5 rounded-2xl font-bold bg-gradient-to-r ${mode === 'income' ? 'from-emerald-400 to-emerald-500 text-brand-ink' : 'from-rose-500 to-pink-600 text-white'}`}>Guardar</button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
      <VoiceSheet kind="movement" open={voice} onClose={() => setVoice(false)}
        onMovement={m => { setOpen(true); setSaved(false); setMode(m.type); setAmount(m.amount); setDesc(m.description); }} />
    </>
  );
}

/**
 * ════════════════════════════════════════════════════════════════════
 * ➕ REGISTRO RÁPIDO (diseño V3 "Claro y fluido")
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: hoja que sube desde abajo para anotar un gasto o un ingreso
 *   con un teclado grande de números, como en la pantalla 3 del diseño:
 *   • Gasto / Ingreso arriba (píldora negra).
 *   • El valor en grande, que se escribe con el teclado de la app.
 *   • Categorías en pastillas: Kai propone una por lo que escribes y la
 *     puedes cambiar con un toque.
 *   • "¿Qué fue?" con micrófono para dictar 🎤 ("gasté 25 mil en almuerzo").
 *   • Atajos: Del banco (pegar la notificación), Mercado y Pago fijo.
 * Cómo se abre: el "+" lima de la barra de abajo, el botón "+" flotante en
 *   las pantallas sin barra, y los botones Gasto / Ingreso / Dictar de Inicio
 *   (evento 'mf:quick-add' con 'expense', 'income' o 'voice').
 * Dónde NO sale el botón flotante: Mercado, Préstamos, Escáner, Privacidad,
 *   Reportes, Kai y las pantallas con barra de abajo.
 * Si lo cambias: Cambia el registro rápido de movimientos.
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, X, ShoppingCart, CalendarPlus, Check, Mic, Delete, Landmark } from 'lucide-react';
import { openPasteMovement } from './quick/PasteMovementSheet';
import VoiceSheet from './voice/VoiceSheet';
import { db } from '../utils/database';
import { guessCategory, segmentOf, SEGMENT_INFO, EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../utils/categories';
import { formatCOP, todayISO } from '../utils/format';
import { notify } from '../services/notificationService';
import { findMatchingBill, markPaidFromTransaction } from '../services/billsService';
import { haptic } from '../utils/haptics';
import { pressKey } from './quick/keypad';

type Mode = 'expense' | 'income';
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'del'] as const;
const QUICK: Record<Mode, string[]> = {
  expense: ['Mercado', 'Transporte', 'Servicios', 'Alimentación', 'Entretenimiento', 'Salud', 'Hogar', 'Arriendo', 'Deudas', 'Educación', 'Otros'],
  income: [...INCOME_CATEGORIES],
};

export default function QuickAdd({ hidden }: { hidden?: boolean }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>('expense');
  const [amount, setAmount] = useState(0);
  const [desc, setDesc] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [voice, setVoice] = useState(false);
  const navigate = useNavigate();

  // Otras pantallas abren el registro directo en gasto, ingreso o dictado (ej: Inicio → "Ingreso").
  useEffect(() => {
    const on = (e: Event) => {
      const m = (e as CustomEvent).detail;
      if (m === 'voice') { setVoice(true); return; }
      setOpen(true); setSaved(false);
      if (m === 'income' || m === 'expense') setMode(m);
    };
    window.addEventListener('mf:quick-add', on);
    return () => window.removeEventListener('mf:quick-add', on);
  }, []);

  const reset = () => { setMode('expense'); setAmount(0); setDesc(''); setCat(null); setSaved(false); };
  const close = () => { setOpen(false); setTimeout(reset, 250); };
  const guessed = guessCategory(desc, mode);
  const fallback = mode === 'income' ? 'Otros ingresos' : 'Otros';
  const allowed: readonly string[] = mode === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  const picked = cat ?? guessed ?? fallback;
  const category = allowed.includes(picked) ? picked : fallback;
  const list = QUICK[mode];
  const chips = list.includes(category) ? [category, ...list.filter(c => c !== category)] : [category, ...list];

  const save = async () => {
    if (!amount || !desc.trim()) return notify({ title: !amount ? 'Escribe el valor con el teclado' : 'Escribe qué fue', type: 'info' });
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
  const key = (k: string) => { haptic('light'); setAmount(a => pressKey(a, k)); };
  const go = (fn: () => void) => { haptic('light'); close(); setTimeout(fn, 220); };

  const pill = 'h-[38px] px-3.5 shrink-0 rounded-full text-[13px] font-semibold transition-colors';

  return (
    <>
      <AnimatePresence>
        {!hidden && (
          <motion.button data-tour="fab" onClick={() => { haptic('light'); setOpen(true); }} aria-label="Registro rápido"
            initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} whileTap={{ scale: 0.88 }}
            className="fixed bottom-6 right-5 z-50 w-[58px] h-[58px] rounded-full bg-[#C6F432] shadow-[0_10px_22px_rgba(198,244,50,0.45)] flex items-center justify-center">
            <Plus size={28} className="text-[#111216]" strokeWidth={2.6} />
          </motion.button>
        )}
      </AnimatePresence>

      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div key="sheet" className="fixed inset-0 z-[115] bg-[#111216]/50 backdrop-blur-[2px] flex items-end justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close}>
              <motion.div onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Registrar"
                className="w-full max-w-md max-h-[96dvh] overflow-y-auto bg-appbg rounded-t-[32px] px-5 pt-3 pb-[max(20px,env(safe-area-inset-bottom))]"
                initial={{ y: 400 }} animate={{ y: 0 }} exit={{ y: 400 }} transition={{ type: 'spring', damping: 28, stiffness: 280 }}>
                <div className="w-10 h-1.5 rounded-full bg-slate-600/40 mx-auto mb-3" />
                <div className="flex items-center justify-between">
                  <span className="w-11" />
                  <h2 className="v3-head text-white text-[19px] font-semibold">Registrar</h2>
                  <button onClick={close} aria-label="Cerrar" className="w-11 h-11 rounded-full bg-surface flex items-center justify-center text-white"><X size={20} /></button>
                </div>

                <AnimatePresence mode="wait">
                  {saved ? (
                    <motion.div key="ok" initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="py-12 text-center">
                      <motion.div initial={{ scale: 0 }} animate={{ scale: [0, 1.3, 1] }} className="w-16 h-16 mx-auto rounded-full flex items-center justify-center bg-[#C6F432]"><Check size={34} className="text-[#111216]" strokeWidth={3} /></motion.div>
                      <p className="text-white font-semibold text-[17px] mt-3">{mode === 'income' ? 'Ingreso' : 'Gasto'} registrado</p>
                      <p className="text-slate-400 text-sm">{desc} · {formatCOP(amount)}</p>
                    </motion.div>
                  ) : (
                    <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                      {/* Gasto / Ingreso */}
                      <div role="tablist" aria-label="Tipo de movimiento" className="mx-auto mt-3 w-[230px] h-12 p-1 rounded-full bg-surface flex">
                        {(['expense', 'income'] as const).map(m => (
                          <button key={m} role="tab" aria-selected={mode === m} onClick={() => { haptic('light'); setMode(m); setCat(null); }}
                            className={`flex-1 rounded-full text-[14px] font-semibold transition-colors ${mode === m ? 'bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216]' : 'text-slate-400'}`}>
                            {m === 'expense' ? 'Gasto' : 'Ingreso'}
                          </button>
                        ))}
                      </div>

                      {/* Valor */}
                      <p className="mt-4 text-center text-[13px] text-slate-400">Valor</p>
                      <p className="v3-head text-center text-[42px] leading-tight font-semibold tracking-tight text-white" aria-live="polite">{formatCOP(amount)}</p>

                      {/* Categorías */}
                      <div className="mt-3 -mx-5 px-5 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" aria-label="Categoría">
                        {chips.slice(0, 8).map(c => {
                          const on = c === category;
                          return (
                            <button key={c} onClick={() => { haptic('light'); setCat(c); }} aria-pressed={on}
                              className={`${pill} ${on ? 'bg-[#2F6BFF] text-[#FFFFFF]' : 'bg-surface text-white ring-1 ring-black/[0.06] [html:not(.light)_&]:ring-white/10'}`}>{c}</button>
                          );
                        })}
                      </div>

                      {/* ¿Qué fue? + dictar */}
                      <div className="mt-3 h-[52px] rounded-full bg-surface pl-[18px] pr-1.5 flex items-center gap-2">
                        <label className="flex-1 min-w-0">
                          <span className="sr-only">¿Qué fue?</span>
                          <input value={desc} maxLength={80} onChange={e => setDesc(e.target.value)} enterKeyHint="done"
                            placeholder={mode === 'expense' ? '¿En qué? Ej: pan, Uber, luz' : '¿De dónde? Ej: sueldo, recargos'}
                            className="w-full bg-transparent text-[15px] text-white placeholder:text-slate-500 outline-none" />
                        </label>
                        {desc && guessed && !cat && <span className="text-[11px] text-slate-400 shrink-0 hidden min-[380px]:inline">Kai: {guessed}</span>}
                        <button onClick={() => setVoice(true)} aria-label="Dictar por voz" className="w-[38px] h-[38px] shrink-0 rounded-full bg-[#111216] text-[#C6F432] flex items-center justify-center"><Mic size={18} /></button>
                      </div>
                      {mode === 'expense' && (
                        <p className="mt-1.5 px-2 text-[11px] text-slate-400">
                          {category} · <span className={SEGMENT_INFO[segmentOf('expense', category) as 'obligatorio'].color}>{SEGMENT_INFO[segmentOf('expense', category) as 'obligatorio'].short}</span>
                        </p>
                      )}

                      {/* Teclado */}
                      <div className="mt-3 grid grid-cols-3 gap-2.5">
                        {KEYS.map(k => (
                          <button key={k} onClick={() => key(k)} aria-label={k === 'del' ? 'Borrar' : k}
                            className="h-[54px] rounded-[18px] bg-surface text-white v3-head text-[23px] font-medium flex items-center justify-center active:scale-95 transition-transform">
                            {k === 'del' ? <Delete size={22} /> : k}
                          </button>
                        ))}
                      </div>

                      <button onClick={save} className="mt-3.5 w-full h-14 rounded-full bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216] text-[16px] font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform">
                        <span className="w-[26px] h-[26px] rounded-full bg-[#C6F432] text-[#111216] [html:not(.light)_&]:bg-[#111216] [html:not(.light)_&]:text-[#C6F432] flex items-center justify-center"><Check size={15} strokeWidth={3} /></span>
                        {mode === 'expense' ? 'Guardar gasto' : 'Guardar ingreso'}
                      </button>

                      {/* Atajos */}
                      <div className="mt-3 flex gap-2 justify-center">
                        <button onClick={() => go(() => openPasteMovement())} className={`${pill} bg-surface text-white flex items-center gap-1.5`}><Landmark size={15} />Del banco</button>
                        <button onClick={() => go(() => navigate('/mercado'))} className={`${pill} bg-surface text-white flex items-center gap-1.5`}><ShoppingCart size={15} />Mercado</button>
                        <button onClick={() => go(() => navigate('/pagos'))} className={`${pill} bg-surface text-white flex items-center gap-1.5`}><CalendarPlus size={15} />Pago fijo</button>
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
        onMovement={m => { setOpen(true); setSaved(false); setMode(m.type); setAmount(m.amount); setDesc(m.description); setCat(null); }} />
    </>
  );
}

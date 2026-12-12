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
import { colorOf } from '../services/cardCycle';
import type { Bill } from '../utils/database';
import { haptic } from '../utils/haptics';
import { pressKey } from './quick/keypad';

type Mode = 'expense' | 'income';
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'del'] as const;
const EMOJI: Record<string, string> = { Mercado: '🛒', Transporte: '🚌', Servicios: '💡', Alimentación: '🍽️', Entretenimiento: '🎉', Salud: '💊', Hogar: '🏠', Arriendo: '🔑', Deudas: '💳', Educación: '📚', Otros: '✍️', Sueldo: '💼', Recargos: '🌙', Ventas: '🛍️', 'Otros ingresos': '💵' };
const SHORT: Record<string, string> = { Alimentación: 'Comida', Entretenimiento: 'Salidas', 'Otros ingresos': 'Otros' };
const addDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };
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
  const [date, setDate] = useState(todayISO());
  const [dateMode, setDateMode] = useState<'hoy' | 'ayer' | 'otro'>('hoy');
  const [allCats, setAllCats] = useState(false);
  const [cards, setCards] = useState<Bill[]>([]);
  const [cardId, setCardId] = useState<string | null>(null);
  const [installments, setInstallments] = useState(1);
  useEffect(() => { if (open) db.bills.toArray().then(b => setCards(b.filter(x => x.kind === 'tarjeta' && x.active !== false))).catch(() => setCards([])); }, [open]);
  const navigate = useNavigate();

  // Otras pantallas abren el registro directo en gasto, ingreso o dictado (ej: Inicio → "Ingreso").
  useEffect(() => {
    const on = (e: Event) => {
      const raw = (e as CustomEvent).detail;
      const m = raw && typeof raw === 'object' ? raw.mode : raw;
      if (raw && typeof raw === 'object' && raw.cardId) setCardId(raw.cardId);
      if (m === 'voice') { setVoice(true); return; }
      setOpen(true); setSaved(false);
      if (m === 'income' || m === 'expense') setMode(m);
    };
    window.addEventListener('mf:quick-add', on);
    return () => window.removeEventListener('mf:quick-add', on);
  }, []);

  const reset = () => { setMode('expense'); setAmount(0); setDesc(''); setCat(null); setSaved(false); setDate(todayISO()); setDateMode('hoy'); setAllCats(false); setCardId(null); setInstallments(1); };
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
    const tx = { id: crypto.randomUUID(), date: date || todayISO(), type: mode, amount, category, description: desc.trim(), createdAt: Date.now(), ...(mode === 'expense' && cardId ? { cardId, installments } : {}) };
    await db.transactions.add(tx);
    haptic('success');
    let paidBill = false;
    if (mode === 'expense') {
      const bill = await findMatchingBill(tx.description, category);
      if (bill && await markPaidFromTransaction(bill, amount, new Date(`${date || todayISO()}T12:00:00`))) { paidBill = true; notify({ title: `${bill.name} quedó pagado`, message: 'Lo marcamos en Pagos.', type: 'info' }); }
    }
    // Aviso con "Deshacer" (solo si no marcó un pago, para no dejar Pagos a medias)
    if (!paidBill) notify({
      title: mode === 'expense' ? 'Gasto registrado' : 'Ingreso registrado', message: `${tx.description}: ${formatCOP(amount)}`, type: 'success', log: false,
      action: { label: 'Deshacer', onClick: () => { db.transactions.delete(tx.id).then(() => { window.dispatchEvent(new Event('mf:data-changed')); notify({ title: 'Listo, lo quité', type: 'info', log: false }); }).catch(() => {}); } },
    });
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
                            className={`flex-1 rounded-full text-[14px] font-semibold transition-colors ${mode === m ? (m === 'expense' ? 'bg-[#FF5A5F] text-[#FFFFFF]' : 'bg-[#22C55E] text-[#052e16]') : 'text-slate-400'}`}>
                            {m === 'expense' ? '− Gasto' : '+ Ingreso'}
                          </button>
                        ))}
                      </div>

                      {/* Valor */}
                      <p className="v3-head mt-4 text-center text-[42px] leading-tight font-semibold tracking-tight text-white" aria-live="polite">{formatCOP(amount)}</p>
                      <div className="mt-1.5 flex gap-1.5 justify-center" aria-label="Fecha">
                        {([['hoy', 'Hoy'], ['ayer', 'Ayer'], ['otro', '🗓️ Otro día']] as const).map(([id, l]) => (
                          <button key={id} type="button" aria-pressed={dateMode === id} onClick={() => { haptic('light'); setDateMode(id); if (id === 'hoy') setDate(todayISO()); if (id === 'ayer') setDate(addDays(-1)); }}
                            className={`h-7 px-3 rounded-full text-[11.5px] font-semibold ${dateMode === id ? 'bg-[#C6F432]/20 text-[#5A7A00] [html:not(.light)_&]:text-[#C6F432]' : 'bg-surface text-slate-400'}`}>{l}</button>
                        ))}
                      </div>
                      {dateMode === 'otro' && <input type="date" value={date} max={todayISO()} onChange={e => setDate(e.target.value || todayISO())} aria-label="Fecha del movimiento" className="mt-2 mx-auto block h-10 px-3 rounded-full bg-surface text-white text-[13px] outline-none" />}

                      {/* Categorías en cuadrícula */}
                      <div className="mt-3 grid grid-cols-4 gap-1.5" aria-label="Categoría">
                        {(allCats ? [...allowed] : [...chips.slice(0, 7)]).map(c => {
                          const on = c === category;
                          return (
                            <button key={c} type="button" onClick={() => { haptic('light'); setCat(c); }} aria-pressed={on}
                              className={`h-[54px] rounded-[16px] flex flex-col items-center justify-center gap-0.5 transition-colors ${on ? 'bg-[#C6F432] text-[#111216]' : 'bg-surface text-white'}`}>
                              <span className="text-[18px] leading-none" aria-hidden="true">{EMOJI[c] ?? '•'}</span>
                              <span className="text-[10.5px] font-semibold truncate max-w-full px-1">{SHORT[c] ?? c}</span>
                            </button>
                          );
                        })}
                        {!allCats && allowed.length > 7 && (
                          <button type="button" onClick={() => setAllCats(true)} className="h-[54px] rounded-[16px] bg-surface text-white flex flex-col items-center justify-center gap-0.5">
                            <span className="text-[13px] font-extrabold leading-none">•••</span><span className="text-[10.5px] font-semibold">Más</span>
                          </button>
                        )}
                      </div>

                      {/* ¿Qué fue? + dictar */}
                      <div className="mt-3 h-[52px] rounded-full bg-surface pl-[18px] pr-1.5 flex items-center gap-2">
                        <label className="flex-1 min-w-0">
                          <span className="sr-only">¿Qué fue?</span>
                          <input value={desc} maxLength={80} onChange={e => setDesc(e.target.value)} enterKeyHint="done"
                            placeholder={mode === 'expense' ? '¿En qué? Ej: pan, Uber, luz' : '¿De dónde? Ej: sueldo, recargos'}
                            className="w-full bg-transparent text-[15px] text-white placeholder:text-slate-500 outline-none" />
                        </label>
                                                <button onClick={() => setVoice(true)} aria-label="Dictar por voz" className="w-[38px] h-[38px] shrink-0 rounded-full bg-[#111216] text-[#C6F432] flex items-center justify-center"><Mic size={18} /></button>
                      </div>
                      {mode === 'expense' && (
                        <p className="mt-1.5 px-2 text-[11.5px] text-slate-400">
                          {cat ? 'Elegiste' : 'Kai:'} <b className="text-white">{category}</b> · va a <b className={SEGMENT_INFO[segmentOf('expense', category) as 'obligatorio'].color}>{SEGMENT_INFO[segmentOf('expense', category) as 'obligatorio'].short}</b> ({segmentOf('expense', category) === 'gusto' ? 'lo primero que se recorta' : segmentOf('expense', category) === 'obligatorio' ? 'llega cada mes' : segmentOf('expense', category) === 'ahorro' ? 'para tus metas' : 'hace falta, pero se ajusta'})
                        </p>
                      )}

                      {mode === 'expense' && cards.length > 0 && (
                        <div className="mt-2.5">
                          <div className="-mx-5 px-5 flex gap-1.5 overflow-x-auto no-scrollbar" aria-label="Pagado con">
                            <button type="button" onClick={() => setCardId(null)} aria-pressed={!cardId} className={`h-8 px-3 shrink-0 rounded-full text-[12px] font-semibold ${!cardId ? 'bg-[#C6F432] text-[#111216]' : 'bg-surface text-slate-300'}`}>💵 Efectivo o débito</button>
                            {cards.map(c => {
                              const [a, b] = colorOf(c);
                              const on = cardId === c.id;
                              return (
                                <button key={c.id} type="button" onClick={() => setCardId(c.id)} aria-pressed={on} className={`h-8 pl-1.5 pr-3 shrink-0 rounded-full text-[12px] font-semibold flex items-center gap-1.5 ${on ? 'bg-white text-[#111216] ring-2 ring-[#C6F432]' : 'bg-surface text-slate-300'}`}>
                                  <span className="w-6 h-[17px] rounded-[4px]" style={{ background: `linear-gradient(135deg,${a},${b})` }} />{c.name}{c.last4 ? ` ·${c.last4}` : ''}
                                </button>
                              );
                            })}
                          </div>
                          {cardId && (
                            <div className="mt-1.5 flex items-center gap-1.5 text-[11.5px] text-slate-400">Cuotas:
                              {[1, 3, 6, 12, 24].map(n => <button key={n} type="button" onClick={() => setInstallments(n)} aria-pressed={installments === n} className={`h-7 min-w-[34px] px-2 rounded-full font-semibold ${installments === n ? 'bg-[#2F6BFF] text-[#FFFFFF]' : 'bg-surface text-slate-300'}`}>{n === 1 ? 'Una' : n}</button>)}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Teclado */}
                      <div className="mt-3 grid grid-cols-3 gap-2.5">
                        {KEYS.map(k => (
                          <button key={k} onClick={() => key(k)} aria-label={k === 'del' ? 'Borrar' : k}
                            className="h-[50px] rounded-[16px] bg-surface text-white v3-head text-[22px] font-medium flex items-center justify-center active:scale-95 transition-transform">
                            {k === 'del' ? <Delete size={22} /> : k}
                          </button>
                        ))}
                      </div>

                      <button onClick={save} className="mt-3 w-full h-14 rounded-full bg-[#C6F432] text-[#111216] text-[16px] font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform shadow-[0_12px_26px_rgba(198,244,50,0.3)]">
                        <Check size={18} strokeWidth={3} />
                        {mode === 'expense' ? 'Guardar gasto' : 'Guardar ingreso'}{amount ? ` de ${formatCOP(amount)}` : ''}{dateMode !== 'hoy' ? ` · ${dateMode === 'ayer' ? 'ayer' : new Date(`${date}T12:00:00`).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}` : ''}
                      </button>

                      {/* Atajos */}
                      <div className="mt-3 flex gap-2 justify-center">
                        <button onClick={() => go(() => openPasteMovement())} className={`${pill} bg-surface text-white flex items-center gap-1.5`}><Landmark size={15} />Pegar del banco</button>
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

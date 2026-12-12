/**
 * ════════════════════════════════════════════════════════════════════
 * 🧾 FORMULARIO DE PAGO FIJO / TARJETA / CRÉDITO (Fase 2 · en 2 pasos)
 * ────────────────────────────────────────────────────────────────────
 * Paso 1 · ¿Qué vas a pagar?: tipo (Pago fijo, Tarjeta, Crédito), atajos con
 *   un toque (Arriendo, Luz, Agua…), nombre, categoría y el valor con el
 *   teclado grande (el mismo del botón +).
 * Paso 2 · ¿Qué día y de quién?: día en una cuadrícula 1–31, de quién es,
 *   y para tarjeta/crédito el corte, últimos 4, cupo, cuotas y color.
 *   Al final "Así queda": cómo se verá el pago y cuándo te aviso.
 * Guarda lo mismo de siempre (utils/database.ts → Bill); nada más cambia.
 * ════════════════════════════════════════════════════════════════════
 */
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ChevronLeft, ChevronRight, Delete } from 'lucide-react';
import { ownerLabel } from '../../utils/prefs';
import MoneyInput from '../ui/MoneyInput';
import { EXPENSE_CATEGORIES, OBLIGATORY, guessCategory } from '../../utils/categories';
import type { Bill, Owner } from '../../utils/database';
import { CARD_COLORS, CARD_PATTERNS } from '../../services/cardCycle';
import { CATEGORY_LOOK } from '../finance/CategoryDonut';
import { pressKey } from '../quick/keypad';
import { DebtCard } from './DebtWallet';
import { formatCOP } from '../../utils/format';
import { haptic } from '../../utils/haptics';

interface Props {
  initial?: Bill | null;
  /** Tipo con el que abre un pago nuevo (ej: desde Mis tarjetas). */
  kind?: Bill['kind'];
  onSave: (data: Omit<Bill, 'id' | 'createdAt' | 'active'>) => void;
  onClose: () => void;
}

const TYPES = [
  { k: 'fijo', emoji: '🏠', label: 'Pago fijo', sub: 'Arriendo, servicios', col: '#C6F432', fg: '#111216' },
  { k: 'tarjeta', emoji: '💳', label: 'Tarjeta', sub: 'Con corte y extracto', col: '#8B6CFF', fg: '#FFFFFF' },
  { k: 'deuda', emoji: '🏦', label: 'Crédito', sub: 'En cuotas', col: '#2F6BFF', fg: '#FFFFFF' },
] as const;
const SHORTCUTS: [string, string, string][] = [['🏠', 'Arriendo', 'Arriendo'], ['💡', 'Luz', 'Servicios'], ['💧', 'Agua', 'Servicios'], ['📶', 'Internet', 'Servicios'], ['🔥', 'Gas', 'Servicios'], ['📱', 'Celular', 'Servicios'], ['🎬', 'Netflix', 'Entretenimiento'], ['🏋️', 'Gimnasio', 'Salud']];
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'del'] as const;

export default function BillForm({ initial, kind: kindProp, onSave, onClose }: Props) {
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState(initial?.name ?? '');
  const [kind, setKind] = useState<Bill['kind']>(initial?.kind ?? kindProp ?? 'fijo');
  const [category, setCategory] = useState(initial?.category ?? 'Servicios');
  const [categoryTouched, setCategoryTouched] = useState(!!initial);
  const [amount, setAmount] = useState(initial?.amount ?? 0);
  const [dueDay, setDueDay] = useState<number | null>(initial?.dueDay ?? null);
  const [owner, setOwner] = useState<Owner>(initial?.owner ?? 'compartido');
  const [total, setTotal] = useState(String(initial?.totalInstallments ?? ''));
  const [paid, setPaid] = useState(String(initial?.paidInstallments ?? '0'));
  const [cutDay, setCutDay] = useState<number | null>(initial?.cutDay ?? null);
  const [last4, setLast4] = useState(initial?.last4 ?? '');
  const [limit, setLimit] = useState(initial?.creditLimit ?? 0);
  const [color, setColor] = useState(initial?.color ?? 'morado');
  const [pattern, setPattern] = useState<NonNullable<Bill['pattern']>>(initial?.pattern ?? 'ondas');
  const [error, setError] = useState('');
  const isDebt = kind !== 'fijo';
  const me = ownerLabel('yo'), partner = ownerLabel('pareja');

  const onName = (v: string) => {
    setName(v);
    if (!categoryTouched) { const g = guessCategory(v); if (g) { setCategory(g); if (/tarjeta/i.test(v)) setKind('tarjeta'); } }
  };
  const key = (k: string) => { haptic('light'); setAmount(a => pressKey(a, k)); };

  const next = () => {
    if (!name.trim()) return setError('Escribe el nombre del pago o toca un atajo.');
    if (!amount && kind !== 'tarjeta') return setError(kind === 'deuda' ? 'Escribe el valor de la cuota.' : 'Escribe el valor de cada mes.');
    setError(''); setStep(2);
  };
  const submit = () => {
    if (!dueDay) return setError(kind === 'tarjeta' ? 'Toca el día límite de pago.' : 'Toca el día de pago.');
    if (kind === 'tarjeta' && !cutDay) return setError('Toca el día de corte de la tarjeta. Está en tu extracto.');
    const totalN = parseInt(total) || undefined;
    if (kind === 'deuda' && !totalN) return setError('Escribe cuántas cuotas tiene el crédito.');
    onSave({
      name: name.trim(), kind, category: kind !== 'fijo' ? 'Deudas' : category, amount, dueDay, owner,
      totalInstallments: kind === 'deuda' ? totalN : undefined,
      paidInstallments: kind === 'deuda' ? Math.min(parseInt(paid) || 0, totalN ?? 0) : undefined,
      ...(isDebt ? { cutDay: cutDay ?? undefined, last4: last4.replace(/\D/g, '').slice(-4) || undefined, creditLimit: kind === 'tarjeta' && limit ? limit : undefined, color, pattern } : {}),
    });
  };

  const dayGrid = (value: number | null, set: (d: number) => void, label: string) => (
    <div className="grid grid-cols-7 gap-1.5" role="radiogroup" aria-label={label}>
      {Array.from({ length: 31 }, (_, i) => i + 1).map(d => (
        <button key={d} type="button" role="radio" aria-checked={value === d} onClick={() => { haptic('light'); set(d); setError(''); }}
          className={`h-9 rounded-xl text-[13px] transition-colors ${value === d ? 'bg-[#C6F432] text-[#111216] font-bold' : 'bg-surface text-white'}`}>{d}</button>
      ))}
    </div>
  );
  const emoji = kind === 'tarjeta' ? '💳' : kind === 'deuda' ? '🏦' : (SHORTCUTS.find(s => s[1].toLowerCase() === name.trim().toLowerCase())?.[0] ?? CATEGORY_LOOK[category]?.[0] ?? '🗓️');
  const ownerTxt = owner === 'compartido' ? `los dos · ${formatCOP(amount / 2)} cada uno` : owner === 'yo' ? me : partner;
  const lbl = 'text-[13px] font-semibold text-white mb-2 block';

  return (
    <motion.div className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="bill-form-title"
        className="w-full max-w-md bg-appbg border-t border-white/10 rounded-t-[30px] sm:rounded-[30px] px-5 pt-3 pb-7 max-h-[94vh] overflow-y-auto"
        initial={{ y: 80 }} animate={{ y: 0 }} exit={{ y: 80 }} transition={{ type: 'spring', damping: 24, stiffness: 260 }}>
        <div className="w-10 h-[5px] rounded-full bg-black/15 [html:not(.light)_&]:bg-white/15 mx-auto" aria-hidden="true" />
        <div className="mt-3 flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-[12px] text-slate-400">Paso {step} de 2 · {initial ? 'Editar pago' : 'Nuevo pago'}</p>
            <h2 id="bill-form-title" className="v3-head text-[20px] font-semibold text-white">{step === 1 ? '¿Qué vas a pagar?' : kind === 'fijo' ? '¿Qué día y de quién?' : 'Fechas y datos'}</h2>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="w-10 h-10 rounded-full bg-surface flex items-center justify-center text-white"><X size={18} /></button>
        </div>
        <div className="mt-2.5 flex gap-1.5" aria-hidden="true"><span className="flex-1 h-[5px] rounded-full bg-[#C6F432]" /><span className={`flex-1 h-[5px] rounded-full transition-colors ${step === 2 ? 'bg-[#C6F432]' : 'bg-black/10 [html:not(.light)_&]:bg-white/10'}`} /></div>

        <AnimatePresence mode="wait">
          {step === 1 ? (
            <motion.div key="s1" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="mt-4">
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Tipo de pago">
                {TYPES.map(t => {
                  const on = kind === t.k;
                  return (
                    <button key={t.k} type="button" role="radio" aria-checked={on} onClick={() => { haptic('light'); setKind(t.k); if (t.k !== 'fijo') setCategory('Deudas'); else if (category === 'Deudas') setCategory('Servicios'); }}
                      className={`rounded-[20px] p-3 text-left transition-colors ${on ? '' : 'bg-surface ring-1 ring-black/[0.06] [html:not(.light)_&]:ring-white/[0.08]'}`} style={on ? { background: t.col, color: t.fg } : undefined}>
                      <span className="text-[24px]" aria-hidden="true">{t.emoji}</span>
                      <span className={`block mt-1 text-[13px] font-bold ${on ? '' : 'text-white'}`}>{t.label}</span>
                      <span className={`block text-[10.5px] leading-tight ${on ? 'opacity-75' : 'text-slate-400'}`}>{t.sub}</span>
                    </button>
                  );
                })}
              </div>

              {kind === 'fijo' && (
                <div className="mt-3.5 flex gap-1.5 flex-wrap">
                  {SHORTCUTS.map(([e, n, c]) => {
                    const on = name.trim().toLowerCase() === n.toLowerCase();
                    return <button key={n} type="button" onClick={() => { haptic('light'); setName(n); setCategory(c); setCategoryTouched(true); setError(''); }}
                      className={`h-[34px] px-3 rounded-full text-[12.5px] font-semibold ${on ? 'bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#FFFFFF] [html:not(.light)_&]:text-[#111216]' : 'bg-surface text-white'}`}>{e} {n}</button>;
                  })}
                </div>
              )}

              <input value={name} onChange={e => onName(e.target.value)} aria-label="Nombre del pago"
                placeholder={kind === 'tarjeta' ? 'Nombre: Tarjeta principal, Visa…' : kind === 'deuda' ? 'Nombre: Crédito celular, Préstamo moto…' : 'O escribe el nombre: Luz Enel, Seguro…'}
                className="mt-3.5 w-full h-[50px] px-4 rounded-full bg-surface text-white text-[15px] font-semibold outline-none placeholder:text-slate-400 placeholder:font-normal" />
              {kind === 'fijo' && (
                <label className="mt-2 flex items-center gap-2 px-2 text-[12px] text-slate-400">Categoría
                  <select value={category} onChange={e => { setCategory(e.target.value); setCategoryTouched(true); }} className="flex-1 h-9 px-3 rounded-full bg-surface text-white text-[12.5px] outline-none">
                    {EXPENSE_CATEGORIES.filter(c => c !== 'Deudas').map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                  {OBLIGATORY.has(category) && <span className="text-[#16A34A] [html:not(.light)_&]:text-[#C6F432] font-semibold shrink-0">Obligatorio</span>}
                </label>
              )}

              <div className="mt-4 text-center">
                <p className="text-[12px] text-slate-400">{kind === 'deuda' ? 'Valor de la cuota' : kind === 'tarjeta' ? 'Valor aproximado al mes (opcional)' : 'Valor cada mes'}</p>
                <motion.p key={amount} initial={{ scale: 1.04 }} animate={{ scale: 1 }} className="v3-head text-[40px] font-semibold tracking-tight text-white" aria-live="polite">{formatCOP(amount)}</motion.p>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {KEYS.map(k => (
                  <button key={k} type="button" onClick={() => key(k)} aria-label={k === 'del' ? 'Borrar' : k}
                    className="h-[46px] rounded-2xl bg-surface text-white text-[19px] font-semibold flex items-center justify-center active:scale-95 transition-transform">{k === 'del' ? <Delete size={20} /> : k}</button>
                ))}
              </div>
              {error && <p className="mt-3 text-[#FF5A5F] text-[13px]" role="alert">{error}</p>}
              <button onClick={next} className="mt-4 w-full h-[54px] rounded-full bg-[#C6F432] text-[#111216] text-[15px] font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform">Siguiente <ChevronRight size={19} /></button>
            </motion.div>
          ) : (
            <motion.div key="s2" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} className="mt-4 space-y-4">
              <div><span className={lbl}>{kind === 'tarjeta' ? '⏰ Día límite de pago' : 'Se paga el día'}</span>{dayGrid(dueDay, setDueDay, 'Día de pago')}</div>
              {isDebt && <div><span className={lbl}>✂️ Día de corte{kind === 'deuda' ? ' (opcional)' : ''}</span>{dayGrid(cutDay, setCutDay, 'Día de corte')}</div>}

              {kind === 'deuda' && (
                <div className="grid grid-cols-2 gap-2">
                  <label className="block"><span className="text-[12px] text-slate-400 mb-1 block">Total de cuotas</span><input type="number" inputMode="numeric" min={1} value={total} onChange={e => setTotal(e.target.value)} placeholder="Ej: 24" className="input-modern w-full" /></label>
                  <label className="block"><span className="text-[12px] text-slate-400 mb-1 block">Cuotas ya pagadas</span><input type="number" inputMode="numeric" min={0} value={paid} onChange={e => setPaid(e.target.value)} className="input-modern w-full" /></label>
                </div>
              )}
              {isDebt && (
                <div className="grid grid-cols-2 gap-2">
                  <label className="block"><span className="text-[12px] text-slate-400 mb-1 block">Últimos 4 números (opcional)</span><input inputMode="numeric" maxLength={4} value={last4} onChange={e => setLast4(e.target.value.replace(/\D/g, ''))} placeholder="Ej: 4821" className="input-modern w-full" /></label>
                  {kind === 'tarjeta' && <label className="block"><span className="text-[12px] text-slate-400 mb-1 block">Cupo total (opcional)</span><MoneyInput value={limit} onChange={setLimit} prefix placeholder="$ 0" className="input-modern w-full" /></label>}
                </div>
              )}
              {isDebt && (
                <div>
                  <span className={lbl}>Color de tu {kind === 'tarjeta' ? 'tarjeta' : 'crédito'}</span>
                  <div className="flex gap-2 flex-wrap" role="radiogroup" aria-label="Color">
                    {Object.entries(CARD_COLORS).map(([id, [a, b]]) => (
                      <button key={id} type="button" role="radio" aria-checked={color === id} aria-label={`Color ${id}`} onClick={() => setColor(id)}
                        className={`w-9 h-9 rounded-full transition-transform ${color === id ? 'ring-[3px] ring-[#C6F432] scale-110' : ''}`} style={{ background: `linear-gradient(135deg,${a},${b})` }} />
                    ))}
                  </div>
                  <div className="grid grid-cols-4 gap-2 mt-2" role="radiogroup" aria-label="Diseño">
                    {(Object.keys(CARD_PATTERNS) as NonNullable<Bill['pattern']>[]).map(p => (
                      <button key={p} type="button" role="radio" aria-checked={pattern === p} aria-label={`Diseño ${p}`} onClick={() => setPattern(p)}
                        className={`h-10 rounded-xl ${pattern === p ? 'ring-[3px] ring-[#C6F432]' : ''}`} style={{ background: `${CARD_PATTERNS[p]},linear-gradient(135deg,${CARD_COLORS[color][0]},${CARD_COLORS[color][1]})` }} />
                    ))}
                  </div>
                </div>
              )}

              <div>
                <span className={lbl}>¿De quién es?</span>
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="De quién es">
                  {([['yo', me.charAt(0).toUpperCase(), me, '#C6F432', '#111216'], ['pareja', partner.charAt(0).toUpperCase(), partner, '#8B6CFF', '#FFFFFF'], ['compartido', `${me.charAt(0)}${partner.charAt(0)}`.toUpperCase(), 'Los dos', '#FF8A3D', '#111216']] as const).map(([id, ini, label, bg, fg]) => (
                    <button key={id} type="button" role="radio" aria-checked={owner === id} onClick={() => { haptic('light'); setOwner(id); }}
                      className={`h-[84px] rounded-[20px] bg-surface flex flex-col items-center justify-center gap-1.5 ${owner === id ? 'ring-2 ring-[#C6F432]' : ''}`}>
                      <span className="w-[38px] h-[38px] rounded-full text-[14px] font-bold flex items-center justify-center" style={{ background: bg, color: fg }}>{ini}</span>
                      <span className="text-[12px] font-semibold text-white truncate max-w-full px-1">{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Así queda */}
              <div className="theme-dark rounded-[22px] bg-[#111216] [html:not(.light)_&]:bg-black [html:not(.light)_&]:ring-1 [html:not(.light)_&]:ring-[#262A35] p-3.5 text-[#FFFFFF]">
                <p className="text-[11px] font-bold tracking-[0.06em] text-[#A1A6B4]">ASÍ QUEDA</p>
                {isDebt ? (
                  <div className="mt-2"><DebtCard bill={{ id: 'preview', name: name || (kind === 'tarjeta' ? 'Mi tarjeta' : 'Mi crédito'), kind, category: 'Deudas', amount, dueDay: dueDay ?? 1, owner, active: true, createdAt: 0, last4: last4.slice(-4), color, pattern }}
                    big={amount ? formatCOP(amount) : '$0'} small={dueDay ? `⏰ ${dueDay}` : undefined} size="lg" /></div>
                ) : (
                  <div className="mt-2 flex items-center gap-3">
                    <span className="w-11 h-[50px] rounded-[15px] bg-[#C6F432] text-[#111216] flex flex-col items-center justify-center leading-none shrink-0"><span className="text-[10px]">DÍA</span><b className="text-[17px]">{dueDay ?? '—'}</b></span>
                    <span className="flex-1 min-w-0"><b className="block text-[15px] truncate">{emoji} {name || 'Tu pago'}</b><span className="block text-[11.5px] text-[#A1A6B4] truncate">Cada mes · {ownerTxt}</span></span>
                    <b className="v3-head text-[17px] shrink-0">{formatCOP(amount)}</b>
                  </div>
                )}
                <p className="mt-2.5 text-[11.5px] text-[#C9CDD6]">{dueDay ? `🔔 Te aviso 2 días antes y el día ${dueDay}.` : 'Toca un día para ver cuándo te aviso.'}{kind === 'tarjeta' && cutDay ? ` Después del corte (día ${cutDay}) te pregunto cuánto llegó el extracto.` : ''}</p>
              </div>

              {error && <p className="text-[#FF5A5F] text-[13px]" role="alert">{error}</p>}
              <div className="flex gap-2">
                <button onClick={() => { setStep(1); setError(''); }} aria-label="Volver al paso 1" className="w-[54px] h-[54px] rounded-full bg-surface text-white flex items-center justify-center shrink-0"><ChevronLeft size={22} /></button>
                <button onClick={submit} className="flex-1 h-[54px] rounded-full bg-[#C6F432] text-[#111216] text-[15px] font-bold active:scale-[0.98] transition-transform">{initial ? 'Guardar cambios' : 'Guardar pago'}</button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}

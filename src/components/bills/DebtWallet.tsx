/**
 * ════════════════════════════════════════════════════════════════════
 * 💳 MIS TARJETAS (v1.22) · tarjetas y créditos con color, como una billetera
 * ────────────────────────────────────────────────────────────────────
 * • Cuadrícula de tarjetas de colores (sin logos: el color y diseño los elige la persona).
 * • Tocar una tarjeta → detalle: anillo con días para pagar, ✂️ corte, ⏰ límite,
 *   % de cupo y los últimos extractos en bolitas (🟢 total · 🔴 mínimo · 🟡 pendiente).
 * • "📩 Extracto": anotar el pago total y mínimo del corte (StatementSheet).
 * Lógica de cortes y extractos: services/cardCycle.ts
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Pencil, Trash2, X } from 'lucide-react';
import { formatCOP } from '../../utils/format';
import type { Bill, Statement } from '../../utils/database';
import type { BillStatus } from '../../services/billsService';
import { cardBackground, cycleAt, statementsOf, stateOf, saveStatement, usesCycle, iso, fromIso, type StatementState } from '../../services/cardCycle';
import { notify } from '../../services/notificationService';
import { ownerLabel } from '../../utils/prefs';
import MoneyInput from '../ui/MoneyInput';
import Kai from '../assistant/Kai';

const GREEN = '#22C55E', RED = '#F43F5E', AMBER = '#FCD34D';
const short = (n: number) => n >= 1e6 ? `$${(n / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 2 })}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}mil` : formatCOP(n);
const dm = (d: Date) => d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
const ST: Record<StatementState, [string, string, string]> = { total: [GREEN, '✓', 'total'], minimo: [RED, '!', 'mínimo'], parcial: [AMBER, '½', 'abono'], pendiente: [AMBER, '•', 'pend.'] };

/** Lo que falta de esta deuda (para "Debes"). */
export const owedOf = (s: BillStatus) =>
  s.bill.kind === 'deuda' ? Math.max(0, (s.bill.totalInstallments ?? 0) - (s.bill.paidInstallments ?? 0)) * (s.statement?.total || s.bill.amount)
    : s.statement ? Math.max(0, s.statement.total - s.statement.paid) : 0;

/** Tarjeta visual. size 'sm' en la cuadrícula, 'lg' en el detalle y en el formulario. */
export function DebtCard({ bill, big, small, size = 'sm', onClick }: { bill: Bill; big: string; small?: string; size?: 'sm' | 'lg'; onClick?: () => void }) {
  const lg = size === 'lg';
  return (
    <motion.button type="button" whileTap={onClick ? { scale: 0.96 } : undefined} onClick={onClick} aria-label={`${bill.name}: ${big}`}
      className={`relative w-full overflow-hidden text-left text-[#fff] shadow-lg shadow-black/50 ${lg ? 'aspect-[1.6] rounded-[22px] p-4' : 'aspect-[1.55] rounded-[16px] p-2.5'}`}
      style={{ background: cardBackground(bill) }}>
      <span className={`flex justify-between font-extrabold ${lg ? 'text-[16px]' : 'text-[11px]'}`}>
        <span className="truncate pr-1">{bill.kind === 'deuda' ? '🏦 ' : ''}{bill.name}</span>
        {bill.last4 && <span className="opacity-85 shrink-0">•{bill.last4}</span>}
      </span>
      <span className={`block rounded-[4px] bg-gradient-to-br from-[#F5D48A] to-[#B8893A] ${lg ? 'w-9 h-7 mt-3' : 'w-6 h-[18px] mt-1.5'}`} aria-hidden="true" />
      <span className={`absolute flex justify-between items-end ${lg ? 'left-4 right-4 bottom-3.5' : 'left-2.5 right-2.5 bottom-2'}`}>
        <b className={lg ? 'text-[30px] leading-none' : 'text-[16px] leading-none'}>{big}</b>
        {small && <span className={`font-extrabold opacity-95 ${lg ? 'text-[13px]' : 'text-[10px]'}`}>{small}</span>}
      </span>
    </motion.button>
  );
}

export default function DebtWallet({ statuses, ownerFilter, onPay, onEdit, onDelete, openExtractFor, onChanged }: {
  statuses: BillStatus[]; ownerFilter: string; onPay: (s: BillStatus) => void; onEdit: (b: Bill) => void; onDelete: (b: Bill) => void;
  openExtractFor?: string | null; onChanged: () => void;
}) {
  const debts = statuses.filter(s => (s.bill.kind === 'tarjeta' || s.bill.kind === 'deuda') && (ownerFilter === 'todos' || s.bill.owner === ownerFilter));
  const [open, setOpen] = useState<BillStatus | null>(null);
  const [extract, setExtract] = useState<BillStatus | null>(null);
  useEffect(() => {
    if (!openExtractFor) return;
    const s = statuses.find(x => x.bill.id === openExtractFor);
    if (s) setExtract(s);
  }, [openExtractFor, statuses]);
  if (!debts.length) return null;
  const owed = debts.reduce((a, s) => a + owedOf(s), 0);
  const thisCycle = debts.filter(s => !s.paid).reduce((a, s) => a + Math.max(0, (s.statement ? s.statement.total - s.statement.paid : s.bill.amount)), 0);
  const okCount = debts.filter(s => s.paid).length;

  return (
    <section aria-labelledby="wallet-title">
      <h2 id="wallet-title" className="text-[18px] font-extrabold text-white">💳 Mis tarjetas y créditos</h2>
      <div className="grid grid-cols-2 gap-2 mt-2">
        <div className="rounded-2xl px-3 py-2.5" style={{ background: `${RED}1c`, border: `1px solid ${RED}55` }}>
          <p className="text-[10px] font-extrabold tracking-wide" style={{ color: RED }}>💳 DEBES</p>
          <p className="text-white font-extrabold text-[18px]">{formatCOP(owed)}</p>
        </div>
        <div className="rounded-2xl px-3 py-2.5" style={{ background: `${AMBER}18`, border: `1px solid ${AMBER}55` }}>
          <p className="text-[10px] font-extrabold tracking-wide" style={{ color: AMBER }}>⏰ POR PAGAR {okCount ? `· ✓ ${okCount} al día` : ''}</p>
          <p className="text-white font-extrabold text-[18px]">{formatCOP(thisCycle)}</p>
        </div>
      </div>
      {debts.some(s => s.bill.kind === 'tarjeta' && !s.bill.cutDay) && (
        <p className="mt-2 text-[12px] rounded-2xl bg-violet-500/15 ring-1 ring-violet-300/30 px-3 py-2 text-violet-100">✂️ Toca las tarjetas con <b>✂️ ?</b> y ponles el día de corte: así cada mes te pregunto el extracto y no se mezclan meses.</p>
      )}
      <div className="grid grid-cols-2 gap-2.5 mt-3">
        {debts.map((s, i) => {
          const big = s.needsStatement ? '📩' : s.bill.kind === 'deuda' ? short(owedOf(s)) : short(s.statement ? Math.max(0, s.statement.total - s.statement.paid) : s.bill.amount);
          const small = s.bill.kind === 'tarjeta' && !s.bill.cutDay ? '✂️ ?' : s.paid ? '✓' : s.bill.kind === 'deuda' && s.bill.totalInstallments ? `${(s.bill.paidInstallments ?? 0)}/${s.bill.totalInstallments}` : `⏰ ${s.dueDate.getDate()}`;
          return (
            <motion.div key={s.bill.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
              <DebtCard bill={s.bill} big={big} small={small} onClick={() => (s.needsStatement ? setExtract(s) : setOpen(s))} />
            </motion.div>
          );
        })}
      </div>

      <AnimatePresence>{open && <DebtDetail key="d" s={statuses.find(x => x.bill.id === open.bill.id) ?? open} onClose={() => setOpen(null)}
        onPay={() => { const x = open; setOpen(null); onPay(x); }} onExtract={() => { setExtract(open); setOpen(null); }}
        onEdit={() => { const b = open.bill; setOpen(null); onEdit(b); }} onDelete={() => { const b = open.bill; setOpen(null); onDelete(b); }} />}</AnimatePresence>
      <AnimatePresence>{extract && <StatementSheet key="e" s={extract} onClose={() => setExtract(null)} onSaved={() => { setExtract(null); onChanged(); }} />}</AnimatePresence>
    </section>
  );
}

// ═══ Fondo + hoja inferior común ═══
function Sheet({ children, onClose, label }: { children: React.ReactNode; onClose: () => void; label: string }) {
  return (
    <motion.div className="fixed inset-0 z-[95] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div role="dialog" aria-modal="true" aria-label={label} onClick={e => e.stopPropagation()} initial={{ y: 90 }} animate={{ y: 0 }} exit={{ y: 90 }} transition={{ type: 'spring', damping: 24, stiffness: 260 }}
        className="theme-dark w-full max-w-md bg-[#10173A] border-t border-white/10 rounded-t-[28px] sm:rounded-[28px] p-5 pb-8 max-h-[92vh] overflow-y-auto text-white">
        <button onClick={onClose} aria-label="Cerrar" className="float-right -mt-1 -mr-1 p-2 text-slate-400"><X size={20} /></button>
        {children}
      </motion.div>
    </motion.div>
  );
}

// ═══ Detalle: anillo de días, corte/límite/cupo, extractos ═══
function DebtDetail({ s, onClose, onPay, onExtract, onEdit, onDelete }: { s: BillStatus; onClose: () => void; onPay: () => void; onExtract: () => void; onEdit: () => void; onDelete: () => void }) {
  const [hist, setHist] = useState<Statement[]>([]);
  useEffect(() => { statementsOf(s.bill.id).then(h => setHist(h.slice(0, 4).reverse())); }, [s.bill.id, s.statement?.paid]);
  const c = usesCycle(s.bill) ? s.cycle ?? cycleAt(s.bill) : null;
  const days = s.daysLeft;
  const pct = c ? c.progress : 0.5;
  const ringCol = s.paid ? GREEN : days < 0 ? RED : days <= 3 ? AMBER : '#A78BFA';
  const R = 62, C = 2 * Math.PI * R;
  const used = s.bill.creditLimit && s.statement ? Math.min(100, Math.round((s.statement.total / s.bill.creditLimit) * 100)) : null;
  const big = s.bill.kind === 'deuda' ? formatCOP(owedOf(s)) : s.statement ? formatCOP(Math.max(0, s.statement.total - s.statement.paid)) : '📩 Falta extracto';
  const small = s.statement?.minimum && !s.paid ? `mín ${short(Math.max(0, s.statement.minimum - s.statement.paid))}` : s.bill.kind === 'deuda' && s.bill.totalInstallments ? `cuota ${(s.bill.paidInstallments ?? 0) + (s.paid ? 0 : 1)}/${s.bill.totalInstallments}` : undefined;
  return (
    <Sheet onClose={onClose} label={s.bill.name}>
      <div className="clear-both pt-1"><DebtCard bill={s.bill} big={big} small={small} size="lg" /></div>
      <div className="flex justify-center mt-4">
        <div className="relative w-[150px] h-[150px]">
          <svg width="150" height="150" className="-rotate-90" aria-hidden="true">
            <circle cx="75" cy="75" r={R} fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="12" />
            <motion.circle cx="75" cy="75" r={R} fill="none" stroke={ringCol} strokeWidth="12" strokeLinecap="round" strokeDasharray={C}
              initial={{ strokeDashoffset: C }} animate={{ strokeDashoffset: C * (1 - (s.paid ? 1 : pct)) }} transition={{ duration: 0.9, ease: 'easeOut' }} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center" aria-live="polite">
            {s.paid ? <><span className="text-[34px]">✅</span><span className="text-[11px] font-extrabold text-emerald-300">al día</span></>
              : <><span className="text-[34px] font-extrabold leading-none" style={{ color: days < 0 ? RED : '#fff' }}>{Math.abs(days)}</span>
                <span className="text-[11px] text-slate-400 font-extrabold">{days < 0 ? 'días vencida' : days === 0 ? 'vence hoy' : days === 1 ? 'día' : 'días'}</span></>}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 mt-3">
        {c && <Chip e="✂️" t={dm(c.cut)} />}
        <Chip e="⏰" t={dm(s.dueDate)} hi />
        {used !== null ? <Chip e="💳" t={`${used}% cupo`} /> : s.bill.kind === 'deuda' && s.bill.totalInstallments ? <Chip e="🏦" t={`${Math.round(((s.bill.paidInstallments ?? 0) / s.bill.totalInstallments) * 100)}%`} /> : <Chip e="👤" t={ownerLabel(s.bill.owner)} />}
      </div>
      {hist.length > 0 && (
        <div className="flex justify-around mt-4">
          {hist.map(h => { const [col, ic, t] = ST[stateOf(h)]; return (
            <div key={h.id} className="text-center">
              <span className="mx-auto w-10 h-10 rounded-full flex items-center justify-center font-black text-[#fff]" style={{ background: col }} aria-hidden="true">{ic}</span>
              <span className="block text-[11px] font-extrabold mt-1">{fromIso(h.cutDate).toLocaleDateString('es-CO', { month: 'short' })}</span>
              <span className="block text-[10px] text-slate-400">{t} · {short(h.total)}</span>
            </div>
          ); })}
        </div>
      )}
      {s.bill.shared && <p className="text-center text-[11px] text-emerald-300 font-bold mt-3">🔄 Sincronizada con tu hogar{s.statement?.by ? ` · extracto de ${s.statement.by}` : ''}</p>}
      <div className="grid grid-cols-2 gap-2 mt-4">
        {!s.paid && !s.needsStatement
          ? <button onClick={onPay} className="h-12 rounded-2xl font-extrabold text-[#052e16]" style={{ background: GREEN }}>✓ Pagué</button>
          : <span className="h-12 rounded-2xl flex items-center justify-center bg-white/[0.05] text-slate-400 text-sm font-bold">{s.paid ? '✓ Pagada' : 'Primero el extracto'}</span>}
        {usesCycle(s.bill) ? <button onClick={onExtract} className="h-12 rounded-2xl bg-white/[0.08] ring-1 ring-white/10 font-extrabold">📩 Extracto</button>
          : <button onClick={onEdit} className="h-12 rounded-2xl bg-white/[0.08] ring-1 ring-white/10 font-extrabold">✂️ Poner corte</button>}
        <button onClick={onEdit} className="h-10 rounded-xl bg-white/[0.05] text-[13px] font-bold flex items-center justify-center gap-1.5"><Pencil size={14} /> Editar</button>
        <button onClick={onDelete} className="h-10 rounded-xl bg-rose-500/10 text-rose-300 text-[13px] font-bold flex items-center justify-center gap-1.5"><Trash2 size={14} /> Eliminar</button>
      </div>
    </Sheet>
  );
}
const Chip = ({ e, t, hi }: { e: string; t: string; hi?: boolean }) => (
  <div className={`rounded-2xl py-2 text-center ${hi ? 'bg-amber-300/10 ring-1 ring-amber-300/40' : 'bg-white/[0.06] ring-1 ring-white/10'}`}>
    <span className="block text-[18px] leading-none" aria-hidden="true">{e}</span><span className="block text-[13px] font-extrabold mt-1">{t}</span>
  </div>
);

// ═══ 📩 Anotar el extracto del corte ═══
function StatementSheet({ s, onClose, onSaved }: { s: BillStatus; onClose: () => void; onSaved: () => void }) {
  const c = s.cycle ?? cycleAt(s.bill);
  const [total, setTotal] = useState(s.statement?.total ?? 0);
  const [minimum, setMinimum] = useState(s.statement?.minimum ?? 0);
  const [cut, setCut] = useState(s.statement?.cutDate ?? c.cutIso);
  const [due, setDue] = useState(s.statement?.dueDate ?? c.dueIso);
  const save = async () => {
    if (!total) return notify({ title: '¿Cuánto llegó el extracto?', message: 'Escribe el pago total.', type: 'info', log: false });
    if (minimum > total) return notify({ title: 'El mínimo no puede ser mayor que el total', type: 'info', log: false });
    await saveStatement(s.bill, { cutDate: cut, dueDate: due, total, minimum: minimum || undefined });
    notify({ title: 'Extracto guardado 📄', message: `${s.bill.name}: ${formatCOP(total)} · paga antes del ${dm(fromIso(due))}`, type: 'success' });
    onSaved();
  };
  return (
    <Sheet onClose={onClose} label={`Extracto de ${s.bill.name}`}>
      <div className="flex items-center gap-2 clear-both">
        <Kai mood="pensando" size={56} />
        <p className="flex-1 rounded-[14px_14px_14px_4px] bg-[#fff] text-[#0B1026] text-[13px] font-extrabold px-3 py-2">Ya pasó el corte del {dm(fromIso(cut))}. ¿Cuánto llegó el extracto? 📩</p>
      </div>
      <h2 className="text-[19px] font-extrabold mt-3">Extracto · {s.bill.name}</h2>
      <div className="grid grid-cols-2 gap-2 mt-3">
        <label className="rounded-2xl bg-white/[0.06] ring-1 ring-brand-lime/60 p-2.5"><span className="block text-[10px] text-slate-400 font-extrabold">PAGO TOTAL</span>
          <MoneyInput value={total} onChange={setTotal} prefix ariaLabel="Pago total" className="w-full bg-transparent text-[19px] font-extrabold outline-none text-white" /></label>
        <label className="rounded-2xl bg-white/[0.06] ring-1 ring-white/10 p-2.5"><span className="block text-[10px] text-slate-400 font-extrabold">PAGO MÍNIMO</span>
          <MoneyInput value={minimum} onChange={setMinimum} prefix ariaLabel="Pago mínimo" className="w-full bg-transparent text-[19px] font-extrabold outline-none text-white" /></label>
        <label className="rounded-2xl bg-white/[0.06] ring-1 ring-white/10 p-2.5"><span className="block text-[10px] text-slate-400 font-extrabold">✂️ CORTE</span>
          <input type="date" value={cut} max={iso(new Date())} onChange={e => setCut(e.target.value)} className="w-full bg-transparent text-[14px] font-extrabold outline-none text-white" /></label>
        <label className="rounded-2xl bg-white/[0.06] ring-1 ring-white/10 p-2.5"><span className="block text-[10px] text-slate-400 font-extrabold">⏰ PAGA ANTES DEL</span>
          <input type="date" value={due} min={cut} onChange={e => setDue(e.target.value)} className="w-full bg-transparent text-[14px] font-extrabold outline-none text-white" /></label>
      </div>
      {s.bill.shared && <p className="mt-3 text-[12px] rounded-2xl bg-sky-300/10 ring-1 ring-sky-300/30 px-3 py-2">🔄 Se comparte con tu hogar <b>solo este extracto</b>, cifrado. Nada de meses anteriores.</p>}
      <button onClick={save} className="mt-4 w-full h-14 rounded-2xl bg-brand-lime text-brand-ink font-extrabold">Guardar extracto ✓</button>
    </Sheet>
  );
}

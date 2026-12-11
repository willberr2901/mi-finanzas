/**
 * ════════════════════════════════════════════════════════════════════
 * 📅 PANTALLA PAGOS
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: Pagos fijos, tarjetas y deudas del mes: resumen, calendario, "¿Ya lo pagaste?" y deudas con su avance. Incluye Cuentas claras para compartidos.
 * Dónde se ve: Menú → Pagos.
 * Si lo cambias: La lógica de estados (vencido, hoy, pronto) está en services/billsService.ts.
 * ════════════════════════════════════════════════════════════════════
 */
import { getHousehold } from '../services/household/householdSync';
import { incomingOffers, hideSyncCard, syncCardHidden, debtSyncEvent } from '../services/household/debtSync';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ownerLabel } from '../utils/prefs';
import SharedSettlementCard from '../components/bills/SharedSettlementCard';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, ChevronLeft, ChevronRight, CalendarDays, Pencil, Trash2, Undo2, CheckCircle2, AlertCircle, X, CreditCard } from 'lucide-react';
import { db, type Bill, type Owner } from '../utils/database';
import { loadBillStatuses, payBill, unpayBill, describeDue, periodOf, googleCalendarLink, buildICS, type BillStatus } from '../services/billsService';
import { formatCOP, todayISO } from '../utils/format';
import { notify } from '../services/notificationService';
import BillForm from '../components/bills/BillForm';
import DebtWallet from '../components/bills/DebtWallet';
import { CATEGORY_LOOK } from '../components/finance/CategoryDonut';
import { Link, useSearchParams } from 'react-router-dom';
import MoneyInput from '../components/ui/MoneyInput';
import ModuleHeader from '../components/ui/ModuleHeader';
import { usePageTour } from '../components/tour/Tour';
import { askConfirm } from '../components/ui/ConfirmDialog';

/** Ícono de cada pago en el calendario (tarjetas 💳, créditos 🏦, si no el de su categoría). */
const billIcon = (s: BillStatus) => s.bill.kind === 'tarjeta' ? '💳' : s.bill.kind === 'deuda' ? '🏦' : (CATEGORY_LOOK[s.bill.category]?.[0] ?? '📅');
const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const WEEK = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const STATE_STYLE: Record<BillStatus['state'], { dot: string; text: string }> = {
  pagado: { dot: 'bg-emerald-400', text: 'text-emerald-400' },
  vencido: { dot: 'bg-red-500', text: 'text-red-400' },
  hoy: { dot: 'bg-amber-400', text: 'text-amber-300' },
  pronto: { dot: 'bg-amber-400', text: 'text-amber-300' },
  pendiente: { dot: 'bg-violet-400', text: 'text-slate-400' },
};

export default function BillsPage() {
  const today = new Date();
  const [ref, setRef] = useState(new Date(today.getFullYear(), today.getMonth(), today.getDate()));
  const [statuses, setStatuses] = useState<BillStatus[]>([]);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  usePageTour('pagos', [
    { target: 'bills-add', title: 'Agrega tus pagos del mes', text: 'Arriendo, servicios, tarjetas de crédito o créditos. Lo registras una vez y se programa solo todos los meses.' },
    { target: 'bills-calendar', title: 'Tu calendario de pagos', text: 'Cada punto es un pago: rojo vencido, amarillo pronto, morado pendiente y verde pagado. Toca un día para ver qué vence. Desliza para cambiar de mes.' },
    { target: 'bills-export', title: 'Recordatorios en tu celular', text: 'Agrega todos tus pagos al calendario del celular: te avisará un día antes y el mismo día, aunque no abras la app.' },
  ]);
  const [owner, setOwner] = useState<'todos' | Owner>('todos');
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Bill | null>(null);
  const [paying, setPaying] = useState<BillStatus | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [paidBy, setPaidBy] = useState<'yo' | 'pareja'>('yo');
  const [askedLater, setAskedLater] = useState<Set<string>>(new Set());
  const [params, setParams] = useSearchParams();
  const [extractFor, setExtractFor] = useState<string | null>(params.get('extracto'));
  useEffect(() => { if (params.get('extracto')) { params.delete('extracto'); setParams(params, { replace: true }); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /** Lo que falta pagar de este pago (con extracto: total − lo ya pagado). */
  const dueAmount = (s: BillStatus) => (s.statement ? Math.max(0, s.statement.total - s.statement.paid) : s.bill.amount);
  const startPay = (s: BillStatus) => { setPaying(s); setPayAmount(dueAmount(s)); setPaidBy('yo'); };

  const isCurrentMonth = periodOf(ref) === periodOf(today);
  // Para el mes actual se calcula con la fecha de hoy; para otros meses, con el día 1.
  const refDate = isCurrentMonth ? today : ref;

  const reload = useCallback(async () => {
    setStatuses(await loadBillStatuses(refDate));
    window.dispatchEvent(new Event('mf:data-changed'));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref]);

  useEffect(() => { reload(); }, [reload]);
  // Llegó un pago o una deuda del hogar: refresca sin volver a avisar
  useEffect(() => {
    const soft = async () => { setStatuses(await loadBillStatuses(refDate)); };
    window.addEventListener(debtSyncEvent, soft);
    return () => window.removeEventListener(debtSyncEvent, soft);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref]);

  const visible = useMemo(() => statuses.filter(s => owner === 'todos' || s.bill.owner === owner), [statuses, owner]);
  const total = visible.reduce((s, x) => s + (x.payment?.amount ?? x.bill.amount), 0);
  const paidTotal = visible.filter(x => x.paid).reduce((s, x) => s + (x.payment?.amount ?? 0), 0);
  const pct = total > 0 ? Math.round((paidTotal / total) * 100) : 0;

  const overdue = visible.filter(s => s.state === 'vencido' && !askedLater.has(s.bill.id));
  const upcoming = visible.filter(s => !s.paid && s.state !== 'vencido');
  const paid = visible.filter(s => s.paid);
  const dayList = selectedDay ? visible.filter(s => s.dueDate.getMonth() === ref.getMonth() && s.dueDate.getDate() === selectedDay) : [];

  // Cuadrícula del calendario (lunes primero)
  const year = ref.getFullYear(), month = ref.getMonth();
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  const inView = (s: BillStatus) => s.dueDate.getMonth() === month && s.dueDate.getFullYear() === year;
  const byDay = (d: number) => visible.filter(s => inView(s) && s.dueDate.getDate() === d);

  const [dir, setDir] = useState(0);
  const changeMonth = (delta: number) => { setDir(delta); setRef(new Date(year, month + delta, 1)); setSelectedDay(null); };

  const exportAll = () => {
    const blob = new Blob([buildICS(statuses.map(s => s.bill))], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'mis-pagos-mi-finanzas.ics'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    notify({ title: 'Recordatorios listos', message: 'Abre el archivo para agregarlos a tu calendario: te avisará un día antes y el mismo día.', type: 'success', duration: 6000 });
  };

  // ═══ SECCIÓN: Guardar, pagar y eliminar pagos ═══
  const saveBill = async (data: Omit<Bill, 'id' | 'createdAt' | 'active'>) => {
    if (editing) {
      await db.bills.update(editing.id, { ...data, active: true });
      notify({ title: 'Pago actualizado', message: data.name, type: 'success' });
    } else {
      const bill: Bill = { ...data, id: crypto.randomUUID(), createdAt: Date.now(), active: true };
      await db.bills.add(bill);
      setJustAdded(bill.id);
      // Si el día de pago de este mes ya pasó, pregunta si ya se pagó (para no marcarlo vencido sin razón).
      if (bill.cutDay && bill.kind === 'tarjeta') {
        // 💳 Tarjeta con corte: si el corte ya pasó, de una vez pide el extracto
        setExtractFor(bill.id + ':' + Date.now());
      } else if (bill.dueDay < today.getDate() && await askConfirm({ title: `¿Ya pagaste ${bill.name} este mes?`, message: `El día ${bill.dueDay} ya pasó. Si ya lo pagaste, lo marcamos y queda como gasto en Finanzas.`, icon: 'question', confirmText: 'Sí, ya lo pagué', cancelText: 'Aún no' })) {
        // Queda pagado este mes y se registra como gasto para que el balance cuadre.
        await db.billPayments.add({ id: crypto.randomUUID(), billId: bill.id, period: periodOf(today), amount: bill.amount, paidAt: Date.now() });
        await db.transactions.add({ id: crypto.randomUUID(), date: todayISO(), type: 'expense', amount: bill.amount, category: bill.category, description: bill.name, createdAt: Date.now() });
      }
      notify({ title: 'Pago guardado', message: `${bill.name} · cada día ${bill.dueDay}`, type: 'success' });
    }
    setFormOpen(false); setEditing(null); reload();
  };

  const confirmPay = async () => {
    if (!paying || !payAmount) return;
    await payBill(paying.bill, payAmount, refDate, paying.bill.owner === 'compartido' ? paidBy : paying.bill.owner === 'pareja' ? 'pareja' : 'yo');
    notify({ title: 'Pago registrado', message: `${paying.bill.name}: ${formatCOP(payAmount)} quedó como gasto en Finanzas`, type: 'success' });
    setPaying(null); reload();
  };

  const removeBill = async (b: Bill) => {
    if (!await askConfirm({ title: `¿Eliminar ${b.name}?`, message: 'Los gastos que ya registraste se conservan en Finanzas.', icon: 'trash', tone: 'danger', confirmText: 'Sí, eliminar' })) return;
    await db.bills.delete(b.id);
    notify({ title: 'Pago eliminado', message: b.name, type: 'info' });
    reload();
  };

  const undo = async (s: BillStatus) => { await unpayBill(s); notify({ title: 'Pago desmarcado', message: s.bill.name, type: 'info' }); reload(); };

  // ═══ SECCIÓN: Tira de los próximos 7 días (V3) ═══
  const WD = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
  const week = Array.from({ length: 7 }, (_, n) => {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n);
    const count = statuses.filter(st => !st.paid && st.dueDate.getFullYear() === d.getFullYear() && st.dueDate.getMonth() === d.getMonth() && st.dueDate.getDate() === d.getDate()).length;
    return { key: d.toISOString().slice(0, 10), label: n === 0 ? 'Hoy' : WD[d.getDay()], day: d.getDate(), today: n === 0, count,
      long: d.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' }) };
  });

  // ═══ SECCIÓN: Fila de un pago (nombre, estado, botón Pagar) ═══
  const row = (s: BillStatus, i: number) => (
    <motion.div key={s.bill.id} layout initial={s.bill.id === justAdded ? { opacity: 0, scale: 0.8, y: -20 } : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={s.bill.id === justAdded ? { type: 'spring', damping: 12, stiffness: 200 } : { delay: i * 0.04 }}
      className={`card3d rounded-[20px] p-3 flex items-center gap-3 ${s.bill.id === justAdded ? 'ring-2 ring-[#C6F432]' : ''}`}>
      <div className={`w-11 h-11 rounded-[13px] flex flex-col items-center justify-center shrink-0 ${s.paid ? 'bg-[#22C55E]/15' : s.state === 'vencido' ? 'bg-[#FF5A5F]/15' : 'bg-[#F4F5F8] [html:not(.light)_&]:bg-white/[0.06]'}`}>
        <span className="text-[9px] text-slate-400 leading-none">{MONTHS[s.dueDate.getMonth()].slice(0, 3).toUpperCase()}</span>
        <span className="text-white font-bold text-base leading-none mt-0.5">{s.dueDate.getDate()}</span>
      </div>
      <div className="flex-1 min-w-0">
        <p className={`text-white font-semibold text-[14px] truncate ${s.paid ? 'line-through opacity-60' : ''}`}>{s.bill.name}</p>
        <p className="text-[11px] text-slate-400 truncate">
          <span className={STATE_STYLE[s.state].text}>{describeDue(s)}</span> · {ownerLabel(s.bill.owner)}
          {s.bill.kind === 'tarjeta' ? ' · Tarjeta' : ''}{s.bill.kind === 'deuda' && s.bill.totalInstallments ? ` · cuota ${(s.bill.paidInstallments ?? 0) + (s.paid ? 0 : 1)}/${s.bill.totalInstallments}` : ''}
        </p>
        {(s.bill.shared || s.payment?.paidByName) && (
          <span className={`inline-block mt-1 text-[10px] font-extrabold rounded-full px-2 py-0.5 ${s.payment?.paidByName ? 'bg-lime-300/15 text-lime-300' : 'bg-emerald-300/15 text-emerald-300'}`}>
            {s.payment?.paidByName ? `✅ Pagó ${s.payment.paidByName} · ${new Date(s.payment.paidAt).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}` : `🔄 Compartida${s.bill.sharedBy && s.bill.sharedBy !== ownerLabel('yo') ? ` por ${s.bill.sharedBy}` : ''}`}
          </span>
        )}
      </div>
      <div className="text-right">
        <p className="text-white font-bold text-sm">{s.needsStatement ? '—' : formatCOP(s.paid ? (s.statement?.paid ?? s.payment?.amount ?? s.bill.amount) : dueAmount(s))}</p>
        <div className="flex justify-end gap-1 mt-1">
          {s.paid
            ? <button onClick={() => undo(s)} aria-label={`Desmarcar ${s.bill.name}`} className="p-1 text-slate-500 hover:text-white"><Undo2 size={14} /></button>
            : s.needsStatement
              ? <button onClick={() => setExtractFor(s.bill.id + ':' + Date.now())} className="text-[11px] font-bold text-violet-200 bg-violet-500/20 px-2 py-1 rounded-lg">📩 Extracto</button>
              : <button onClick={() => startPay(s)} className="text-[12px] font-semibold text-[#FFFFFF] bg-[#111216] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216] px-3 py-1 rounded-full">Pagar</button>}
          <a href={googleCalendarLink(s.bill)} target="_blank" rel="noopener noreferrer" aria-label={`Agregar ${s.bill.name} a Google Calendar`} title="Recordatorio en Google Calendar" className="p-1 text-slate-500 hover:text-amber-300"><CalendarDays size={14} /></a>
          <button onClick={() => { db.bills.get(s.bill.id).then(x => { setEditing(x ?? s.bill); setFormOpen(true); }); }} aria-label={`Editar ${s.bill.name}`} className="p-1 text-slate-500 hover:text-blue-400"><Pencil size={14} /></button>
          <button onClick={() => removeBill(s.bill)} aria-label={`Eliminar ${s.bill.name}`} className="p-1 text-slate-500 hover:text-red-400"><Trash2 size={14} /></button>
        </div>
      </div>
    </motion.div>
  );

  return (
    <div className="space-y-5 pb-28">
      <ModuleHeader module="pagos" />

      {/* 🗓️ V3: los próximos 7 días; el puntico coral marca un pago */}
      <div className="-mt-2">
        <div className="flex justify-between items-center mb-2.5">
          <p className="v3-head text-[16px] font-semibold text-white">{MONTHS[new Date().getMonth()]} {new Date().getFullYear()}</p>
          <Link to="/tarjetas" className="text-[13px] font-semibold text-slate-400 flex items-center gap-1"><CreditCard size={15} />Mis tarjetas</Link>
        </div>
        <div className="flex gap-1.5">
          {week.map(w => (
            <div key={w.key} className={`flex-1 h-[70px] rounded-[22px] flex flex-col items-center justify-center gap-0.5 ${w.today ? 'bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216]' : 'bg-surface text-white'}`}
              aria-label={`${w.long}${w.count ? `: ${w.count} pago${w.count === 1 ? '' : 's'}` : ''}`}>
              <span className={`text-[11.5px] ${w.today ? 'opacity-70' : 'text-slate-400'}`}>{w.label}</span>
              <span className="v3-head text-[17px] font-semibold leading-none">{w.day}</span>
              <span className={`w-1.5 h-1.5 rounded-full ${w.count ? 'bg-[#FF5A5F]' : w.today ? 'bg-[#C6F432] [html:not(.light)_&]:bg-[#111216]' : 'bg-transparent'}`} aria-hidden="true" />
            </div>
          ))}
        </div>
      </div>

      <button data-tour="bills-add" onClick={() => { setEditing(null); setFormOpen(true); }}
        className="w-full h-[52px] rounded-full bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216] font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform">
        <Plus size={20} /> Agregar pago fijo o deuda
      </button>


      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        {(['todos', 'yo', 'pareja', 'compartido'] as const).map(o => (
          <button key={o} onClick={() => setOwner(o)}
            className={`h-9 px-4 rounded-full text-[13px] font-semibold whitespace-nowrap transition-all ${owner === o ? 'bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216]' : 'bg-surface text-white'}`}>
            {o === 'todos' ? 'Todos' : ownerLabel(o)}
          </button>
        ))}
      </div>

      {(owner === 'todos' || owner === 'compartido') && <SharedSettlementCard statuses={statuses} period={periodOf(refDate)} />}

      {/* 💳 Mis tarjetas y créditos (v1.22) */}
      <DebtWallet statuses={statuses} ownerFilter={owner} onPay={startPay} onEdit={b => { db.bills.get(b.id).then(x => { setEditing(x ?? b); setFormOpen(true); }); }} onDelete={removeBill}
        openExtractFor={extractFor?.split(':')[0] ?? null} onChanged={() => { setExtractFor(null); reload(); }} />

      {/* Resumen del mes */}
      <div className="theme-dark v3-hero rounded-[26px] p-5 flex items-center gap-5">
        <div className="relative w-20 h-20 shrink-0">
          <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90" aria-hidden="true">
            <circle cx="40" cy="40" r="34" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="8" />
            <motion.circle cx="40" cy="40" r="34" fill="none" stroke="#C6F432" strokeWidth="8" strokeLinecap="round"
              strokeDasharray={213.6} initial={{ strokeDashoffset: 213.6 }} animate={{ strokeDashoffset: 213.6 * (1 - pct / 100) }} transition={{ duration: 1.1, ease: 'easeOut' }} />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-white font-bold">{pct}%</span>
        </div>
        <div>
          <p className="text-[#A1A6B4] text-[13px]">Pagos de {MONTHS[month].toLowerCase()}</p>
          <p className="v3-head text-[#FFFFFF] text-[28px] font-semibold leading-tight">{formatCOP(total)}</p>
          <p className="text-[12px] text-[#A1A6B4] mt-1">Pagado <span className="text-[#C6F432] font-semibold">{formatCOP(paidTotal)}</span> · Falta <span className="text-[#FFFFFF] font-semibold">{formatCOP(total - paidTotal)}</span></p>
        </div>
      </div>

      {/* Calendario */}
      <div data-tour="bills-calendar" className="card3d rounded-[26px] p-4">
        <div className="flex items-center justify-between mb-3">
          <button onClick={() => changeMonth(-1)} aria-label="Mes anterior" className="p-2 text-slate-400 hover:text-white"><ChevronLeft size={18} /></button>
          <p className="text-white font-semibold flex items-center gap-2"><CalendarDays size={16} className="text-violet-400" />{MONTHS[month]} {year}</p>
          <button onClick={() => changeMonth(1)} aria-label="Mes siguiente" className="p-2 text-slate-400 hover:text-white"><ChevronRight size={18} /></button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-slate-500 mb-1">{WEEK.map((d, i) => <span key={i}>{d}</span>)}</div>
        <AnimatePresence mode="wait" custom={dir}>
        <motion.div key={`${year}-${month}`} className="grid grid-cols-7 gap-1"
          initial={{ opacity: 0, x: dir * 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -40 }} transition={{ duration: 0.22, ease: 'easeOut' }}
          drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.25} onDragEnd={(_, info) => { if (info.offset.x < -60) changeMonth(1); else if (info.offset.x > 60) changeMonth(-1); }}>
          {cells.map((d, i) => {
            if (!d) return <span key={i} />;
            const items = byDay(d);
            const isToday = isCurrentMonth && d === today.getDate();
            const sel = selectedDay === d;
            return (
              <button key={i} onClick={() => setSelectedDay(sel ? null : d)} aria-label={`${d} de ${MONTHS[month]}${items.length ? `, ${items.length} pagos` : ''}`}
                className={`aspect-square rounded-xl flex flex-col items-center justify-center text-sm transition-all ${sel ? 'bg-amber-500 text-black font-bold scale-105' : isToday ? 'bg-white/10 text-white font-bold' : 'text-slate-300 hover:bg-white/5'}`}>
                {d}
                {items.length > 0
                  ? <span className="flex items-center gap-px h-5 mt-0.5" aria-hidden="true">{items.slice(0, 2).map((s, k) => <span key={k} className="relative text-[15px] leading-none">{billIcon(s)}<span className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full ring-1 ring-[#0B1026] ${STATE_STYLE[s.state].dot}`} /></span>)}{items.length > 2 && <span className="text-[9px] text-slate-400">+{items.length - 2}</span>}</span>
                  : <span className="h-5 mt-0.5" />}
              </button>
            );
          })}
        </motion.div>
        </AnimatePresence>
        <p className="text-[10px] text-slate-500 text-center mt-2">Desliza el calendario para cambiar de mes</p>
        <div className="flex flex-wrap gap-3 mt-3 text-[10px] text-slate-400">
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500" />Vencido</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400" />Pronto</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-violet-400" />Pendiente</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-400" />Pagado</span>
        </div>
        <AnimatePresence>
          {selectedDay && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="pt-3 mt-3 border-t border-white/5 space-y-2">
                <p className="text-xs text-slate-400">Día {selectedDay}</p>
                {dayList.length ? dayList.map((s, i) => row(s, i)) : <p className="text-sm text-slate-500">Sin pagos este día.</p>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {statuses.length > 0 && (
        <button data-tour="bills-export" onClick={exportAll} className="w-full flex items-center gap-3 p-4 rounded-2xl bg-gradient-to-r from-amber-500/15 to-orange-500/10 border border-amber-500/25 text-left active:scale-[0.99]">
          <CalendarDays size={22} className="text-amber-300 shrink-0" />
          <span className="flex-1">
            <span className="block text-white text-sm font-semibold">Recordatorios en el calendario del celular</span>
            <span className="block text-[11px] text-slate-400">Todos tus pagos, cada mes, con aviso un día antes y el mismo día. Así no se te pasa ninguno aunque no abras la app.</span>
          </span>
        </button>
      )}

      {/* 🔄 Deudas del hogar: si alguien dijo "ahora no", aquí queda el botón para sincronizar */}
      {getHousehold() && !syncCardHidden() && (statuses.some(s => (s.bill.kind === 'deuda' || s.bill.kind === 'tarjeta') && !s.bill.shared) || incomingOffers(true).length > 0) && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="relative flex items-center gap-3 rounded-[24px] p-4 bg-gradient-to-br from-teal-900/70 to-surface ring-1 ring-emerald-300/40">
          <button onClick={() => { hideSyncCard(); reload(); }} aria-label="Ocultar" className="absolute top-2 right-2 p-1 text-slate-400"><X size={14} /></button>
          <span className="w-12 h-12 rounded-[16px] bg-emerald-300 flex items-center justify-center text-2xl shrink-0" aria-hidden="true">🔄</span>
          <span className="flex-1 min-w-0 pr-3"><span className="block text-white font-extrabold text-[15px]">{incomingOffers(true).length ? `${incomingOffers(true)[0].from} quiere compartir deudas` : 'Sincroniza tus deudas'}</span>
            <span className="block text-[12px] text-slate-300">Comparte cuotas y pagos con {getHousehold()!.name}</span></span>
          <button onClick={() => window.dispatchEvent(new Event('mf:open-debt-sync'))} className="shrink-0 rounded-xl bg-emerald-300 text-[#05231A] text-[12.5px] font-extrabold px-3 py-2">Sincronizar</button>
        </motion.div>
      )}

      {/* ¿Ya lo pagaste? */}
      {overdue.map(s => (
        <motion.div key={s.bill.id} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
          className="bg-red-500/10 border border-red-500/30 rounded-2xl p-4">
          <p className="text-sm text-white flex items-start gap-2"><AlertCircle size={18} className="text-red-400 shrink-0 mt-0.5" />
            <span><strong>{s.bill.name}</strong> vencía el día {s.dueDate.getDate()}. ¿Ya lo pagaste?</span></p>
          <div className="flex gap-2 mt-3">
            <button onClick={() => startPay(s)} className="flex-1 bg-emerald-500 text-black font-bold py-2 rounded-xl text-sm">Sí, ya pagué</button>
            <button onClick={() => setAskedLater(prev => new Set(prev).add(s.bill.id))} className="flex-1 border border-white/20 text-white py-2 rounded-xl text-sm">Todavía no</button>
          </div>
        </motion.div>
      ))}

      {statuses.length === 0 ? (
        <div className="text-center py-10 bg-surface border border-dashed border-white/10 rounded-3xl">
          <CalendarDays className="mx-auto text-violet-400 mb-3" size={32} />
          <p className="text-white font-semibold">Agrega tu primer pago</p>
          <p className="text-slate-400 text-sm mt-1 px-6">Arriendo, servicios, tarjetas o créditos. Te avisamos antes de cada vencimiento.</p>
          <button onClick={() => { setEditing(null); setFormOpen(true); }} className="btn-primary mt-4 px-6">Agregar pago</button>
        </div>
      ) : (
        <>
          {upcoming.length > 0 && <section className="space-y-2"><h2 className="text-sm font-bold text-slate-300">Por pagar</h2>{upcoming.map((s, i) => row(s, i))}</section>}
          {overdue.length === 0 && visible.some(s => s.state === 'vencido') && (
            <section className="space-y-2"><h2 className="text-sm font-bold text-red-400">Vencidos</h2>{visible.filter(s => s.state === 'vencido').map((s, i) => row(s, i))}</section>
          )}
          {paid.length > 0 && <section className="space-y-2"><h2 className="text-sm font-bold text-emerald-400 flex items-center gap-1"><CheckCircle2 size={14} /> Pagados</h2>{paid.map((s, i) => row(s, i))}</section>}
        </>
      )}

      <AnimatePresence>{formOpen && <BillForm initial={editing} onSave={saveBill} onClose={() => { setFormOpen(false); setEditing(null); }} />}</AnimatePresence>

      <AnimatePresence>
        {paying && (
          <motion.div className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setPaying(null)}>
            <motion.div onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="pay-title"
              className="w-full max-w-md bg-surface border border-white/10 rounded-t-3xl sm:rounded-3xl p-5 pb-8" initial={{ y: 80 }} animate={{ y: 0 }} exit={{ y: 80 }}>
              <h2 id="pay-title" className="text-white text-lg font-bold">Registrar pago</h2>
              <p className="text-slate-400 text-sm mb-4">{paying.bill.name} · ¿cuánto pagaste{paying.statement ? ' de este extracto' : ' este mes'}?</p>
              {paying.statement && (
                <div className="flex gap-1.5 mb-2">
                  <button onClick={() => setPayAmount(dueAmount(paying))} className={`px-3 py-1.5 rounded-full text-xs font-bold ring-1 ${payAmount === dueAmount(paying) ? 'bg-emerald-400 text-black ring-emerald-400' : 'bg-white/[0.06] text-white ring-white/10'}`}>Total {formatCOP(dueAmount(paying))}</button>
                  {!!paying.statement.minimum && paying.statement.minimum > paying.statement.paid && <button onClick={() => setPayAmount(paying.statement!.minimum! - paying.statement!.paid)} className={`px-3 py-1.5 rounded-full text-xs font-bold ring-1 ${payAmount === paying.statement.minimum - paying.statement.paid ? 'bg-rose-400 text-black ring-rose-400' : 'bg-white/[0.06] text-white ring-white/10'}`}>Mínimo {formatCOP(paying.statement.minimum - paying.statement.paid)}</button>}
                </div>
              )}
              <MoneyInput value={payAmount} onChange={setPayAmount} prefix className="input-modern w-full text-lg" ariaLabel="Valor pagado" />
              <p className="text-[11px] text-slate-500 mt-2">{paying.statement ? `Del extracto con corte ${paying.cycle?.cut.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })} · paga antes del ${paying.dueDate.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}.` : `Si el valor cambió, escríbelo. La fecha de pago sigue siendo el día ${paying.bill.dueDay}.`}</p>
              {paying.bill.owner === 'compartido' && (
                <div className="mt-4">
                  <p className="text-xs text-slate-400 mb-1.5">¿Quién lo pagó?</p>
                  <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Quién pagó">
                    {(['yo', 'pareja'] as const).map(w => (
                      <button key={w} role="radio" aria-checked={paidBy === w} onClick={() => setPaidBy(w)}
                        className={`py-2.5 rounded-xl text-sm font-bold ring-1 ${paidBy === w ? 'bg-brand-lime text-brand-ink ring-brand-lime' : 'bg-white/[0.05] text-white ring-white/10'}`}>{ownerLabel(w)}</button>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex gap-2 mt-4">
                <button onClick={() => setPaying(null)} className="flex-1 py-3 rounded-xl border border-white/15 text-white">Cancelar</button>
                <button onClick={confirmPay} className="flex-1 btn-primary">Confirmar pago</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

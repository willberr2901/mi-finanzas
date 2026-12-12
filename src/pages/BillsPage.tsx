/**
 * ════════════════════════════════════════════════════════════════════
 * 🗓️ PANTALLA PAGOS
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
import BottomSheet from '../components/ui/BottomSheet';
import { usePageTour } from '../components/tour/Tour';
import { askConfirm } from '../components/ui/ConfirmDialog';

/** Ícono de cada pago en el calendario (tarjetas 💳, créditos 🏦, si no el de su categoría). */
const short = (n: number) => n >= 1e6 ? `$${(n / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 1 })} M` : n >= 1e3 ? `$${Math.round(n / 1e3)} mil` : formatCOP(n);
const billIcon = (s: BillStatus) => s.bill.kind === 'tarjeta' ? '💳' : s.bill.kind === 'deuda' ? '🏦' : (CATEGORY_LOOK[s.bill.category]?.[0] ?? '🗓️');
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
  const [menuFor, setMenuFor] = useState<BillStatus | null>(null);
  const [showCal, setShowCal] = useState(false);
  const [params, setParams] = useSearchParams();
  const [section, setSection] = useState<'mes' | 'tar' | 'cre' | 'hog'>(() => (params.get('extracto') || params.get('nuevo') === 'tarjeta' ? 'tar' : 'mes'));
  const [extractFor, setExtractFor] = useState<string | null>(params.get('extracto'));
  useEffect(() => { if (params.get('extracto')) { params.delete('extracto'); setParams(params, { replace: true }); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Desde Mis tarjetas: /pagos?nuevo=tarjeta abre el formulario con Tarjeta elegida
  const [newKind, setNewKind] = useState<Bill['kind'] | undefined>(undefined);
  useEffect(() => { if (params.get('nuevo') === 'tarjeta') { setNewKind('tarjeta'); setEditing(null); setFormOpen(true); params.delete('nuevo'); setParams(params, { replace: true }); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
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

  // ═══ SECCIÓN: Línea de tiempo (Fase 2): día a la izquierda, el pago a la derecha ═══
  const WD3 = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
  const row = (s: BillStatus, i: number, last: boolean) => {
    const soon = !s.paid && (s.state === 'hoy' || s.state === 'pronto');
    const late = !s.paid && s.state === 'vencido';
    return (
      <motion.div key={s.bill.id} layout initial={s.bill.id === justAdded ? { opacity: 0, scale: 0.85, y: -16 } : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={s.bill.id === justAdded ? { type: 'spring', damping: 12, stiffness: 200 } : { delay: i * 0.04 }} className="flex gap-3">
        <div className="w-11 flex flex-col items-center shrink-0">
          <span className={`w-11 h-[50px] rounded-[15px] flex flex-col items-center justify-center leading-none ${late ? 'bg-[#FF5A5F] text-[#FFFFFF]' : soon ? 'bg-[#FF8A3D] text-[#111216]' : s.paid ? 'bg-[#22C55E]/15 text-[#16A34A] [html:not(.light)_&]:text-[#4ADE80]' : 'bg-surface text-white'}`}>
            <span className="text-[9.5px] opacity-75">{WD3[s.dueDate.getDay()]}</span><span className="v3-head text-[17px] font-semibold mt-0.5">{s.dueDate.getDate()}</span>
          </span>
          {!last && <span className="flex-1 w-[2px] my-1 bg-black/[0.08] [html:not(.light)_&]:bg-white/[0.08]" aria-hidden="true" />}
        </div>
        <div className={`flex-1 min-w-0 mb-2.5 rounded-[18px] bg-surface px-3 py-2.5 flex items-center gap-2.5 shadow-[0_4px_14px_rgba(16,24,40,0.06)] ${s.bill.id === justAdded ? 'ring-2 ring-[#C6F432]' : ''}`}>
          <button onClick={() => setMenuFor(s)} aria-label={`Opciones de ${s.bill.name}`} className="flex items-center gap-2.5 flex-1 min-w-0 text-left">
            <span className="text-[20px] shrink-0" aria-hidden="true">{billIcon(s)}</span>
            <span className="min-w-0">
              <span className={`block text-[14px] font-semibold text-white truncate ${s.paid ? 'line-through opacity-60' : ''}`}>{s.bill.name}{s.bill.last4 ? ` ·· ${s.bill.last4}` : ''}</span>
              <span className={`block text-[11.5px] truncate ${late ? 'text-[#FF5A5F]' : soon ? 'text-[#FF8A3D]' : s.paid ? 'text-[#16A34A] [html:not(.light)_&]:text-[#4ADE80]' : 'text-slate-400'}`}>{s.paid ? `Pagado${s.payment?.paidByName ? ` por ${s.payment.paidByName}` : ''}` : describeDue(s)}{s.bill.owner === 'compartido' ? ' · compartido' : s.bill.owner === 'pareja' ? ` · ${ownerLabel('pareja')}` : ''}{s.bill.kind === 'deuda' && s.bill.totalInstallments ? ` · cuota ${(s.bill.paidInstallments ?? 0) + (s.paid ? 0 : 1)}/${s.bill.totalInstallments}` : ''}</span>
            </span>
          </button>
          <span className="flex flex-col items-end gap-1 shrink-0">
            <span className="text-white font-bold text-[14px]">{s.needsStatement ? '—' : formatCOP(s.paid ? (s.statement?.paid ?? s.payment?.amount ?? s.bill.amount) : dueAmount(s))}</span>
            {s.paid ? <span className="text-[11px] font-semibold text-[#16A34A] [html:not(.light)_&]:text-[#4ADE80]">✓ Pagado</span>
              : s.needsStatement ? <button onClick={() => { setSection(s.bill.kind === 'deuda' ? 'cre' : 'tar'); setExtractFor(s.bill.id + ':' + Date.now()); }} className="h-6 px-2.5 rounded-full text-[11px] font-bold bg-[#8B6CFF] text-[#FFFFFF]">Extracto</button>
              : <button onClick={() => startPay(s)} className="h-6 px-3 rounded-full text-[11.5px] font-bold bg-[#C6F432] text-[#111216]">Pagar</button>}
          </span>
        </div>
      </motion.div>
    );
  };
  const timeline = (list: BillStatus[]) => [...list].sort((x, y) => x.dueDate.getTime() - y.dueDate.getTime()).map((x, i, arr) => row(x, i, i === arr.length - 1));
  const next = upcoming.slice().sort((x, y) => x.dueDate.getTime() - y.dueDate.getTime())[0];
  const cards = statuses.filter(x => x.bill.kind === 'tarjeta');
  const credits = statuses.filter(x => x.bill.kind === 'deuda');
  const sharedList = statuses.filter(x => x.bill.owner === 'compartido');
  const OWN = ['todos', 'yo', 'pareja', 'compartido'] as const;
  const TILES = [
    { id: 'mes', label: 'Este mes', sub: total - paidTotal > 0 ? `faltan ${short(total - paidTotal)}` : statuses.length ? 'todo pagado' : 'sin pagos', emoji: '🗓️', col: '#C6F432', fg: '#111216' },
    { id: 'tar', label: 'Tarjetas', sub: cards.length ? `${cards.length} tarjeta${cards.length === 1 ? '' : 's'}` : 'agrega una', emoji: '💳', col: '#8B6CFF', fg: '#FFFFFF' },
    { id: 'cre', label: 'Créditos', sub: credits.length ? `${credits.length} en cuotas` : 'sin créditos', emoji: '🏦', col: '#2F6BFF', fg: '#FFFFFF' },
    { id: 'hog', label: 'Cuentas claras', sub: sharedList.length ? `${sharedList.length} compartidos` : 'nada compartido', emoji: '⚖️', col: '#FF8A3D', fg: '#111216' },
  ] as const;

  return (
    <div className="space-y-3 pb-32">
      <ModuleHeader module="pagos" subtitle={`${MONTHS[month]} ${year}`} />

      {/* 4 mosaicos, como en Finanzas */}
      <div role="tablist" aria-label="Partes de Pagos" className="-mt-2 grid grid-cols-4 gap-2">
        {TILES.map(t => {
          const on = section === t.id;
          return (
            <motion.button key={t.id} role="tab" aria-selected={on} whileTap={{ scale: 0.95 }} onClick={() => setSection(t.id)}
              className={`h-[86px] rounded-[20px] p-2.5 flex flex-col justify-between text-left ${on ? '' : 'bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)]'}`}
              style={on ? { background: t.col, color: t.fg, boxShadow: `0 10px 22px ${t.col}40` } : undefined}>
              <span className="w-8 h-8 rounded-full flex items-center justify-center text-[15px]" style={{ background: on ? (t.fg === '#111216' ? 'rgba(17,18,22,0.12)' : 'rgba(255,255,255,0.2)') : `${t.col}26` }} aria-hidden="true">{t.emoji}</span>
              <span className="min-w-0 w-full"><span className={`block text-[11.5px] font-bold leading-[14px] truncate ${on ? '' : 'text-white'}`}>{t.label}</span><span className={`block text-[10px] truncate ${on ? 'opacity-80' : 'text-slate-400'}`}>{t.sub}</span></span>
            </motion.button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
      <motion.div key={section} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }} className="space-y-3">

      {/* ═══════════ ESTE MES ═══════════ */}
      {section === 'mes' && <>
        <div className="theme-dark rounded-[28px] bg-[#111216] [html:not(.light)_&]:bg-black [html:not(.light)_&]:ring-1 [html:not(.light)_&]:ring-[#262A35] p-4 text-[#FFFFFF]">
          <div className="flex items-center gap-3.5">
            <div className="relative w-[78px] h-[78px] shrink-0">
              <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle cx="40" cy="40" r="34" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="8" />
                <motion.circle cx="40" cy="40" r="34" fill="none" stroke="#C6F432" strokeWidth="8" strokeLinecap="round" strokeDasharray={213.6} initial={{ strokeDashoffset: 213.6 }} animate={{ strokeDashoffset: 213.6 * (1 - pct / 100) }} transition={{ duration: 1.1 }} />
              </svg>
              <span className="absolute inset-0 flex flex-col items-center justify-center leading-tight"><b className="text-[16px]">{paid.length}/{visible.length}</b><span className="text-[9.5px] text-[#A1A6B4]">pagados</span></span>
            </div>
            <div className="min-w-0">
              <p className="text-[12.5px] text-[#A1A6B4]">{total - paidTotal > 0 ? `Te falta pagar en ${MONTHS[month].toLowerCase()}` : `Pagos de ${MONTHS[month].toLowerCase()}`}</p>
              <p className="v3-head text-[28px] font-semibold leading-tight truncate">{formatCOP(Math.max(0, total - paidTotal))}</p>
              <p className="text-[11.5px] text-[#A1A6B4]">Pagaste <b className="text-[#C6F432]">{formatCOP(paidTotal)}</b> de {formatCOP(total)}</p>
            </div>
          </div>
          {next && !next.needsStatement ? (
            <div className="mt-3 h-[50px] rounded-full bg-[#C6F432] text-[#111216] flex items-center pl-4 pr-1.5 gap-2">
              <span className="flex-1 min-w-0 text-[13px] font-bold truncate">Próximo: {next.bill.name} · {describeDue(next).toLowerCase()}</span>
              <button onClick={() => startPay(next)} className="h-[38px] px-3.5 rounded-full bg-[#111216] text-[#C6F432] text-[12.5px] font-bold shrink-0">Pagar {short(dueAmount(next))}</button>
            </div>
          ) : statuses.length > 0 && !upcoming.length ? <p className="mt-3 text-[13px] font-semibold text-[#C6F432]">🎉 Todo pagado este mes</p> : null}
        </div>

      {/* ¿Ya lo pagaste? */}
      {overdue.map(s => (
        <motion.div key={s.bill.id} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="rounded-[22px] bg-[#FF5A5F]/10 ring-1 ring-[#FF5A5F]/30 p-4">
          <p className="text-[14px] text-white flex items-start gap-2"><AlertCircle size={18} className="text-[#FF5A5F] shrink-0 mt-0.5" />
            <span><strong>{s.bill.name}</strong> vencía el día {s.dueDate.getDate()}. ¿Ya lo pagaste?</span></p>
          <div className="flex gap-2 mt-3">
            <button onClick={() => startPay(s)} className="flex-1 h-10 rounded-full bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216] font-semibold text-[13.5px]">Sí, ya pagué</button>
            <button onClick={() => setAskedLater(prev => new Set(prev).add(s.bill.id))} className="flex-1 h-10 rounded-full ring-1 ring-black/10 [html:not(.light)_&]:ring-white/20 text-white text-[13.5px]">Todavía no</button>
          </div>
        </motion.div>
      ))}


        <div className="flex items-center justify-between pt-1">
          <h2 className="v3-head text-[16px] font-semibold text-white">Tu mes, día por día</h2>
          <div className="flex gap-2">
            <button onClick={() => setShowCal(v => !v)} aria-expanded={showCal} aria-label="Calendario del mes" className={`w-9 h-9 rounded-full flex items-center justify-center ${showCal ? 'bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216]' : 'bg-surface text-white'}`}><CalendarDays size={16} /></button>
            <button onClick={() => setOwner(o => OWN[(OWN.indexOf(o) + 1) % OWN.length])} className={`h-9 px-3 rounded-full text-[12px] font-semibold ${owner !== 'todos' ? 'bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216]' : 'bg-surface text-white'}`}>De: {owner === 'todos' ? 'Todos' : ownerLabel(owner)} ▾</button>
          </div>
        </div>
      <AnimatePresence initial={false}>
        {showCal && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
      {/* Calendario */}
      <div data-tour="bills-calendar" className="rounded-[26px] bg-surface p-4 shadow-[0_4px_14px_rgba(16,24,40,0.06)]">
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
                className={`aspect-square rounded-xl flex flex-col items-center justify-center text-sm transition-all ${sel ? 'bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216] font-bold scale-105' : isToday ? 'bg-black/[0.06] [html:not(.light)_&]:bg-white/10 text-white font-bold' : 'text-white'}`}>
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
              <div className="pt-3 mt-3 border-t border-black/[0.06] [html:not(.light)_&]:border-white/[0.07]">
                <p className="text-xs text-slate-400">Día {selectedDay}</p>
                {dayList.length ? dayList.map((s, i) => row(s, i, i === dayList.length - 1)) : <p className="text-sm text-slate-500">Sin pagos este día.</p>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

        </motion.div>}
      </AnimatePresence>


        {visible.length ? <div data-tour="bills-calendar">{timeline(visible)}</div> : (
          <div className="text-center py-8 px-5 rounded-[26px] bg-surface">
            <CalendarDays className="mx-auto text-[#2F6BFF] mb-3" size={32} />
            <p className="text-white font-semibold">{statuses.length ? 'Nada con ese filtro' : 'Agrega tu primer pago'}</p>
            <p className="text-slate-400 text-[13px] mt-1">{statuses.length ? 'Toca "De:" para ver los de todos.' : 'Arriendo, servicios, tarjetas o créditos. Te avisamos antes de cada vencimiento.'}</p>
          </div>
        )}
        {statuses.length > 0 && (
          <button data-tour="bills-export" onClick={exportAll} className="w-full flex items-center gap-3 p-3.5 rounded-[20px] bg-surface text-left shadow-[0_4px_14px_rgba(16,24,40,0.06)]">
            <CalendarDays size={20} className="text-[#FF8A3D] shrink-0" />
            <span className="flex-1"><span className="block text-white text-[13.5px] font-semibold">Ponerlos en el calendario del celular</span><span className="block text-[11.5px] text-slate-400">Te avisa un día antes y el mismo día, aunque no abras la app.</span></span>
          </button>
        )}
      </>}

      {/* ═══════════ TARJETAS ═══════════ */}
      {section === 'tar' && <>
        {cards.length ? <>
          <DebtWallet statuses={cards} ownerFilter="todos" onPay={startPay} onEdit={b => { db.bills.get(b.id).then(x => { setEditing(x ?? b); setFormOpen(true); }); }} onDelete={removeBill}
            openExtractFor={extractFor?.split(':')[0] ?? null} onChanged={() => { setExtractFor(null); reload(); }} />
          <Link to="/tarjetas" className="w-full h-12 rounded-full bg-surface text-white text-[13.5px] font-semibold flex items-center justify-center gap-1.5 shadow-[0_4px_14px_rgba(16,24,40,0.06)]"><CreditCard size={16} />Ver mis tarjetas apiladas</Link>
        </> : (
          <div className="rounded-[26px] bg-surface p-5 text-center">
            <p className="text-[28px]" aria-hidden="true">💳</p>
            <p className="text-white font-semibold mt-1">Aún no tienes tarjetas</p>
            <p className="text-slate-400 text-[13px] mt-1">Agrégala con su día de corte y te pregunto cuánto llegó el extracto cada mes.</p>
          </div>
        )}
      </>}

      {/* ═══════════ CRÉDITOS ═══════════ */}
      {section === 'cre' && <>
        {credits.length ? credits.map(c => {
          const tot = c.bill.totalInstallments ?? 0, done = c.bill.paidInstallments ?? 0;
          const endD = new Date(c.dueDate); endD.setMonth(endD.getMonth() + Math.max(0, tot - done - (c.paid ? 0 : 1)));
          return (
            <div key={c.bill.id} className="rounded-[24px] bg-surface p-4 shadow-[0_4px_14px_rgba(16,24,40,0.06)]">
              <button onClick={() => setMenuFor(c)} className="w-full flex items-center gap-2.5 text-left">
                <span className="text-[22px]" aria-hidden="true">🏦</span>
                <span className="flex-1 min-w-0"><b className="block text-[14.5px] text-white truncate">{c.bill.name}</b><span className="block text-[11.5px] text-slate-400">Cuota {Math.min(tot, done + (c.paid ? 0 : 1))} de {tot} · día {c.bill.dueDay}</span></span>
                <b className="text-[14.5px] text-white">{formatCOP(c.bill.amount)}</b>
              </button>
              {tot > 0 && <div className="mt-3 flex gap-[3px]" aria-label={`${done} de ${tot} cuotas pagadas`}>{Array.from({ length: Math.min(tot, 60) }, (_, i) => <span key={i} className={`flex-1 h-2 rounded-full ${i < done ? 'bg-[#2F6BFF]' : i === done && !c.paid ? 'bg-[#C6F432]' : 'bg-black/[0.08] [html:not(.light)_&]:bg-white/10'}`} />)}</div>}
              <div className="mt-2 flex items-center justify-between">
                <span className="text-[11.5px] text-slate-400">{tot - done > 0 ? `Te faltan ${tot - done} cuotas · terminas en ${MONTHS[endD.getMonth()].toLowerCase()} ${endD.getFullYear()}` : '¡Crédito pagado!'}</span>
                {!c.paid && <button onClick={() => startPay(c)} className="h-7 px-3 rounded-full text-[12px] font-bold bg-[#C6F432] text-[#111216]">Pagar</button>}
              </div>
            </div>
          );
        }) : (
          <div className="rounded-[26px] bg-surface p-5 text-center">
            <p className="text-[28px]" aria-hidden="true">🏦</p>
            <p className="text-white font-semibold mt-1">Sin créditos en cuotas</p>
            <p className="text-slate-400 text-[13px] mt-1">Si tienes uno, agrégalo y verás cuántas cuotas llevas y cuándo terminas.</p>
          </div>
        )}
        {credits.some(c => c.needsStatement) && <DebtWallet statuses={credits} ownerFilter="todos" onPay={startPay} onEdit={b => { db.bills.get(b.id).then(x => { setEditing(x ?? b); setFormOpen(true); }); }} onDelete={removeBill} openExtractFor={extractFor?.split(':')[0] ?? null} onChanged={() => { setExtractFor(null); reload(); }} />}
      </>}

      {/* ═══════════ CUENTAS CLARAS ═══════════ */}
      {section === 'hog' && <>
        {sharedList.length ? <>
          <SharedSettlementCard statuses={statuses} period={periodOf(refDate)} />
          <h2 className="v3-head text-[16px] font-semibold text-white pt-1">Quién pagó qué</h2>
          <div className="rounded-[22px] bg-surface px-3.5 shadow-[0_4px_14px_rgba(16,24,40,0.06)]">
            {sharedList.map((x, i) => {
              const by = x.paid ? (x.payment?.paidByName || (x.payment?.paidBy === 'pareja' ? ownerLabel('pareja') : ownerLabel('yo'))) : '';
              return (
                <button key={x.bill.id} onClick={() => setMenuFor(x)} className={`w-full min-h-[56px] py-2 flex items-center gap-2.5 text-left ${i ? 'border-t border-black/[0.06] [html:not(.light)_&]:border-white/[0.07]' : ''}`}>
                  <span className="text-[19px]" aria-hidden="true">{billIcon(x)}</span>
                  <span className="flex-1 min-w-0"><span className="block text-[14px] font-semibold text-white truncate">{x.bill.name}</span><span className="block text-[11.5px] text-slate-400 truncate">{x.paid ? `Pagó ${by}` : `Falta · ${describeDue(x).toLowerCase()}`}</span></span>
                  <b className="text-[14px] text-white">{formatCOP(x.payment?.amount ?? x.bill.amount)}</b>
                  <span className="w-7 h-7 rounded-full text-[12px] font-bold flex items-center justify-center shrink-0" style={x.paid ? (by === ownerLabel('pareja') ? { background: '#8B6CFF', color: '#FFFFFF' } : { background: '#C6F432', color: '#111216' }) : undefined}>{x.paid ? by.charAt(0).toUpperCase() : <span className="text-slate-400">?</span>}</span>
                </button>
              );
            })}
          </div>
        </> : (
          <div className="rounded-[26px] bg-surface p-5 text-center">
            <p className="text-[28px]" aria-hidden="true">⚖️</p>
            <p className="text-white font-semibold mt-1">Nada compartido todavía</p>
            <p className="text-slate-400 text-[13px] mt-1">Marca un pago como "Los dos" y aquí ves quién pagó qué y quién le debe a quién.</p>
          </div>
        )}
      {/* 🔄 Deudas del hogar: si alguien dijo "ahora no", aquí queda el botón para sincronizar */}
      {getHousehold() && !syncCardHidden() && (statuses.some(s => (s.bill.kind === 'deuda' || s.bill.kind === 'tarjeta') && !s.bill.shared) || incomingOffers(true).length > 0) && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="relative flex items-center gap-3 rounded-[24px] p-4 bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)]">
          <button onClick={() => { hideSyncCard(); reload(); }} aria-label="Ocultar" className="absolute top-2 right-2 p-1 text-slate-400"><X size={14} /></button>
          <span className="w-12 h-12 rounded-[16px] bg-emerald-300 flex items-center justify-center text-2xl shrink-0" aria-hidden="true">🔄</span>
          <span className="flex-1 min-w-0 pr-3"><span className="block text-white font-extrabold text-[15px]">{incomingOffers(true).length ? `${incomingOffers(true)[0].from} quiere compartir deudas` : 'Sincroniza tus deudas'}</span>
            <span className="block text-[12px] text-slate-400">Comparte cuotas y pagos con {getHousehold()!.name}</span></span>
          <button onClick={() => window.dispatchEvent(new Event('mf:open-debt-sync'))} className="shrink-0 rounded-full bg-[#C6F432] text-[#111216] text-[12.5px] font-semibold h-9 px-3.5">Sincronizar</button>
        </motion.div>
      )}

      </>}
      </motion.div>
      </AnimatePresence>

      {/* Un solo botón para agregar */}
      <div className="fixed left-4 right-4 bottom-[calc(env(safe-area-inset-bottom,0px)_+_18px)] max-w-md mx-auto z-30">
        <motion.button data-tour="bills-add" whileTap={{ scale: 0.97 }} onClick={() => { setEditing(null); setFormOpen(true); }}
          className="w-full h-14 rounded-full bg-[#C6F432] text-[#111216] text-[15px] font-bold flex items-center justify-center gap-2 shadow-[0_12px_26px_rgba(198,244,50,0.3)]">
          <Plus size={20} strokeWidth={2.8} /> Agregar pago o deuda
        </motion.button>
      </div>

      {/* Opciones de un pago */}
      <BottomSheet open={!!menuFor} onClose={() => setMenuFor(null)} title={menuFor?.bill.name ?? ''} subtitle={menuFor ? `${describeDue(menuFor)} · ${formatCOP(menuFor.bill.amount)}` : undefined}>
        {menuFor && (
          <div className="grid gap-2">
            {menuFor.paid
              ? <button onClick={() => { const m = menuFor; setMenuFor(null); undo(m); }} className="h-12 rounded-full ring-1 ring-black/10 [html:not(.light)_&]:ring-white/15 text-white font-semibold flex items-center justify-center gap-2"><Undo2 size={17} />Desmarcar como pagado</button>
              : <button onClick={() => { const m = menuFor; setMenuFor(null); startPay(m); }} className="h-12 rounded-full bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216] font-semibold flex items-center justify-center gap-2"><CheckCircle2 size={17} />Registrar pago</button>}
            <button onClick={() => { const m = menuFor; setMenuFor(null); db.bills.get(m.bill.id).then(x => { setEditing(x ?? m.bill); setFormOpen(true); }); }} className="h-12 rounded-full ring-1 ring-black/10 [html:not(.light)_&]:ring-white/15 text-white font-semibold flex items-center justify-center gap-2"><Pencil size={17} />Editar</button>
            <a href={googleCalendarLink(menuFor.bill)} target="_blank" rel="noopener noreferrer" className="h-12 rounded-full ring-1 ring-black/10 [html:not(.light)_&]:ring-white/15 text-white font-semibold flex items-center justify-center gap-2"><CalendarDays size={17} />Recordatorio en Google Calendar</a>
            <button onClick={() => { const m = menuFor; setMenuFor(null); removeBill(m.bill); }} className="h-12 rounded-full text-[#FF5A5F] font-semibold flex items-center justify-center gap-2"><Trash2 size={17} />Eliminar</button>
          </div>
        )}
      </BottomSheet>

      <AnimatePresence>{formOpen && <BillForm initial={editing} kind={newKind} onSave={saveBill} onClose={() => { setFormOpen(false); setEditing(null); setNewKind(undefined); }} />}</AnimatePresence>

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
                <button onClick={() => setPaying(null)} className="flex-1 h-12 rounded-full ring-1 ring-black/10 [html:not(.light)_&]:ring-white/15 text-white">Cancelar</button>
                <button onClick={confirmPay} className="flex-1 btn-primary">Confirmar pago</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

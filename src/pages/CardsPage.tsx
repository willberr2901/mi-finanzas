/**
 * ════════════════════════════════════════════════════════════════════
 * 💳 MIS TARJETAS (diseño V3 "Claro y fluido")
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: tus tarjetas de crédito apiladas, como en las imágenes que
 *   aprobó Gato. Adelante va una; la de atrás asoma arriba y al tocarla
 *   pasa adelante. Cada tarjeta muestra:
 *   • nombre, últimos 4 números (solo esos), cupo total,
 *   • fecha de corte y fecha límite de pago,
 *   • lo que toca pagar (del extracto si ya lo anotaste) y el pago mínimo.
 * Los datos salen de Pagos (tarjetas con fecha de corte); se agregan y se
 *   editan allá con "+ Agregar".
 * Dónde se ve: Inicio → tarjetas que asoman arriba del saldo; Menú → Mis tarjetas.
 * Todo queda en el celular.
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, CreditCard, Plus, CalendarClock, ChevronRight } from 'lucide-react';
import { loadBillStatuses, type BillStatus } from '../services/billsService';
import { formatCOP } from '../utils/format';
import { haptic } from '../utils/haptics';

const GRADS = [
  ['#A78BFF', '#6D4BFF', '#5136E0', '#FFFFFF'],
  ['#FFD98A', '#FFAE4D', '#FF8A3D', '#111216'],
  ['#7FE8FF', '#2F6BFF', '#1D4ED8', '#FFFFFF'],
  ['#E4FF8A', '#C6F432', '#9BD12A', '#111216'],
];
const look = (i: number) => GRADS[i % GRADS.length];
const bg = (g: string[]) => `linear-gradient(135deg, ${g[0]} 0%, ${g[1]} 60%, ${g[2]} 100%)`;
const fmtDate = (d?: Date | string) => {
  if (!d) return '—';
  const x = typeof d === 'string' ? new Date(d + 'T12:00') : d;
  return x.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }).replace('.', '');
};

export default function CardsPage() {
  const navigate = useNavigate();
  const [cards, setCards] = useState<BillStatus[] | null>(null);
  const [i, setI] = useState(0);

  useEffect(() => {
    const load = () => loadBillStatuses().then(st => setCards(st.filter(b => b.bill.kind === 'tarjeta' && b.bill.active !== false))).catch(() => setCards([]));
    load();
    window.addEventListener('mf:data-changed', load);
    return () => window.removeEventListener('mf:data-changed', load);
  }, []);

  const header = (
    <div className="flex items-center justify-between h-12">
      <button onClick={() => navigate(-1)} aria-label="Volver" className="w-11 h-11 rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] flex items-center justify-center text-white"><ArrowLeft size={20} /></button>
      <h1 className="v3-head text-[19px] font-semibold text-white">Mis tarjetas</h1>
      <Link to="/pagos" aria-label="Agregar tarjeta" className="w-11 h-11 rounded-full bg-[#2F6BFF] text-[#FFFFFF] flex items-center justify-center"><Plus size={20} strokeWidth={2.4} /></Link>
    </div>
  );

  if (!cards) return <div>{header}<div className="mt-5 h-[236px] rounded-[28px] mf-skeleton" /></div>;

  if (!cards.length) {
    return (
      <div>
        {header}
        <div className="mt-5 relative h-[220px]">
          <div className="absolute left-4 right-4 top-0 h-14 rounded-t-[24px]" style={{ background: bg(look(1)) }} />
          <div className="absolute inset-x-0 top-8 bottom-0 rounded-[28px] p-5 text-[#FFFFFF] flex flex-col justify-end" style={{ background: bg(look(0)) }}>
            <CreditCard size={28} aria-hidden="true" />
            <p className="v3-head mt-2 text-[20px] font-semibold">Aún no tienes tarjetas</p>
            <p className="text-[13px] opacity-90">Agrégalas en Pagos con su fecha de corte y aquí verás cupo, corte y pago.</p>
          </div>
        </div>
        <Link to="/pagos" className="mt-5 h-[52px] rounded-full bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216] text-[15px] font-semibold flex items-center justify-center gap-2"><Plus size={18} />Agregar mi tarjeta</Link>
      </div>
    );
  }

  const k = i % cards.length;
  const c = cards[k], back = cards.length > 1 ? cards[(k + 1) % cards.length] : null;
  const g = look(k), gb = look((k + 1) % cards.length);
  const st = c.statement;
  const toPay = st ? Math.max(0, st.total - st.paid) : c.payment ? 0 : c.bill.amount;
  const minimum = st?.minimum;
  const due = st?.dueDate ?? c.dueDate;
  const daysLeft = c.cycle?.daysToDue ?? c.daysLeft;
  const swap = () => { haptic('light'); setI(x => x + 1); };

  return (
    <div>
      {header}

      {/* ═══ SECCIÓN: Tarjetas apiladas ═══ */}
      <div className="relative mt-4 h-[236px]">
        {back && (
          <button onClick={swap} aria-label={`Ver ${back.bill.name}`} className="absolute left-4 right-4 top-0 h-[60px] px-[18px] pt-2.5 rounded-t-[24px] flex justify-between items-start text-[12.5px] font-semibold"
            style={{ background: bg(gb), color: gb[3] }}>
            <span className="flex items-center gap-1.5"><CreditCard size={15} aria-hidden="true" />{back.bill.name}</span><span>{back.bill.last4 ? `•••• ${back.bill.last4}` : ''}</span>
          </button>
        )}
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={c.bill.id} initial={{ y: -30, opacity: 0, scale: 0.96 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', damping: 24, stiffness: 260 }}
            className="absolute inset-x-0 top-9 h-[200px] rounded-[28px] px-5 py-[18px] shadow-[0_16px_30px_rgba(80,54,224,0.22)]" style={{ background: bg(g), color: g[3] }}>
            <div className="flex justify-between items-center">
              <span className="flex items-center gap-2 text-[13px] font-semibold min-w-0"><span aria-hidden="true" className="w-[34px] h-[26px] rounded-[7px] shrink-0 bg-gradient-to-br from-[#F7E7A8] to-[#CDAF55] ring-1 ring-black/15" /><span className="truncate">{c.bill.name}</span></span>
              <span className="text-[14px] tracking-wider font-semibold shrink-0">{c.bill.last4 ? `•••• ${c.bill.last4}` : ''}</span>
            </div>
            <p className="mt-[18px] text-[12.5px] opacity-85">{c.bill.creditLimit ? 'Cupo total' : 'Este mes pagas'}</p>
            <p className="v3-head text-[30px] font-semibold tracking-tight">{formatCOP(c.bill.creditLimit || toPay)}</p>
            <div className="flex gap-6 mt-3 text-[12px]">
              <span><span className="block opacity-80">Corte</span><b className="text-[14px]">{c.cycle ? fmtDate(c.cycle.cut) : c.bill.cutDay ? `día ${c.bill.cutDay}` : '—'}</b></span>
              <span><span className="block opacity-80">Pagar antes del</span><b className="text-[14px]">{fmtDate(due)}</b></span>
            </div>
            <span className="absolute -right-1.5 -bottom-1.5 p-1.5 rounded-[30px_0_30px_0] bg-appbg">
              <Link to="/pagos" className="h-11 pl-1.5 pr-4 rounded-full bg-[#111216] text-[#FFFFFF] text-[13.5px] font-semibold flex items-center gap-2"><span className="w-8 h-8 rounded-full bg-[#FFFFFF] text-[#111216] flex items-center justify-center"><Plus size={16} strokeWidth={2.6} /></span>Agregar</Link>
            </span>
          </motion.div>
        </AnimatePresence>
      </div>
      {cards.length > 1 && (
        <div className="mt-3 flex justify-center gap-1.5" aria-hidden="true">
          {cards.map((x, n) => <span key={x.bill.id} className={`h-2 rounded-full transition-all ${n === k ? 'w-[22px] bg-white' : 'w-2 bg-slate-600'}`} />)}
        </div>
      )}

      {/* ═══ SECCIÓN: Lo que toca pagar ═══ */}
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <div className="card3d rounded-[20px] px-3.5 py-3">
          <p className="text-[11.5px] text-slate-400">{st ? 'Por pagar del extracto' : 'Este mes pagas'}</p>
          <p className="v3-head text-[17px] font-semibold text-white">{c.paid ? 'Pagada ✓' : formatCOP(toPay)}</p>
          {minimum ? <p className="text-[11.5px] text-slate-400">Mínimo {formatCOP(minimum)}</p> : null}
        </div>
        <div className="card3d rounded-[20px] px-3.5 py-3">
          <p className="text-[11.5px] text-slate-400">Fecha límite</p>
          <p className="v3-head text-[17px] font-semibold text-white">{fmtDate(due)}</p>
          {!c.paid && <p className={`text-[11.5px] font-semibold ${daysLeft <= 3 ? 'text-[#FF5A5F]' : 'text-slate-400'}`}>{daysLeft < 0 ? `Vencida hace ${-daysLeft} días` : daysLeft === 0 ? 'Vence hoy' : `Vence en ${daysLeft} día${daysLeft === 1 ? '' : 's'}`}</p>}
        </div>
      </div>
      {c.needsStatement && (
        <Link to={`/pagos?extracto=${c.bill.id}`} className="mt-2.5 card3d rounded-[20px] px-3.5 py-3 flex items-center gap-3">
          <span className="w-9 h-9 rounded-xl bg-[#8B6CFF] text-[#FFFFFF] flex items-center justify-center"><CalendarClock size={18} /></span>
          <span className="flex-1 text-[13px] text-white"><b>Llegó el extracto.</b> Anota cuánto llegó para calcular el pago.</span>
          <ChevronRight size={18} className="text-slate-500" />
        </Link>
      )}

      {/* ═══ SECCIÓN: Todas tus tarjetas ═══ */}
      <p className="v3-head mt-5 mb-2 text-[16px] font-semibold text-white">Todas tus tarjetas</p>
      <div className="card3d rounded-[22px] px-3.5">
        {cards.map((x, n) => {
          const gx = look(n);
          return (
            <button key={x.bill.id} onClick={() => { haptic('light'); setI(n); }} aria-pressed={n === k}
              className={`w-full h-14 flex items-center gap-3 text-left ${n < cards.length - 1 ? 'border-b border-black/[0.06] [html:not(.light)_&]:border-white/[0.08]' : ''}`}>
              <span className="w-10 h-7 rounded-md shrink-0" style={{ background: bg(gx) }} aria-hidden="true" />
              <span className="flex-1 min-w-0"><span className="block text-[14px] font-semibold text-white truncate">{x.bill.name}</span><span className="block text-[12px] text-slate-400">{x.bill.last4 ? `•••• ${x.bill.last4} · ` : ''}pago el {x.bill.dueDay}</span></span>
              <span className="text-[13.5px] font-bold text-white">{x.paid ? '✓' : formatCOP(x.statement ? Math.max(0, x.statement.total - x.statement.paid) : x.bill.amount)}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-[11.5px] text-slate-400 text-center">Solo guardamos los últimos 4 números. Nunca te pedimos la tarjeta completa.</p>
    </div>
  );
}

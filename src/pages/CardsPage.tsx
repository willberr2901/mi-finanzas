/**
 * ════════════════════════════════════════════════════════════════════
 * 💳 MIS TARJETAS (Fase 5)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace:
 *   • La tarjeta grande, del tamaño de una real, con el nombre que le pusiste
 *     y el color que elegiste para tu banco (se elige al agregarla en Pagos).
 *   • Cuánto debes, el cupo usado y lo disponible (si pusiste el cupo).
 *   • Las otras tarjetas abajo para cambiar con un toque.
 *   • "En qué la usaste": por categoría, con las compras que anotaste con esa
 *     tarjeta desde el último corte (Registrar → "Pagado con").
 *   • Corte y fecha de pago con el mínimo, y Kai te dice cuánto pagar.
 *   • Cada compra con fecha, categoría y en qué cuota va (Todo · Este corte · En cuotas).
 * Solo se guardan los últimos 4 números. Todo queda en el celular.
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Plus, CalendarClock, ChevronRight } from 'lucide-react';
import { loadBillStatuses, type BillStatus } from '../services/billsService';
import { cardBackground, colorOf } from '../services/cardCycle';
import { db, type Transaction } from '../utils/database';
import Kai from '../components/assistant/Kai';
import { formatCOP } from '../utils/format';
import { haptic } from '../utils/haptics';

const fmtDate = (d?: Date | string) => {
  if (!d) return '—';
  const x = typeof d === 'string' ? new Date(d + 'T12:00') : d;
  return x.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }).replace('.', '');
};
const iso = (d: Date) => d.toLocaleDateString('en-CA');
const EMOJI: Record<string, string> = { Mercado: '🛒', Transporte: '🚌', Servicios: '💡', Alimentación: '🍽️', Entretenimiento: '🎉', Salud: '💊', Hogar: '🏠', Arriendo: '🔑', Deudas: '💳', Educación: '📚', Otros: '✍️' };
const COLS = ['#C6F432', '#2F6BFF', '#FF8A3D', '#8B6CFF', '#F472B6', '#22D3EE'];
/** Cuota en la que va una compra: 1 el mes de la compra, sube cada mes. */
const cuotaOf = (t: Transaction) => {
  const n = t.installments ?? 1; if (n <= 1) return null;
  const d = new Date(t.date + 'T12:00'), now = new Date();
  const k = Math.min(n, (now.getFullYear() - d.getFullYear()) * 12 + now.getMonth() - d.getMonth() + 1);
  return { k, n };
};
const addCompra = (cardId: string) => window.dispatchEvent(new CustomEvent('mf:quick-add', { detail: { mode: 'expense', cardId } }));

export default function CardsPage() {
  const navigate = useNavigate();
  const [cards, setCards] = useState<BillStatus[] | null>(null);
  const [tx, setTx] = useState<Transaction[]>([]);
  const [i, setI] = useState(0);
  const [filter, setFilter] = useState<'todo' | 'corte' | 'cuotas'>('todo');

  useEffect(() => {
    const load = () => {
      loadBillStatuses().then(st => setCards(st.filter(b => b.bill.kind === 'tarjeta' && b.bill.active !== false))).catch(() => setCards([]));
      db.transactions.toArray().then(all => setTx(all.filter(t => t.cardId))).catch(() => setTx([]));
    };
    load();
    window.addEventListener('mf:data-changed', load);
    return () => window.removeEventListener('mf:data-changed', load);
  }, []);

  const header = (right?: React.ReactNode) => (
    <div className="flex items-center gap-2.5 h-12">
      <button onClick={() => navigate(-1)} aria-label="Volver" className="w-11 h-11 rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] flex items-center justify-center text-white shrink-0"><ArrowLeft size={20} /></button>
      <div className="flex-1 min-w-0"><h1 className="v3-head text-[22px] font-semibold text-white leading-[26px]">Mis tarjetas</h1><p className="text-[12.5px] text-slate-400 truncate">{cards && cards.length ? `${cards.length} ${cards.length === 1 ? 'tarjeta' : 'tarjetas'}` : 'Cupo, corte y pago en un vistazo'}</p></div>
      {right}
    </div>
  );

  const k = cards && cards.length ? i % cards.length : 0;
  const c = cards && cards.length ? cards[k] : null;
  const mine = useMemo(() => (c ? tx.filter(t => t.cardId === c.bill.id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt) : []), [tx, c]);

  if (!cards) return <div>{header()}<div className="mt-5 aspect-[1.586] rounded-[24px] mf-skeleton" /></div>;

  // ── Sin tarjetas: ejemplo y 3 pasos, un solo botón
  if (!c) {
    return (
      <div className="pb-28">
        {header()}
        <div className="relative mt-4 pt-3">
          <div className="absolute left-5 right-5 top-0 h-24 rounded-[24px] opacity-40" style={{ background: 'linear-gradient(135deg,#FFD98A,#FF8A3D)' }} />
          <div className="relative aspect-[1.586] rounded-[24px] p-[18px] text-[#FFFFFF] flex flex-col justify-between overflow-hidden" style={{ background: 'linear-gradient(135deg,#A78BFF,#6D4BFF 55%,#5136E0)' }}>
            <div className="flex justify-between items-start"><span className="text-[12px] opacity-80">Así se verá tu tarjeta</span><span className="h-[22px] px-2 rounded-full bg-[#FFFFFF]/20 text-[10.5px] font-bold flex items-center">EJEMPLO</span></div>
            <div><p className="v3-head text-[26px] font-semibold leading-none">$1.240.000</p><p className="text-[11px] opacity-80 mt-1">disponible de $2.000.000</p>
              <div className="h-[7px] rounded-full bg-[#FFFFFF]/25 mt-2"><div className="h-full w-[38%] rounded-full bg-[#FFFFFF]" /></div>
              <div className="flex justify-between mt-2.5 text-[11.5px]"><span>Corte <b>día 15</b></span><span>Pagas <b>día 30</b></span><span>•••• 1234</span></div></div>
          </div>
        </div>
        <div className="mt-4 rounded-[24px] bg-surface p-4 shadow-[0_4px_14px_rgba(16,24,40,0.06)]">
          <p className="text-[14.5px] font-bold text-white">Agrégala en 3 pasos</p>
          {[['Nombre y últimos 4 números', 'Solo los 4 últimos, nunca el número completo'], ['Cupo, día de corte y de pago', 'Así te aviso antes de que venza'], ['El color de tu banco', 'Para reconocerla de un vistazo']].map(([t, s], n) => (
            <div key={t} className="flex items-center gap-3 mt-3"><span className="w-[30px] h-[30px] rounded-full bg-[#8B6CFF]/20 text-[#8B6CFF] [html:not(.light)_&]:text-[#B9A6FF] v3-head text-[13px] font-bold flex items-center justify-center shrink-0">{n + 1}</span><span><span className="block text-[13.5px] font-semibold text-white">{t}</span><span className="block text-[11.5px] text-slate-400">{s}</span></span></div>
          ))}
        </div>
        <div className="mt-2.5 rounded-[22px] bg-surface p-3 flex items-center gap-3 shadow-[0_4px_14px_rgba(16,24,40,0.06)]"><Kai size={40} mood="feliz" still /><p className="flex-1 text-[12.5px] leading-[17px] text-white">Con tu tarjeta aquí te digo cuánto pagar para no generar intereses.</p></div>
        <div className="fixed left-4 right-4 bottom-[calc(env(safe-area-inset-bottom,0px)_+_18px)] max-w-md mx-auto z-30">
          <Link to="/pagos?nuevo=tarjeta" className="w-full h-14 rounded-full bg-[#C6F432] text-[#111216] text-[15px] font-bold flex items-center justify-center gap-2 shadow-[0_12px_26px_rgba(198,244,50,0.3)]"><Plus size={20} strokeWidth={2.8} /> Agregar mi tarjeta</Link>
        </div>
      </div>
    );
  }

  const st = c.statement;
  const cycleStart = c.cycle ? iso(c.cycle.cut) : '';
  const sinceCut = mine.filter(t => !cycleStart || t.date > cycleStart);
  const spentSinceCut = sinceCut.reduce((a, t) => a + t.amount / Math.max(1, t.installments ?? 1), 0);
  const toPay = st ? Math.max(0, st.total - st.paid) : c.payment ? 0 : c.bill.amount;
  const owe = st ? Math.max(0, st.total - st.paid) + spentSinceCut : spentSinceCut || toPay;
  const limit = c.bill.creditLimit ?? 0;
  const pct = limit ? Math.min(100, Math.round((owe / limit) * 100)) : 0;
  const minimum = st?.minimum;
  const due = st?.dueDate ?? c.dueDate;
  const daysLeft = c.cycle?.daysToDue ?? c.daysLeft;
  const daysToCut = c.cycle ? Math.max(0, Math.round((c.cycle.nextCut.getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000)) : null;
  const byCat = Object.entries(sinceCut.reduce<Record<string, number>>((m, t) => { m[t.category] = (m[t.category] ?? 0) + t.amount; return m; }, {})).sort((a, b) => b[1] - a[1]);
  const catTotal = byCat.reduce((a, [, v]) => a + v, 0);
  const shown = filter === 'corte' ? sinceCut : filter === 'cuotas' ? mine.filter(t => (t.installments ?? 1) > 1) : mine;
  const [ca] = colorOf(c.bill);

  return (
    <div className="pb-28">
      {header(<Link to="/pagos?nuevo=tarjeta" aria-label="Agregar tarjeta" className="w-11 h-11 rounded-full bg-[#C6F432] text-[#111216] flex items-center justify-center shrink-0"><Plus size={20} strokeWidth={2.6} /></Link>)}

      {/* Tarjeta grande */}
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div key={c.bill.id} initial={{ y: 20, opacity: 0, scale: 0.97 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -20, opacity: 0 }}
          transition={{ type: 'spring', damping: 24, stiffness: 260 }}
          className="mt-4 relative aspect-[1.586] rounded-[24px] p-[18px] text-[#FFFFFF] flex flex-col justify-between overflow-hidden" style={{ background: cardBackground(c.bill), boxShadow: `0 18px 34px ${ca}55` }}>
          <div className="flex justify-between items-start gap-2">
            <span className="min-w-0"><span className="block text-[11px] font-bold tracking-[.08em] opacity-75">TARJETA DE CRÉDITO</span><b className="v3-head block text-[19px] truncate">{c.bill.name}</b></span>
            <span aria-hidden="true" className="w-[38px] h-[28px] rounded-[6px] shrink-0 bg-gradient-to-br from-[#F7E7A8] to-[#CDAF55] ring-1 ring-black/15" />
          </div>
          <div>
            <p className="text-[11px] opacity-85">{c.paid && !spentSinceCut ? 'Al día' : 'Debes'}</p>
            <p className="v3-head text-[28px] font-semibold leading-none">{formatCOP(owe)}</p>
            {limit > 0 && <div className="h-1.5 rounded-full bg-[#FFFFFF]/25 mt-2"><div className="h-full rounded-full bg-[#FFFFFF]" style={{ width: `${pct}%` }} /></div>}
            <div className="flex justify-between text-[10.5px] mt-1.5 opacity-90"><span>{limit ? `Disponible ${formatCOP(Math.max(0, limit - owe))}` : 'Pon el cupo en Pagos para ver lo disponible'}</span><span>{c.bill.last4 ? `•••• ${c.bill.last4}` : ''}</span></div>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Las otras tarjetas */}
      {cards.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4">
          {cards.map((x, n) => n !== k && (
            <button key={x.bill.id} onClick={() => { haptic('light'); setI(n); setFilter('todo'); }} className="shrink-0 w-[44%] h-[62px] rounded-[18px] px-3 py-2 text-left text-[#FFFFFF]" style={{ background: cardBackground(x.bill) }}>
              <b className="block text-[12.5px] truncate">{x.bill.name}</b><span className="v3-head text-[14px] font-semibold">{x.paid ? 'Al día ✓' : formatCOP(x.statement ? Math.max(0, x.statement.total - x.statement.paid) : x.bill.amount)}</span>
            </button>
          ))}
        </div>
      )}

      {/* En qué la usaste */}
      <div className="mt-3 rounded-[24px] bg-surface p-4 shadow-[0_4px_14px_rgba(16,24,40,0.06)]">
        <div className="flex justify-between items-baseline"><p className="text-[14px] font-bold text-white">En qué la usaste</p><span className="text-[12px] text-slate-400">{catTotal ? `${formatCOP(catTotal)} desde el corte` : 'desde el corte'}</span></div>
        {byCat.length ? (<>
          <div className="mt-2.5 h-3.5 rounded-full overflow-hidden flex">{byCat.map(([cat, v], n) => <span key={cat} style={{ width: `${(v / catTotal) * 100}%`, background: COLS[n % COLS.length] }} />)}</div>
          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">{byCat.slice(0, 6).map(([cat, v], n) => <span key={cat} className="flex justify-between text-[12px] text-white min-w-0"><span className="truncate"><span className="inline-block w-2 h-2 rounded-[2px] mr-1" style={{ background: COLS[n % COLS.length] }} />{EMOJI[cat] ?? '•'} {cat}</span><b className="shrink-0 ml-1">{formatCOP(v)}</b></span>)}</div>
        </>) : <p className="text-[12.5px] text-slate-400 mt-1.5">Cuando anotes un gasto, elige esta tarjeta en "Pagado con" y aquí verás en qué se fue.</p>}
      </div>

      {/* Corte y pago */}
      <div className="mt-2.5 grid grid-cols-2 gap-2.5">
        <div className="rounded-[20px] bg-surface px-3.5 py-3 shadow-[0_4px_14px_rgba(16,24,40,0.06)]">
          <p className="text-[11.5px] text-slate-400">Próximo corte</p>
          <p className="v3-head text-[17px] font-semibold text-white">{c.cycle ? fmtDate(c.cycle.nextCut) : c.bill.cutDay ? `día ${c.bill.cutDay}` : '—'}</p>
          {daysToCut != null && <p className={`text-[11.5px] font-semibold ${daysToCut <= 5 ? 'text-[#FF8A3D]' : 'text-slate-400'}`}>{daysToCut === 0 ? 'hoy' : `en ${daysToCut} ${daysToCut === 1 ? 'día' : 'días'}`}</p>}
        </div>
        <div className="rounded-[20px] bg-surface px-3.5 py-3 shadow-[0_4px_14px_rgba(16,24,40,0.06)]">
          <p className="text-[11.5px] text-slate-400">Pagas antes del</p>
          <p className="v3-head text-[17px] font-semibold text-white">{fmtDate(due)}</p>
          <p className={`text-[11.5px] font-semibold ${!c.paid && daysLeft <= 3 ? 'text-[#FF5A5F]' : 'text-slate-400'}`}>{c.paid ? 'Pagada ✓' : minimum ? `mínimo ${formatCOP(minimum)}` : daysLeft < 0 ? `vencida hace ${-daysLeft} días` : daysLeft === 0 ? 'vence hoy' : `en ${daysLeft} ${daysLeft === 1 ? 'día' : 'días'}`}</p>
        </div>
      </div>
      {!c.paid && toPay > 0 && (
        <div className="mt-2.5 rounded-[22px] bg-surface p-3 flex items-center gap-3 shadow-[0_4px_14px_rgba(16,24,40,0.06)]"><Kai size={38} mood="feliz" still /><p className="flex-1 text-[12.5px] leading-[17px] text-white">Paga <b className="text-[#5A7A00] [html:not(.light)_&]:text-[#C6F432]">{formatCOP(toPay)}</b> antes del {fmtDate(due)} y no te cobran intereses.</p></div>
      )}
      {c.needsStatement && (
        <Link to={`/pagos?extracto=${c.bill.id}`} className="mt-2.5 rounded-[20px] bg-surface px-3.5 py-3 flex items-center gap-3 shadow-[0_4px_14px_rgba(16,24,40,0.06)]">
          <span className="w-9 h-9 rounded-xl bg-[#8B6CFF] text-[#FFFFFF] flex items-center justify-center"><CalendarClock size={18} /></span>
          <span className="flex-1 text-[13px] text-white"><b>Llegó el extracto.</b> Anota cuánto llegó para calcular el pago.</span>
          <ChevronRight size={18} className="text-slate-500" />
        </Link>
      )}

      {/* Compras */}
      <div className="mt-4 flex items-center justify-between"><p className="v3-head text-[16px] font-semibold text-white">Compras</p>
        <div className="flex gap-1.5">{([['todo', 'Todo'], ['corte', 'Este corte'], ['cuotas', 'En cuotas']] as const).map(([id, l]) => <button key={id} onClick={() => setFilter(id)} aria-pressed={filter === id} className={`h-8 px-3 rounded-full text-[12px] font-semibold ${filter === id ? 'bg-[#C6F432] text-[#111216]' : 'bg-surface text-slate-300'}`}>{l}</button>)}</div>
      </div>
      <div className="mt-2 rounded-[22px] bg-surface px-3.5 shadow-[0_4px_14px_rgba(16,24,40,0.06)]">
        {shown.length === 0 && <p className="py-4 text-[12.5px] text-slate-400 text-center">{filter === 'cuotas' ? 'No tienes compras en cuotas con esta tarjeta.' : 'Aún no hay compras anotadas con esta tarjeta.'}</p>}
        {shown.slice(0, 30).map((t, n) => {
          const q = cuotaOf(t);
          return (
            <div key={t.id} className={`min-h-[56px] py-2 flex items-center gap-3 ${n < Math.min(shown.length, 30) - 1 ? 'border-b border-black/[0.06] [html:not(.light)_&]:border-white/[0.07]' : ''}`}>
              <span className="w-9 h-9 rounded-[12px] bg-black/[0.04] [html:not(.light)_&]:bg-white/[0.06] flex items-center justify-center text-[16px] shrink-0">{EMOJI[t.category] ?? '•'}</span>
              <span className="flex-1 min-w-0"><span className="block text-[13.5px] font-semibold text-white truncate">{t.description || t.category}</span><span className="block text-[11px] text-slate-400">{fmtDate(t.date)} · {t.category}</span></span>
              <span className="text-right shrink-0"><b className="block text-[13.5px] text-white">{formatCOP(t.amount)}</b>{q && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#2F6BFF]/15 text-[#2F6BFF] [html:not(.light)_&]:text-[#7EA4FF]">{q.k} de {q.n}</span>}</span>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-[11.5px] text-slate-400 text-center">Solo guardamos los últimos 4 números. Nunca te pedimos la tarjeta completa.</p>

      <div className="fixed left-4 right-4 bottom-[calc(env(safe-area-inset-bottom,0px)_+_18px)] max-w-md mx-auto z-30 flex gap-2">
        <button onClick={() => { haptic('light'); addCompra(c.bill.id); }} className="flex-1 h-14 rounded-full bg-surface text-white font-semibold shadow-[0_8px_20px_rgba(16,24,40,0.15)] flex items-center justify-center gap-1.5"><Plus size={18} /> Compra</button>
        <Link to="/pagos" className="flex-1 h-14 rounded-full bg-[#C6F432] text-[#111216] text-[15px] font-bold flex items-center justify-center shadow-[0_12px_26px_rgba(198,244,50,0.3)]">Registrar pago</Link>
      </div>
    </div>
  );
}

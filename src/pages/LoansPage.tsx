/**
 * ════════════════════════════════════════════════════════════════════
 * 🤝 PANTALLA PRÉSTAMOS ("Me deben" / "Yo debo")
 * ────────────────────────────────────────────────────────────────────
 * Para las deudas pequeñas con personas, aparte de Pagos: "me prestaron para el
 * pasaje", "le presté a Juan para el almuerzo".
 *   • Arriba: cuánto te deben y cuánto debes.
 *   • Pestañas Me deben / Yo debo, agrupado por persona, con anillo de % pagado.
 *   • 🟢 "Me abonó / Abonar" (la deuda baja) · 🔴 "Le presté más / Me prestó más" (sube).
 *     Cada movimiento con fecha, hora y nota; el saldo se recalcula solo.
 *   • Historial: gráfica + línea de tiempo de colores + "Estado de cuenta" (imagen o texto) por WhatsApp.
 *   • Recordar por WhatsApp (abre WhatsApp con un mensaje amable).
 *   • Botón "Nuevo préstamo" abajo.
 * Datos: services/loansService.ts (solo en el celular, cifrado).
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { enableReminders, remindersSupported, requestBillCheck } from '../services/alertsService';
import { motion } from 'framer-motion';
import { Plus, HandCoins, MessageCircle, Check, Trash2, Undo2, Delete, History, Share2, ArrowRight, ArrowLeft } from 'lucide-react';
import { pressKey } from '../components/quick/keypad';
import { haptic } from '../utils/haptics';
import Kai from '../components/assistant/Kai';
import { PaidRing, BalanceChart, Timeline, statementImage, GREEN, RED } from '../components/loans/LoanVisuals';
import ModuleHeader from '../components/ui/ModuleHeader';
import { usePageTour } from '../components/tour/Tour';
import BottomSheet from '../components/ui/BottomSheet';
import { askConfirm } from '../components/ui/ConfirmDialog';
import { notify } from '../services/notificationService';
import { formatCOP } from '../utils/format';
import {
  useLoans, addLoan, addPayment, addMore, removeLoan, undoLastPayment, knownPeople, loanTotals, byPerson, leftOf, paidOf, extraOf, totalOf, pctPaid, isClosed, isLate,
  reminderText, statementText, loanHistory, monthFlow, REASONS, today, type Loan, type LoanDir,
} from '../services/loansService';

const fmtDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });

const AV = ['#C6F432', '#8B6CFF', '#2F6BFF', '#FF8A3D', '#FF5A5F', '#22C55E'];
const avColor = (name: string) => AV[[...name.toLowerCase()].reduce((a, c) => a + c.charCodeAt(0), 0) % AV.length];
const dayDiff = (d: string) => Math.round((new Date(`${d}T12:00:00`).getTime() - new Date(`${today()}T12:00:00`).getTime()) / 86400000);
const dueLabel = (l: Loan) => {
  if (!l.due) return 'Sin fecha';
  const n = dayDiff(l.due);
  if (n < 0) return `Vencido hace ${-n} ${n === -1 ? 'día' : 'días'}`;
  if (n === 0) return 'Vence hoy';
  return `para el ${fmtDate(l.due)}`;
};
const REASON_EMOJI: Record<string, string> = { Pasaje: '🚌', Almuerzo: '🍽️', Mercado: '🛒', Préstamo: '💵', Servicios: '💡', Salida: '🎉', Otro: '✍️' };
const lastMove = (ls: Loan[]) => {
  const ps = ls.flatMap(l => l.payments.map(p => ({ ...p, person: l.person }))).sort((a, b) => (b.at ?? 0) - (a.at ?? 0) || b.date.localeCompare(a.date));
  return ps[0];
};

type Tab = LoanDir | 'cerrados';

export default function LoansPage() {
  const loans = useLoans();
  const [tab, setTab] = useState<Tab>('meDeben');
  const [adding, setAdding] = useState<LoanDir | null>(null);
  const [paying, setPaying] = useState<{ loan: Loan; kind: 'abono' | 'mas' } | null>(null);
  const [detail, setDetail] = useState<Loan | null>(null);
  // Desde un aviso: /prestamos?abonar=<id> abre "Abonar" · /prestamos?ver=<id> abre el detalle
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const id = params.get('abonar') || params.get('ver');
    if (!id) return;
    const l = loans.find(x => x.id === id);
    if (l) { setTab(l.dir); if (params.get('abonar')) setPaying({ loan: l, kind: 'abono' }); else setDetail(l); }
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);
  const t = loanTotals(loans);

  usePageTour('prestamos', [
    { target: 'ln-summary', title: 'Tus cuentas con personas', text: 'Aquí ves cuánto te deben y cuánto debes a amigos y familia. Es aparte de tus pagos fijos y créditos.' },
    { target: 'ln-tabs', title: 'Me deben · Yo debo', text: '"Me deben" es lo que tú prestaste. "Yo debo" es lo que te prestaron, por ejemplo para el pasaje.' },
    { target: 'ln-list', title: 'Verde baja, naranja sube', text: 'Toca "Me abonó" cuando te paguen (la deuda baja) o "Le presté más" si le prestas otra vez (sube). Cada movimiento queda con fecha y hora en el historial, que puedes enviar por WhatsApp.' },
    { target: 'ln-new', title: 'Anota un préstamo', text: 'Elige si prestaste o te prestaron, con quién y cuánto. Si pones para cuándo, te avisamos y se marca como vencido cuando pase la fecha.' },
  ]);

  const openLoans = loans.filter(l => !isClosed(l));
  const closed = loans.filter(isClosed);
  const dirTab: LoanDir = tab === 'cerrados' ? 'meDeben' : tab;
  const groups = useMemo(() => (tab === 'cerrados' ? [] : byPerson(openLoans.filter(l => l.dir === tab))), [openLoans, tab]);
  const everyone = useMemo(() => [...byPerson(openLoans.filter(l => l.dir === 'meDeben')).map(g => ({ ...g, dir: 'meDeben' as LoanDir })), ...byPerson(openLoans.filter(l => l.dir === 'debo')).map(g => ({ ...g, dir: 'debo' as LoanDir }))], [openLoans]);
  const countOf = (d: LoanDir) => new Set(openLoans.filter(l => l.dir === d).map(l => l.person.toLowerCase())).size;
  const remind = (l: Loan) => window.open(`https://wa.me/?text=${encodeURIComponent(reminderText(l, formatCOP))}`, '_blank', 'noopener,noreferrer');
  const ORANGE = '#FF8A3D';

  // ── Vacío: Kai y dos botones grandes
  if (loans.length === 0) return (
    <div className="pb-32">
      <ModuleHeader module="prestamos" />
      <div className="text-center pt-6">
        <Kai mood="feliz" size={130} className="mx-auto" />
        <p className="v3-head text-white text-[24px] font-semibold mt-3">Lleva la cuenta sin pena</p>
        <p className="text-slate-400 text-[14px] mt-1.5 max-w-[290px] mx-auto">Anota lo que prestas y lo que te prestan. Yo te recuerdo y tú mandas el estado de cuenta por WhatsApp.</p>
      </div>
      <div className="grid gap-2.5 mt-6">
        <motion.button whileTap={{ scale: 0.97 }} onClick={() => setAdding('meDeben')} className="h-[74px] rounded-[24px] bg-[#C6F432] text-[#111216] px-5 flex items-center gap-3 text-left">
          <span className="text-[28px]">🤲</span><span><span className="block font-bold text-[16px]">Le presté a alguien</span><span className="block text-[12px] opacity-70">Me deben</span></span>
        </motion.button>
        <motion.button whileTap={{ scale: 0.97 }} onClick={() => setAdding('debo')} className="h-[74px] rounded-[24px] bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] px-5 flex items-center gap-3 text-left">
          <span className="text-[28px]">🙏</span><span><span className="block text-white font-bold text-[16px]">Alguien me prestó</span><span className="block text-[12px] text-slate-400">Yo debo</span></span>
        </motion.button>
      </div>
      <NewLoanSheet open={!!adding} initialDir={adding ?? 'meDeben'} onClose={() => setAdding(null)} onSaved={d => setTab(d)} />
    </div>
  );

  const diff = t.meDeben - t.debo;
  const barTot = Math.max(1, t.meDeben + t.debo);

  return (
    <div className="pb-32">
      <ModuleHeader module="prestamos" />

      {/* Tarjeta negra: Te deben | Debes */}
      <div data-tour="ln-summary" className="theme-dark rounded-[28px] p-5 bg-[#111216]">
        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => setTab('meDeben')} className="text-left">
            <p className="text-[12.5px] text-[#A1A6B4]">Te deben</p>
            <p className="v3-head text-[26px] font-semibold leading-tight text-[#C6F432]">{formatCOP(t.meDeben)}</p>
            <p className="text-[11.5px] text-[#A1A6B4]">{countOf('meDeben')} {countOf('meDeben') === 1 ? 'persona' : 'personas'}</p>
          </button>
          <button onClick={() => setTab('debo')} className="text-left pl-3 border-l border-white/10">
            <p className="text-[12.5px] text-[#A1A6B4]">Debes</p>
            <p className="v3-head text-[26px] font-semibold leading-tight" style={{ color: ORANGE }}>{formatCOP(t.debo)}</p>
            <p className="text-[11.5px] text-[#A1A6B4]">{countOf('debo')} {countOf('debo') === 1 ? 'persona' : 'personas'}</p>
          </button>
        </div>
        <div className="h-2.5 rounded-full bg-white/10 overflow-hidden flex mt-4" aria-hidden="true">
          <div className="h-full bg-[#C6F432]" style={{ width: `${(t.meDeben / barTot) * 100}%` }} />
          <div className="h-full" style={{ width: `${(t.debo / barTot) * 100}%`, background: ORANGE }} />
        </div>
        <div className="flex items-center gap-2 flex-wrap mt-3">
          <span className="px-3 py-1.5 rounded-full bg-white/[0.08] text-[12px] font-semibold text-[#FFFFFF]">
            {diff === 0 ? 'A paz y salvo con todos 🙌' : diff > 0 ? `A tu favor ${formatCOP(diff)}` : `En contra ${formatCOP(-diff)}`}
          </span>
          {t.late > 0 && <span className="px-3 py-1.5 rounded-full bg-[#FF5A5F]/20 text-[12px] font-semibold text-[#FF8A8D]">{t.late} vencido{t.late > 1 ? 's' : ''}</span>}
        </div>
      </div>

      {/* Personas en círculos */}
      {everyone.length > 0 && (
        <div className="flex gap-3 overflow-x-auto no-scrollbar mt-4 -mx-4 px-4 pb-1">
          {everyone.map(g => {
            const c = g.dir === 'meDeben' ? '#C6F432' : ORANGE;
            const main = [...g.loans].sort((a, b) => leftOf(b) - leftOf(a))[0];
            return (
              <button key={`${g.dir}-${g.person}`} onClick={() => setDetail(main)} className="shrink-0 w-[68px] text-center">
                <span className="mx-auto w-[58px] h-[58px] rounded-full p-[3px] block" style={{ background: c }}>
                  <span className="w-full h-full rounded-full bg-surface flex items-center justify-center text-white font-bold text-[20px]">{g.person.charAt(0).toUpperCase()}</span>
                </span>
                <span className="block text-[11.5px] text-white font-semibold truncate mt-1">{g.person.split(' ')[0]}</span>
                <span className="block text-[10.5px] font-bold" style={{ color: g.dir === 'meDeben' ? GREEN : ORANGE }}>{g.dir === 'meDeben' ? '+' : '−'}{formatCOP(g.left)}</span>
              </button>
            );
          })}
          <button onClick={() => setAdding(dirTab)} className="shrink-0 w-[68px] text-center">
            <span className="mx-auto w-[58px] h-[58px] rounded-full border-2 border-dashed border-slate-400/60 flex items-center justify-center text-slate-400"><Plus size={22} /></span>
            <span className="block text-[11.5px] text-slate-400 font-semibold mt-1">Nuevo</span>
          </button>
        </div>
      )}

      {/* Este mes */}
      {tab !== 'cerrados' && (() => { const f = monthFlow(loans, tab); return (f.abonado > 0 || f.prestado > 0) && (
        <p className="text-[12px] text-slate-400 mt-3">Este mes: <b style={{ color: GREEN }}>↓ {formatCOP(f.abonado)} abonado</b> · <b style={{ color: ORANGE }}>↑ {formatCOP(f.prestado)} prestado</b></p>
      ); })()}

      {/* Pestañas en chips */}
      <div data-tour="ln-tabs" className="flex gap-2 mt-4 overflow-x-auto no-scrollbar" role="tablist">
        {([['meDeben', 'Me deben', countOf('meDeben')], ['debo', 'Yo debo', countOf('debo')], ['cerrados', 'Saldados', closed.length]] as const).map(([id, label, n]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`shrink-0 h-10 px-4 rounded-full text-[13.5px] font-semibold ${tab === id ? 'bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216]' : 'bg-surface text-slate-400 shadow-[0_4px_14px_rgba(16,24,40,0.06)]'}`}>
            {label}{n ? ` · ${n}` : ''}
          </button>
        ))}
      </div>

      {/* Tarjetas por persona */}
      <div data-tour="ln-list" className="mt-3 space-y-3">
        {tab !== 'cerrados' && groups.length === 0 && (
          <div className="text-center py-8">
            <Kai mood="normal" size={72} className="mx-auto" />
            <p className="text-white font-semibold mt-2">{tab === 'meDeben' ? 'Nadie te debe' : 'No le debes a nadie'}</p>
            <p className="text-slate-400 text-sm mt-1">{tab === 'meDeben' ? 'Anota lo que prestas: “Le presté a Juan para el almuerzo”.' : 'Anota lo que te prestan: “Mi hermana me prestó para el pasaje”.'}</p>
          </div>
        )}
        {groups.map(g => {
          const meDeben = g.loans[0].dir === 'meDeben';
          const total = g.loans.reduce((a, l) => a + totalOf(l), 0), paid = g.loans.reduce((a, l) => a + paidOf(l), 0);
          const gp = total ? Math.round((paid / total) * 100) : 0;
          const late = g.loans.some(isLate);
          const one = g.loans.length === 1 ? g.loans[0] : null;
          const lm = lastMove(g.loans);
          return (
            <motion.div layout key={g.person} className="rounded-[26px] p-4 bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)]">
              <button onClick={() => setDetail([...g.loans].sort((a, b) => leftOf(b) - leftOf(a))[0])} className="w-full flex items-center gap-3 text-left">
                <span className="w-12 h-12 rounded-full flex items-center justify-center text-[#111216] font-bold text-[19px] shrink-0" style={{ background: avColor(g.person) }}>{g.person.charAt(0).toUpperCase()}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-white font-semibold truncate">{g.person}</span>
                  <span className={`block text-[12px] truncate ${late ? 'text-[#FF5A5F] font-semibold' : 'text-slate-400'}`}>
                    {one ? `${REASON_EMOJI[one.reason] ?? '💵'} ${one.reason || 'Préstamo'} · ${fmtDate(one.date)} · ${dueLabel(one)}` : `${g.loans.length} préstamos${late ? ' · uno vencido' : ''}`}
                  </span>
                </span>
                <span className="v3-head text-[20px] font-semibold text-white shrink-0">{formatCOP(g.left)}</span>
              </button>
              <div className="h-1.5 rounded-full bg-black/[0.06] [html:not(.light)_&]:bg-white/10 mt-3 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${gp}%`, background: GREEN }} /></div>
              <p className="text-[11.5px] text-slate-400 mt-1.5">
                {gp > 0 ? `${meDeben ? 'Te ha pagado' : 'Has pagado'} ${gp} % de ${formatCOP(total)}` : `Sin abonos aún · prestado ${formatCOP(total)}`}
                {lm ? ` · último: ${lm.kind === 'mas' ? '↑' : '↓'} ${formatCOP(lm.amount)} el ${fmtDate(lm.date)}` : ''}
              </p>
              {one ? (
                <div className="flex gap-2 mt-3">
                  <motion.button whileTap={{ scale: 0.95 }} onClick={() => setPaying({ loan: one, kind: 'abono' })} className="flex-1 h-10 rounded-full text-[#052e16] text-[13px] font-semibold" style={{ background: GREEN }}>↓ {meDeben ? 'Me abonó' : 'Abonar'}</motion.button>
                  <motion.button whileTap={{ scale: 0.95 }} onClick={() => setPaying({ loan: one, kind: 'mas' })} className="flex-1 h-10 rounded-full text-[#111216] text-[13px] font-semibold" style={{ background: ORANGE }}>↑ {meDeben ? 'Le presté más' : 'Me prestó más'}</motion.button>
                  {meDeben
                    ? <button onClick={() => remind(one)} aria-label={`Recordarle a ${g.person} por WhatsApp`} className="w-10 h-10 rounded-full ring-1 ring-black/10 [html:not(.light)_&]:ring-white/15 flex items-center justify-center"><MessageCircle size={17} className="text-[#22C55E]" /></button>
                    : <button onClick={() => shareStatement(one)} aria-label="Enviar estado de cuenta" className="w-10 h-10 rounded-full ring-1 ring-black/10 [html:not(.light)_&]:ring-white/15 flex items-center justify-center text-white"><Share2 size={16} /></button>}
                </div>
              ) : (
                <div className="mt-3 space-y-2">
                  {g.loans.map(l => (
                    <div key={l.id} className="rounded-2xl bg-black/[0.03] [html:not(.light)_&]:bg-white/[0.04] p-2.5 flex items-center gap-2">
                      <button onClick={() => setDetail(l)} className="flex-1 min-w-0 text-left">
                        <span className="block text-white text-[13px] font-semibold truncate">{REASON_EMOJI[l.reason] ?? '💵'} {l.reason || 'Préstamo'} · {formatCOP(leftOf(l))}</span>
                        <span className={`block text-[11px] ${isLate(l) ? 'text-[#FF5A5F] font-semibold' : 'text-slate-400'}`}>{fmtDate(l.date)} · {dueLabel(l)}</span>
                      </button>
                      <button onClick={() => setPaying({ loan: l, kind: 'abono' })} aria-label="Abono" className="w-9 h-9 rounded-full text-[#052e16] font-bold" style={{ background: GREEN }}>↓</button>
                      <button onClick={() => setPaying({ loan: l, kind: 'mas' })} aria-label="Prestado más" className="w-9 h-9 rounded-full text-[#111216] font-bold" style={{ background: ORANGE }}>↑</button>
                      {meDeben && <button onClick={() => remind(l)} aria-label="Recordar por WhatsApp" className="w-9 h-9 rounded-full ring-1 ring-black/10 [html:not(.light)_&]:ring-white/15 flex items-center justify-center"><MessageCircle size={15} className="text-[#22C55E]" /></button>}
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          );
        })}

        {tab === 'cerrados' && (closed.length === 0
          ? <p className="text-center text-slate-400 text-sm py-8">Todavía no has saldado ningún préstamo.</p>
          : closed.map(l => (
            <button key={l.id} onClick={() => setDetail(l)} className="w-full flex items-center gap-3 p-3.5 rounded-[22px] bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] text-left">
              <span className="w-10 h-10 rounded-full bg-[#22C55E]/15 text-[#22C55E] flex items-center justify-center"><Check size={18} strokeWidth={3} /></span>
              <span className="flex-1 min-w-0"><span className="block text-sm text-white font-semibold truncate">{l.person} · {l.reason}</span><span className="block text-[11.5px] text-slate-400">{l.dir === 'meDeben' ? 'Te pagó' : 'Pagaste'} {formatCOP(totalOf(l))} · desde el {fmtDate(l.date)}</span></span>
            </button>
          )))}
      </div>

      {/* Botón nuevo */}
      <div className="fixed left-4 right-4 bottom-[calc(env(safe-area-inset-bottom,0px)_+_18px)] max-w-md mx-auto z-30">
        <motion.button data-tour="ln-new" whileTap={{ scale: 0.97 }} onClick={() => setAdding(dirTab)}
          className="w-full h-14 rounded-full bg-[#C6F432] text-[#111216] text-[15px] font-bold flex items-center justify-center gap-2 shadow-[0_12px_26px_rgba(198,244,50,0.3)]">
          <Plus size={20} strokeWidth={2.8} /> Nuevo préstamo
        </motion.button>
      </div>

      <NewLoanSheet open={!!adding} initialDir={adding ?? dirTab} onClose={() => setAdding(null)} onSaved={d => setTab(d)} />
      <MoveSheet move={paying} onClose={() => setPaying(null)} />
      <DetailSheet loan={detail && (loans.find(x => x.id === detail.id) ?? detail)} onClose={() => setDetail(null)} onMove={(l, kind) => { setDetail(null); setPaying({ loan: l, kind }); }} onRemind={remind} />
    </div>
  );
}

// ═══ SECCIÓN: Nuevo préstamo (2 pasos) ═══
const addDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };
const nextFifteenth = () => { const d = new Date(); if (d.getDate() >= 15) d.setMonth(d.getMonth() + 1); d.setDate(15); return d.toLocaleDateString('en-CA'); };
const endOfMonth = () => { const d = new Date(); d.setMonth(d.getMonth() + 1, 0); return d.toLocaleDateString('en-CA'); };

function NewLoanSheet({ open, initialDir, onClose, onSaved }: { open: boolean; initialDir: LoanDir; onClose: () => void; onSaved: (d: LoanDir) => void }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [dir, setDir] = useState<LoanDir>(initialDir);
  const [person, setPerson] = useState('');
  const [other, setOther] = useState(false);
  const [amount, setAmount] = useState(0);
  const [reason, setReason] = useState('Pasaje');
  const [date, setDate] = useState(today());
  const [dateMode, setDateMode] = useState<'hoy' | 'ayer' | 'otro'>('hoy');
  const [due, setDue] = useState('');
  const [dueMode, setDueMode] = useState<'semana' | 'quincena' | 'fin' | 'sin' | 'otra'>('sin');
  const people = useMemo(() => (open ? knownPeople() : []), [open]);
  const allLoans = useLoans();
  useEffect(() => {
    if (!open) return;
    setDir(initialDir); setStep(1); setPerson(''); setOther(false); setAmount(0); setReason('Pasaje');
    setDate(today()); setDateMode('hoy'); setDue(''); setDueMode('sin');
  }, [open, initialDir]);

  const meDeben = dir === 'meDeben';
  const key = (k: string) => { haptic('light'); setAmount(a => pressKey(a, k)); };
  const next = () => {
    if (!person.trim()) return notify({ title: meDeben ? '¿A quién le prestaste?' : '¿Quién te prestó?', type: 'info', log: false });
    if (amount <= 0) return notify({ title: '¿Cuánto fue?', type: 'info', log: false });
    setStep(2);
  };
  const pickDate = (m: typeof dateMode) => { setDateMode(m); if (m === 'hoy') setDate(today()); if (m === 'ayer') setDate(addDays(-1)); };
  const pickDue = (m: typeof dueMode) => { setDueMode(m); setDue(m === 'semana' ? addDays(7) : m === 'quincena' ? nextFifteenth() : m === 'fin' ? endOfMonth() : m === 'sin' ? '' : due); };
  const before = allLoans.filter(l => l.dir === dir && !isClosed(l) && l.person.trim().toLowerCase() === person.trim().toLowerCase()).reduce((a, l) => a + leftOf(l), 0);

  const save = () => {
    addLoan({ dir, person: person.trim(), amount, reason, date, due: due || undefined });
    // Con fecha: ofrecer los avisos del celular (una sola vez se pide el permiso)
    if (due && remindersSupported() && Notification.permission === 'default') {
      enableReminders().then(p => { if (p === 'granted') { notify({ title: 'Te avisaremos 🔔', message: dir === 'debo' ? 'Antes de que se venza tu pago.' : 'Cuando sea hora de cobrar.', type: 'success' }); requestBillCheck(); } });
    } else if (due) requestBillCheck();
    notify({ title: 'Préstamo guardado', message: meDeben ? `${person.trim()} te debe ${formatCOP(before + amount)}` : `Le debes ${formatCOP(before + amount)} a ${person.trim()}`, type: 'success' });
    onSaved(dir); onClose();
  };

  const chip = (on: boolean) => `shrink-0 px-3.5 h-10 rounded-full text-[13px] font-semibold ${on ? 'bg-[#C6F432] text-[#111216]' : 'bg-white/[0.06] text-slate-200 ring-1 ring-white/10'}`;

  return (
    <BottomSheet open={open} onClose={onClose} title="Nuevo préstamo" subtitle={step === 1 ? 'Paso 1 de 2 · quién y cuánto' : 'Paso 2 de 2 · para qué y cuándo'} icon={<HandCoins size={20} />} labelId="ln-new">
      {step === 1 ? (<>
        <div className="grid grid-cols-2 gap-2">
          {([['meDeben', '🤲', 'Yo presté', 'Me deben'], ['debo', '🙏', 'Me prestaron', 'Yo debo']] as const).map(([id, emo, label, sub]) => (
            <button key={id} onClick={() => setDir(id)} aria-pressed={dir === id}
              className={`p-3.5 rounded-[22px] text-left ${dir === id ? (id === 'meDeben' ? 'bg-[#C6F432] text-[#111216]' : 'bg-[#FF8A3D] text-[#111216]') : 'bg-white/[0.05] ring-1 ring-white/10'}`}>
              <span className="text-[24px] leading-none">{emo}</span>
              <span className={`block text-[15px] font-bold mt-1.5 ${dir === id ? '' : 'text-white'}`}>{label}</span>
              <span className={`block text-[11px] ${dir === id ? 'opacity-70' : 'text-slate-400'}`}>{sub}</span>
            </button>
          ))}
        </div>

        <p className="mt-4 text-xs font-semibold text-slate-300">{meDeben ? '¿A quién?' : '¿Quién te prestó?'}</p>
        <div className="flex gap-3 overflow-x-auto no-scrollbar mt-2 pb-1">
          {people.map(p => (
            <button key={p} onClick={() => { setPerson(p); setOther(false); }} className="shrink-0 w-[60px] text-center">
              <span className={`mx-auto w-[50px] h-[50px] rounded-full flex items-center justify-center text-[#111216] font-bold text-[18px] ${person === p && !other ? 'ring-[3px] ring-[#C6F432] ring-offset-2 ring-offset-[rgb(var(--c-surface))]' : ''}`} style={{ background: avColor(p) }}>{p.charAt(0).toUpperCase()}</span>
              <span className="block text-[11px] text-white font-semibold truncate mt-1">{p.split(' ')[0]}</span>
            </button>
          ))}
          <button onClick={() => { setOther(true); setPerson(''); }} className="shrink-0 w-[60px] text-center">
            <span className={`mx-auto w-[50px] h-[50px] rounded-full border-2 border-dashed flex items-center justify-center ${other || people.length === 0 ? 'border-[#C6F432] text-[#C6F432]' : 'border-slate-400/60 text-slate-400'}`}><Plus size={20} /></span>
            <span className="block text-[11px] text-slate-400 font-semibold mt-1">Otra</span>
          </button>
        </div>
        {(other || people.length === 0) && (
          <input value={person} onChange={e => setPerson(e.target.value)} maxLength={40} autoFocus placeholder="Ej: Juan, mi hermana, Carolina…"
            className="mt-2 w-full h-12 px-4 rounded-2xl bg-white/5 border border-white/10 text-white text-base outline-none focus:border-brand-lime" />
        )}

        <p className="mt-4 text-xs font-semibold text-slate-300">¿Cuánto?</p>
        <p className="v3-head text-center text-[40px] font-semibold text-white leading-none mt-1" aria-live="polite">{formatCOP(amount)}</p>
        <div className="grid grid-cols-3 gap-1.5 mt-3">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'del'].map(k => (
            <motion.button key={k} whileTap={{ scale: 0.92 }} onClick={() => key(k)} aria-label={k === 'del' ? 'Borrar' : k} className="h-12 rounded-xl bg-white/[0.07] text-white text-[20px] font-bold flex items-center justify-center">{k === 'del' ? <Delete size={20} /> : k}</motion.button>
          ))}
        </div>
        <motion.button whileTap={{ scale: 0.97 }} onClick={next} className="mt-4 w-full h-14 rounded-full bg-brand-lime text-brand-ink font-bold flex items-center justify-center gap-2">Siguiente <ArrowRight size={18} /></motion.button>
      </>) : (<>
        <p className="text-xs font-semibold text-slate-300">¿Para qué fue?</p>
        <div className="flex gap-1.5 flex-wrap mt-1.5">
          {REASONS.map(r => <button key={r} onClick={() => setReason(r)} className={chip(reason === r)}>{REASON_EMOJI[r] ?? '💵'} {r}</button>)}
        </div>

        <p className="mt-4 text-xs font-semibold text-slate-300">¿Cuándo fue?</p>
        <div className="flex gap-1.5 flex-wrap mt-1.5">
          <button onClick={() => pickDate('hoy')} className={chip(dateMode === 'hoy')}>Hoy</button>
          <button onClick={() => pickDate('ayer')} className={chip(dateMode === 'ayer')}>Ayer</button>
          <button onClick={() => pickDate('otro')} className={chip(dateMode === 'otro')}>🗓️ Otro día</button>
        </div>
        {dateMode === 'otro' && <input type="date" value={date} max={today()} onChange={e => setDate(e.target.value)} aria-label="Fecha del préstamo" className="mt-2 w-full h-12 px-3 rounded-2xl bg-white/5 border border-white/10 text-white outline-none focus:border-brand-lime" />}

        <p className="mt-4 text-xs font-semibold text-slate-300">{meDeben ? '¿Para cuándo te paga?' : '¿Para cuándo pagas?'}</p>
        <div className="flex gap-1.5 flex-wrap mt-1.5">
          <button onClick={() => pickDue('semana')} className={chip(dueMode === 'semana')}>En 1 semana</button>
          <button onClick={() => pickDue('quincena')} className={chip(dueMode === 'quincena')}>Quincena (15)</button>
          <button onClick={() => pickDue('fin')} className={chip(dueMode === 'fin')}>Fin de mes</button>
          <button onClick={() => pickDue('otra')} className={chip(dueMode === 'otra')}>🗓️ Otra</button>
          <button onClick={() => pickDue('sin')} className={chip(dueMode === 'sin')}>Sin fecha</button>
        </div>
        {dueMode === 'otra' && <input type="date" value={due} min={date} onChange={e => setDue(e.target.value)} aria-label="Fecha para pagar" className="mt-2 w-full h-12 px-3 rounded-2xl bg-white/5 border border-white/10 text-white outline-none focus:border-brand-lime" />}

        {/* Así queda */}
        <div className="mt-4 rounded-[22px] p-4 bg-white/[0.05] ring-1 ring-white/10">
          <p className="text-[11px] font-bold tracking-wide text-slate-400">ASÍ QUEDA</p>
          <div className="flex items-center gap-3 mt-2">
            <span className="w-11 h-11 rounded-full flex items-center justify-center text-[#111216] font-bold text-[17px]" style={{ background: avColor(person || '?') }}>{(person || '?').charAt(0).toUpperCase()}</span>
            <div className="flex-1 min-w-0">
              <p className="text-white font-semibold truncate">{meDeben ? `${person.trim()} te debe` : `Le debes a ${person.trim()}`}</p>
              <p className="text-[12px] text-slate-400">{REASON_EMOJI[reason] ?? '💵'} {reason} · {fmtDate(date)}{due ? ` · para el ${fmtDate(due)}` : ''}</p>
            </div>
            <p className="v3-head text-[20px] font-semibold" style={{ color: meDeben ? '#C6F432' : '#FF8A3D' }}>{formatCOP(before + amount)}</p>
          </div>
          {before > 0 && <p className="text-[12px] text-slate-300 mt-2">Ya {meDeben ? 'te debía' : 'le debías'} {formatCOP(before)}; con estos {formatCOP(amount)} queda en {formatCOP(before + amount)}.</p>}
          {due && <p className="text-[12px] text-slate-300 mt-1">🔔 Te aviso {meDeben ? 'cuando sea hora de cobrar' : 'antes de que se venza'}.</p>}
        </div>

        <div className="flex gap-2 mt-4">
          <button onClick={() => setStep(1)} className="h-14 px-5 rounded-full bg-white/[0.07] ring-1 ring-white/10 text-white font-semibold flex items-center gap-1"><ArrowLeft size={17} /> Atrás</button>
          <motion.button whileTap={{ scale: 0.97 }} onClick={save} className="flex-1 h-14 rounded-full bg-brand-lime text-brand-ink font-bold flex items-center justify-center gap-2"><Check size={19} strokeWidth={3} /> Guardar préstamo</motion.button>
        </div>
      </>)}
    </BottomSheet>
  );
}

/** Comparte el estado de cuenta como imagen (si el celular puede) o como texto por WhatsApp. */
async function shareStatement(l: Loan, asText = false) {
  const text = statementText(l, formatCOP);
  if (!asText) {
    try {
      const blob = await statementImage(l);
      if (blob) {
        const file = new File([blob], `estado-de-cuenta-${l.person.replace(/\s+/g, '-').toLowerCase()}.png`, { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Estado de cuenta', text: `Estado de cuenta · ${l.person}` }); return; }
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        notify({ title: 'Imagen descargada', message: 'Búscala en tus descargas y envíala por WhatsApp.', type: 'success', log: false });
        return;
      }
    } catch (e) { if ((e as Error)?.name === 'AbortError') return; }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
}

// ═══ SECCIÓN: Registrar movimiento (🟢 abono / 🔴 más prestado) ═══
const nowTime = () => new Date().toTimeString().slice(0, 5);
function MoveSheet({ move, onClose }: { move: { loan: Loan; kind: 'abono' | 'mas' } | null; onClose: () => void }) {
  const loan = move?.loan ?? null;
  const [kind, setKind] = useState<'abono' | 'mas'>('abono');
  const [digits, setDigits] = useState('');
  const [date, setDate] = useState(today());
  const [time, setTime] = useState(nowTime());
  const [note, setNote] = useState('');
  const [showNote, setShowNote] = useState(false);
  useEffect(() => { if (move) { setKind(move.kind); setDigits(''); setDate(today()); setTime(nowTime()); setNote(''); setShowNote(false); } }, [move]);
  if (!loan) return <BottomSheet open={false} onClose={onClose} title="">{null}</BottomSheet>;
  const left = leftOf(loan), meDeben = loan.dir === 'meDeben';
  const raw = Number(digits || 0);
  const amount = kind === 'abono' ? Math.min(raw, left) : raw;
  const after = kind === 'abono' ? left - amount : left + amount;
  const col = kind === 'abono' ? GREEN : RED;
  const press = (k: string) => setDigits(d => (k === '⌫' ? d.slice(0, -1) : (d + k).replace(/^0+/, '').slice(0, 10)));
  const save = () => {
    if (amount <= 0) return notify({ title: '¿Cuánto fue?', type: 'info', log: false });
    const at = new Date(`${date}T${time || '12:00'}`).getTime() || Date.now();
    if (kind === 'abono') addPayment(loan.id, amount, date, note, at); else addMore(loan.id, amount, date, note, at);
    notify(kind === 'abono'
      ? { title: after === 0 ? '¡Saldado! 🎉' : 'Abono guardado 🟢', message: after === 0 ? `${loan.person} y tú quedaron a paz y salvo.` : `Quedan ${formatCOP(after)} pendientes.`, type: 'success' }
      : { title: 'Préstamo sumado 🔴', message: `Ahora ${meDeben ? `${loan.person} te debe` : `le debes a ${loan.person}`} ${formatCOP(after)}.`, type: 'success' });
    onClose();
  };
  const barMax = Math.max(left, after, 1);
  const opts: ['abono' | 'mas', string, string, string][] = [['abono', '↓', meDeben ? 'Me abonó' : 'Abonar', 'La deuda baja'], ['mas', '↑', meDeben ? 'Le presté más' : 'Me prestó más', 'La deuda sube']];
  return (
    <BottomSheet open onClose={onClose} title={`¿Qué pasó con ${loan.person}?`} subtitle={`${loan.reason} · ${meDeben ? 'te debe' : 'le debes'} ${formatCOP(left)}`} icon={<HandCoins size={20} />} labelId="ln-move">
      <div className="grid grid-cols-2 gap-2">
        {opts.map(([k, ic, t, d]) => {
          const on = kind === k, c = k === 'abono' ? GREEN : RED;
          return (
            <motion.button key={k} whileTap={{ scale: 0.96 }} onClick={() => setKind(k)} aria-pressed={on} className="rounded-2xl p-3 text-left"
              style={on ? { background: c, color: k === 'abono' ? '#052e16' : '#fff' } : { background: `${c}1c`, border: `1.5px solid ${c}66` }}>
              <span className="block text-[22px] font-black leading-none" style={on ? undefined : { color: c }}>{ic}</span>
              <span className={`block text-[14px] font-extrabold mt-1 ${on ? '' : 'text-white'}`}>{t}</span>
              <span className={`block text-[10.5px] font-bold ${on ? 'opacity-80' : 'text-slate-400'}`}>{d}</span>
            </motion.button>
          );
        })}
      </div>
      <p className="text-center text-[38px] font-extrabold mt-3 leading-none" style={{ color: col }} aria-live="polite">{kind === 'abono' ? '−' : '+'}{formatCOP(amount)}</p>
      {kind === 'abono' && raw > left && <p className="text-center text-[11px] text-amber-300 font-bold mt-1">Solo faltan {formatCOP(left)}: se guarda eso.</p>}
      <div className="h-2.5 rounded-full bg-white/10 overflow-hidden flex mt-3" aria-hidden="true">
        <div className="h-full bg-brand-lime transition-all" style={{ width: `${(Math.min(left, after) / barMax) * 100}%` }} />
        <div className="h-full transition-all" style={{ width: `${(Math.abs(after - left) / barMax) * 100}%`, background: col, opacity: 0.75 }} />
      </div>
      <div className="flex justify-between text-[12px] font-bold mt-1.5"><span className="text-slate-400">Antes {formatCOP(left)}</span><span className="text-white">Queda <b className="text-brand-lime">{formatCOP(after)}</b></span></div>
      {kind === 'abono' && <div className="flex gap-1.5 mt-2">
        <button onClick={() => setDigits(String(left))} className="px-3 py-1.5 rounded-full text-xs font-bold bg-white/[0.07] text-slate-200 ring-1 ring-white/10">Todo</button>
        <button onClick={() => setDigits(String(Math.round(left / 2)))} className="px-3 py-1.5 rounded-full text-xs font-bold bg-white/[0.07] text-slate-200 ring-1 ring-white/10">La mitad</button>
      </div>}
      <div className="grid grid-cols-3 gap-1.5 mt-2.5">
        <input type="date" value={date} max={today()} onChange={e => setDate(e.target.value)} aria-label="Fecha" className="h-10 px-2 rounded-xl bg-white/[0.06] border border-white/10 text-white text-[12px] font-bold outline-none focus:border-brand-lime" />
        <input type="time" value={time} onChange={e => setTime(e.target.value)} aria-label="Hora" className="h-10 px-2 rounded-xl bg-white/[0.06] border border-white/10 text-white text-[12px] font-bold outline-none focus:border-brand-lime" />
        <button onClick={() => setShowNote(v => !v)} className={`h-10 rounded-xl text-[12px] font-bold ${note ? 'bg-brand-lime/15 text-brand-lime' : 'bg-white/[0.06] text-slate-300'} ring-1 ring-white/10`}>📝 Nota</button>
      </div>
      {showNote && <input value={note} onChange={e => setNote(e.target.value)} maxLength={80} placeholder='Ej: "por Nequi", "para los pasajes"' autoFocus className="mt-2 w-full h-11 px-3 rounded-xl bg-white/[0.06] border border-white/10 text-white text-sm outline-none focus:border-brand-lime" />}
      <div className="grid grid-cols-3 gap-1.5 mt-2.5">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', '⌫'].map(k => (
          <motion.button key={k} whileTap={{ scale: 0.92 }} onClick={() => press(k)} aria-label={k === '⌫' ? 'Borrar' : k} className="h-12 rounded-xl bg-white/[0.07] text-white text-[20px] font-extrabold flex items-center justify-center">{k === '⌫' ? <Delete size={20} /> : k}</motion.button>
        ))}
      </div>
      <motion.button whileTap={{ scale: 0.97 }} onClick={save} className="mt-3 w-full h-14 rounded-2xl font-extrabold flex items-center justify-center gap-2" style={{ background: col, color: kind === 'abono' ? '#052e16' : '#fff' }}>
        {kind === 'abono' ? (after === 0 && amount > 0 ? '¡Marcar como saldado! 🎉' : 'Guardar abono ✓') : 'Sumar al préstamo ↑'}
      </motion.button>
    </BottomSheet>
  );
}

// ═══ SECCIÓN: Historial (gráfica + línea de tiempo + estado de cuenta) ═══
function DetailSheet({ loan, onClose, onMove, onRemind }: { loan: Loan | null; onClose: () => void; onMove: (l: Loan, kind: 'abono' | 'mas') => void; onRemind: (l: Loan) => void }) {
  const [filter, setFilter] = useState<'todo' | 'abono' | 'mas'>('todo');
  useEffect(() => { setFilter('todo'); }, [loan?.id]);
  if (!loan) return <BottomSheet open={false} onClose={onClose} title="">{null}</BottomSheet>;
  const meDeben = loan.dir === 'meDeben';
  const events = loanHistory(loan);
  const shown = filter === 'todo' ? events : events.filter(e => e.kind === filter || e.kind === 'inicio');
  const del = async () => { if (await askConfirm({ title: `¿Borrar este préstamo con ${loan.person}?`, icon: 'trash', tone: 'danger', confirmText: 'Sí, borrar' })) { removeLoan(loan.id); onClose(); } };
  const undo = async () => {
    const last = loan.payments[loan.payments.length - 1]; if (!last) return;
    if (await askConfirm({ title: `¿Deshacer ${last.kind === 'mas' ? 'el préstamo adicional' : 'el abono'} de ${formatCOP(last.amount)}?`, icon: 'trash', confirmText: 'Sí, deshacer' })) undoLastPayment(loan.id);
  };
  const chip = (id: typeof filter, label: string, c: string) => (
    <button key={id} onClick={() => setFilter(id)} aria-pressed={filter === id} className="text-[11.5px] font-extrabold px-3 py-1.5 rounded-full" style={filter === id ? { background: c, color: id === 'abono' ? '#052e16' : id === 'todo' ? '#0B1026' : '#fff' } : { background: `${c}1f`, color: c }}>{label}</button>
  );
  return (
    <BottomSheet open onClose={onClose} title={`${loan.person} · ${loan.reason}`} subtitle={meDeben ? 'Te debe' : 'Le debes'} icon={<History size={20} />} labelId="ln-detail">
      <div className="flex flex-col items-center text-center">
        <PaidRing pct={pctPaid(loan)} size={104} color={isClosed(loan) ? GREEN : isLate(loan) ? '#FF5A5F' : GREEN}>
          <span className="w-[76px] h-[76px] rounded-full flex items-center justify-center text-[#111216] font-bold text-[30px]" style={{ background: avColor(loan.person) }}>{loan.person.charAt(0).toUpperCase()}</span>
        </PaidRing>
        <p className="text-[12.5px] text-slate-400 mt-2">{isClosed(loan) ? 'Saldado 🎉' : meDeben ? `${loan.person} te debe` : `Le debes a ${loan.person}`}</p>
        <p className="v3-head text-[36px] font-semibold leading-none mt-1" style={{ color: meDeben ? '#C6F432' : '#FF8A3D' }}>{formatCOP(leftOf(loan))}</p>
        <p className="text-[12px] text-slate-400 mt-1.5">{meDeben ? 'Pagó' : 'Pagaste'} {pctPaid(loan)} % de {formatCOP(totalOf(loan))}{loan.due ? ` · ${dueLabel(loan)}` : ''}</p>
        {extraOf(loan) > 0 && <p className="text-[11.5px]" style={{ color: '#FF8A3D' }}>Incluye {formatCOP(extraOf(loan))} prestados después</p>}
        {isClosed(loan) && <Kai mood="celebra" size={56} className="mt-2" />}
      </div>
      {!isClosed(loan) && <div className="grid grid-cols-2 gap-2 mt-4">
        <button onClick={() => onMove(loan, 'abono')} className="h-12 rounded-full font-semibold text-[#052e16] text-sm" style={{ background: GREEN }}>↓ {meDeben ? 'Me abonó' : 'Abonar'}</button>
        <button onClick={() => onMove(loan, 'mas')} className="h-12 rounded-full font-semibold text-[#111216] text-sm" style={{ background: '#FF8A3D' }}>↑ {meDeben ? 'Le presté más' : 'Me prestó más'}</button>
      </div>}
      {meDeben && !isClosed(loan) && <button onClick={() => onRemind(loan)} className="mt-2 w-full h-12 rounded-2xl bg-white/[0.06] ring-1 ring-white/10 text-white text-[13.5px] font-semibold flex items-center gap-2 px-4"><MessageCircle size={17} className="text-[#22C55E]" /> Recordarle por WhatsApp<span className="ml-auto text-slate-400">›</span></button>}
      <p className="text-[11px] font-bold tracking-wide text-slate-400 mt-4">HISTORIAL</p>
      {events.length > 1 && <div className="mt-3 rounded-2xl bg-white/[0.04] px-1 pt-1"><BalanceChart events={events} /></div>}
      <div className="flex gap-1.5 mt-3">{chip('todo', 'Todo', '#E2E8F0')}{chip('abono', '↓ Abonos', GREEN)}{chip('mas', '↑ Préstamos', RED)}</div>
      <Timeline events={shown} meDeben={meDeben} />
      {events.some(e => e.kind !== 'inicio' && !e.at) && <p className="text-[10.5px] text-slate-500 -mt-1 mb-2">Los movimientos anteriores a esta versión no tienen hora.</p>}
      <div className="grid grid-cols-2 gap-2 mt-2">
        {isClosed(loan) && <button onClick={() => onMove(loan, 'mas')} className="h-11 rounded-full font-semibold text-[#111216] text-sm col-span-2" style={{ background: '#FF8A3D' }}>↑ {meDeben ? 'Le presté otra vez' : 'Me prestó otra vez'}</button>}
        <button onClick={() => shareStatement(loan)} className="h-12 rounded-2xl bg-brand-lime text-brand-ink font-extrabold col-span-2 flex items-center justify-center gap-2"><Share2 size={17} /> Enviar estado de cuenta</button>
        <button onClick={() => shareStatement(loan, true)} className="h-10 rounded-2xl bg-white/[0.07] ring-1 ring-white/10 text-white text-[12.5px] font-bold col-span-2 flex items-center justify-center gap-1.5"><MessageCircle size={14} className="text-brand-lime" /> Enviar como texto por WhatsApp</button>
        {loan.payments.length > 0 && <button onClick={undo} className="h-11 rounded-2xl bg-white/[0.07] ring-1 ring-white/10 text-white text-sm font-bold flex items-center justify-center gap-1.5"><Undo2 size={15} /> Deshacer último</button>}
        <button onClick={del} className={`h-11 rounded-2xl bg-rose-500/10 ring-1 ring-rose-500/30 text-rose-300 text-sm font-bold flex items-center justify-center gap-1.5 ${loan.payments.length ? '' : 'col-span-2'}`}><Trash2 size={15} /> Borrar</button>
      </div>
    </BottomSheet>
  );
}

/**
 * ════════════════════════════════════════════════════════════════════
 * 🏠 PANTALLA INICIO (diseño V3 "Claro y fluido", aprobado por Gato)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace, de arriba abajo:
 *   0. Menú, avisos y tu inicial. "Hola, nombre".
 *   1. Tus tarjetas de crédito asoman detrás del saldo (toca → Mis tarjetas).
 *   2. Tarjeta negra: lo que te queda, la gráfica de lo gastado en el ciclo
 *      y tres pastillas: Entró, Salió y lo que puedes gastar hoy.
 *   3. 4 botones redondos: Gasto, Ingreso, Dictar y Escanear.
 *   4. Bloques: Mercado (lima, quién compra), Pagos (azul, el próximo)
 *      y Metas (anillo de avance).
 *   5. Kai: el consejo del momento; el botón lima lo lee en voz alta.
 *   6. "Para hoy": máximo 3 avisos, lo más urgente primero.
 * Mientras carga se ve el esqueleto.
 * Si lo cambias: los cálculos están en services/useMonthData.ts.
 * ════════════════════════════════════════════════════════════════════
 */
import { useContext, useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, EyeOff, ChevronRight, ShoppingCart, ScanLine, Mic, Plus, Minus, Menu, CreditCard, ArrowUpRight, ArrowUp, ArrowDown, Volume2, VolumeX, Wallet, CalendarClock, Briefcase, HandCoins, Target, type LucideIcon } from 'lucide-react';
import { loanTotals } from '../services/loansService';
import { getProfile } from '../services/payroll/payrollStore';
import CountUp from '../components/ui/CountUp';
import { usePageTour } from '../components/tour/Tour';
import { amountsHidden, setAmountsHidden } from '../utils/privacyMask';
import { formatCOP } from '../utils/format';
import { useSeason } from '../services/season';
import { useMonthData } from '../services/useMonthData';
import { openAssistant } from '../services/budgetPlan';
import { paydayPending, registerSalary, openQuickAdd } from '../services/quickActions';
import { budgetLevel } from '../components/home/BudgetsCard';
import MonthRecapCard, { recapAvailable } from '../components/home/MonthRecap';
import { daysSinceBackup, backupSnoozed } from '../services/backupService';
import HomeSkeleton from '../components/home/HomeSkeleton';
import type { KaiTip } from '../components/assistant/FloatingKai';
import HoloKai from '../components/v2/HoloKai';
import { cumulativeSpend } from '../components/v2/timeAgo';
import { myName } from '../services/market/marketStore';
import { speak, stopSpeaking } from '../services/voice/kaiVoice';
import NotificationBell from '../components/notifications/NotificationBell';
import { AppMenuContext } from '../components/ui/ModuleHeader';
import { haptic } from '../utils/haptics';
import { useHousehold } from '../services/household/householdSync';
import { useMarket } from '../services/market/marketStore';

/** 🔥 Racha: días seguidos (hasta hoy o ayer) en los que anotaste al menos un movimiento. */
export function streakDays(tx: { date: string }[], today = new Date()): number {
  const days = new Set(tx.map(t => t.date.slice(0, 10)));
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!days.has(key(d))) d.setDate(d.getDate() - 1);   // si hoy aún no anota, cuenta desde ayer
  let n = 0;
  while (days.has(key(d)) && n < 999) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
import Kai from '../components/assistant/Kai';
import NewBadge from '../components/ui/NewBadge';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

interface Hoy { key: string; node: ReactNode }
function HoyRow({ emoji, bg, title, sub, action, onClick, to }: { emoji: ReactNode; bg: string; title: ReactNode; sub: ReactNode; action?: string; onClick?: () => void; to?: string }) {
  const inner = (
    <>
      <span className={`w-10 h-10 rounded-[13px] flex items-center justify-center text-[19px] shrink-0 ${bg}`} aria-hidden="true">{emoji}</span>
      <span className="flex-1 min-w-0"><span className="block text-white font-semibold text-[14px] truncate">{title}</span><span className="block text-[12px] text-slate-400 truncate">{sub}</span></span>
      {action ? <span className="shrink-0 rounded-full bg-[#C6F432] text-[#071236] text-xs font-extrabold px-3 py-2">{action}</span> : <ChevronRight size={18} className="text-slate-500 shrink-0" />}
    </>
  );
  const cls = 'card3d card3d-tap w-full flex items-center gap-3 rounded-[22px] p-3 text-left';
  return to ? <Link to={to} className={cls}>{inner}</Link> : <button onClick={onClick} className={cls}>{inner}</button>;
}

const short = (n: number) => n >= 1e6 ? `$${(n / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 1 })} M` : n >= 1e3 ? `$${Math.round(n / 1e3)} mil` : formatCOP(n);

/** Botón redondo de acción rápida (Gasto, Ingreso, Dictar, Escanear). */
function Action({ icon: Icon, label, onClick, to, main, color }: { icon: LucideIcon; label: string; onClick?: () => void; to?: string; main?: boolean; color?: string }) {
  const inner = (
    <>
      <span style={color ? { background: `${color}22`, color } : undefined} className={`w-[52px] h-[52px] rounded-full flex items-center justify-center ${color ? '' : main ? 'bg-[#111216] text-[#C6F432] shadow-[0_8px_18px_rgba(17,18,22,0.25)] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216]' : 'bg-[#F4F5F8] text-[#111216] ring-1 ring-black/[0.06] [html:not(.light)_&]:bg-white/[0.07] [html:not(.light)_&]:text-[#F3F4F6] [html:not(.light)_&]:ring-white/10'}`}>
        <Icon size={22} strokeWidth={2.2} aria-hidden="true" />
      </span>
      <span className="text-[12px] font-semibold text-white">{label}</span>
    </>
  );
  const cls = 'flex-1 flex flex-col items-center gap-1.5 active:scale-95 transition-transform';
  return to ? <Link to={to} className={cls}>{inner}</Link> : <button onClick={onClick} className={cls}>{inner}</button>;
}

export default function HomePage() {
  const d = useMonthData();
  const { s, plan, base, left, perDayAllowed, upcoming, cycle, tx, loaded, prefs, daysLeft, savingTarget, savedNow } = d;
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const season = useSeason();
  const name = localStorage.getItem('miFinanzasUserName');
  const now = new Date();
  const { household, status: syncStatus } = useHousehold();
  const market = useMarket();
  const { openMenu } = useContext(AppMenuContext);
  const [tipI, setTipI] = useState(0);
  const [talking, setTalking] = useState(false);
  useEffect(() => () => stopSpeaking(), []);

  usePageTour('inicio', [
    { target: 'menu', title: 'Tu menú', text: 'Aquí están todos los módulos: Mercado, Finanzas, Pagos, el escáner de facturas y Ajustes.' },
    { target: 'home-hero', title: 'Tu mes en círculos', text: 'Lima: lo que has gastado del sueldo. Cian: cuánto va del mes. Violeta: tu ahorro. En el centro, lo que te queda y cuánto puedes gastar por día.' },
    { target: 'home-icons', title: 'Todo a un toque', text: 'Tus pagos, el mercado, tus metas y el escáner. Abajo, atajos para anotar un gasto o un ingreso. El botón + de abajo también registra rápido.' },
    { target: 'home-hoy', title: 'Para hoy', text: 'Lo más importante del día: pagos que vencen, presupuestos en alerta y tu resumen.' },
    { target: 'bell', title: 'Tus avisos', text: 'Aquí ves todos tus avisos y eliges qué te avisamos y a qué hora.' },
  ]);

  // Enlaces desde las notificaciones: /?registrar=gasto | ingreso | asistente
  useEffect(() => {
    const r = params.get('registrar');
    if (!r) return;
    params.delete('registrar'); setParams(params, { replace: true });
    if (r === 'gasto') setTimeout(() => openQuickAdd('expense'), 300);
    if (r === 'ingreso') setTimeout(() => openQuickAdd('income'), 300);
    if (r === 'asistente') setTimeout(openAssistant, 300);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Guarda el dato del día para el saludo de Kai de la próxima apertura (solo en este celular)
  // (V3 ronda 2) también guarda el próximo pago y lo que falta del mercado para las tarjetas de la apertura.
  const snapBill = upcoming.find(b => !b.needsStatement);
  const snapPending = market.items.filter(i => !i.checked).length;
  useEffect(() => {
    if (!loaded) return;
    const n = new Date();
    const t = base > 0 && left >= 0 ? formatCOP(perDayAllowed) : null;
    const bill = snapBill ? { name: snapBill.bill.name, days: snapBill.daysLeft, amount: formatCOP(snapBill.bill.amount), due: snapBill.dueDate.toLocaleDateString('en-CA') } : null;
    try { localStorage.setItem('mf_hoy', JSON.stringify({ d: `${n.getFullYear()}-${n.getMonth()}-${n.getDate()}`, t, bill, market: snapPending })); } catch { /* sin almacenamiento */ }
  }, [loaded, base, left, perDayAllowed, snapBill?.bill.id, snapBill?.daysLeft, snapPending]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!loaded) return <HomeSkeleton />;

  // ── Presupuestos en alerta ──
  const budgetRows = Object.entries(prefs.budgets).filter(([, v]) => v > 0).map(([cat, limit]) => {
    const spent = s.byCat.get(cat) ?? 0; const pct = (spent / limit) * 100;
    return { cat, limit, spent, pct, left: limit - spent, level: budgetLevel(pct) };
  }).sort((a, b) => b.pct - a.pct);
  const worst = budgetRows.find(b => b.level !== 'ok');
  const salary = paydayPending(tx, plan);
  const needSt = d.bills.find(b => b.needsStatement);
  const nextBill = upcoming.find(b => !b.needsStatement);
  const urgentBill = upcoming.find(b => !b.needsStatement && (b.state === 'vencido' || b.state === 'hoy' || b.state === 'pronto'));
  const backupDue = tx.length >= 15 && !backupSnoozed() && ((daysSinceBackup() ?? 999) >= 30);

  // ── Para hoy: lo más urgente primero ──
  const hoy: Hoy[] = [];
  if (salary) hoy.push({ key: 'sueldo', node: <HoyRow emoji="💚" bg="bg-brand-lime/15" title={`¡Hoy te pagan ${formatCOP(salary)}!`} sub="¿Ya te llegó? Regístralo con un toque" action="Registrar" onClick={() => registerSalary(salary)} /> });
  // 📩 Kai: ya pasó el corte de una tarjeta y falta el extracto
  if (needSt) hoy.push({ key: 'extracto', node: <HoyRow emoji="📩" bg="bg-violet-500/20" title={`Llegó el extracto de ${needSt.bill.name}`} sub={`Corte ${needSt.cycle!.cut.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })} · ¿cuánto llegó?`} action="Anotar" to={`/pagos?extracto=${needSt.bill.id}`} /> });
  if (urgentBill) hoy.push({ key: 'pago', node: <HoyRow emoji="🗓️" bg={urgentBill.state === 'vencido' || urgentBill.state === 'hoy' ? 'bg-rose-500/20' : 'bg-amber-500/15'} title={`${urgentBill.bill.name} ${urgentBill.daysLeft < 0 ? 'está vencido' : urgentBill.daysLeft === 0 ? 'vence hoy' : urgentBill.daysLeft === 1 ? 'vence mañana' : `vence en ${urgentBill.daysLeft} días`}`} sub={formatCOP(urgentBill.bill.amount)} action="Pagar" to="/pagos" /> });
  if (!plan) hoy.push({ key: 'kai', node: <HoyRow emoji={<Kai size={34} still />} bg="bg-[#1D2A6B]" title={<span className="flex items-center gap-1.5">Arma tu presupuesto con Kai <NewBadge id="home-kai" /></span>} sub="Sueldo, deudas y ahorro en 3 pasos" action="Empezar" onClick={openAssistant} /> });
  if (worst) hoy.push({ key: 'presupuesto', node: <HoyRow emoji="🎯" bg={worst.level === 'over' ? 'bg-rose-500/20' : 'bg-amber-500/15'} title={worst.level === 'over' ? `${worst.cat} pasó su límite` : `${worst.cat} va en ${Math.round(worst.pct)}%`} sub={worst.level === 'over' ? `Te pasaste ${formatCOP(-worst.left)}` : `Quedan ${formatCOP(worst.left)} para ${daysLeft + 1} días`} to="/analisis" /> });
  if (season?.id === 'navidad') hoy.push({ key: 'navidad', node: <HoyRow emoji={<Kai size={34} still />} bg="bg-[#7A1424]" title="Kai Noel: arma tu cena navideña 🎄" sub="Natilla, buñuelos, pernil… a la lista con un toque" action="Armar" to="/mercado?plantilla=navidad" /> });
  if (recapAvailable(tx)) hoy.push({ key: 'recap', node: <MonthRecapCard tx={tx} compact /> });
  if (backupDue) hoy.push({ key: 'respaldo', node: <HoyRow emoji="💾" bg="bg-sky-400/15" title="Guarda una copia de tus datos" sub="Si pierdes el celular, la recuperas" to="/ajustes?s=respaldo" /> });
  if (nextBill && nextBill !== urgentBill) hoy.push({ key: 'proximo', node: <HoyRow emoji="🗓️" bg="bg-white/[0.06]" title={`Próximo pago: ${nextBill.bill.name}`} sub={`En ${nextBill.daysLeft} días · ${formatCOP(nextBill.bill.amount)}`} to="/pagos" /> });
  if (!hoy.length) hoy.push({ key: 'ok', node: <HoyRow emoji="✨" bg="bg-brand-lime/15" title="Todo al día" sub="No tienes pagos cerca ni presupuestos en alerta" to="/analisis" /> });

  // ── Lo que dice Kai ──
  const tips: KaiTip[] = [];
  if (!plan) tips.push({ text: '¿Armamos tu presupuesto juntos? 🤖', mood: 'normal', action: openAssistant });
  if (salary) tips.push({ text: `¡Hoy te pagan ${formatCOP(salary)}! ¿Lo registro?`, mood: 'feliz', action: () => registerSalary(salary) });
  if (worst?.level === 'over') tips.push({ text: `Ojo: ${worst.cat} ya pasó su límite 👀`, mood: 'pensando', action: () => navigate('/analisis') });
  else if (worst) tips.push({ text: `${worst.cat} va en ${Math.round(worst.pct)}%. Vamos con calma 🙌`, mood: 'pensando' });
  if (base > 0 && left >= 0) tips.push({ text: `¡Vas bien! Puedes gastar ${formatCOP(perDayAllowed)} hoy 💚`, mood: 'feliz' });
  if (plan && plan.mode === 'ahorro' && savedNow < savingTarget) tips.push({ text: `Recuerda separar tu ahorro: faltan ${formatCOP(savingTarget - savedNow)} 🐷`, mood: 'normal' });
  if (base > 0 && left < 0) tips.push({ text: 'Este mes vamos justos. No te preocupes, lo ajustamos juntos 💚', mood: 'calma', action: openAssistant });

  if (!tips.length) tips.push({ text: `Hola${name ? ` ${name}` : ''}. Aquí estoy para ayudarte con tu plata. Toca + abajo para anotar un gasto.`, mood: 'feliz' });

  // ── Datos de los bloques ──
  const pendingItems = market.items.filter(i => !i.checked).length;
  const checkedItems = market.items.length - pendingItems;
  const buyer = household ? market.items.filter(i => i.checked && i.checkedBy && i.checkedBy !== myName()).sort((a, b) => b.rev - a.rev)[0]?.checkedBy : undefined;
  const nextPayBill = upcoming.find(b => !b.needsStatement);
  const goal = [...d.goals].filter(g => g.targetAmount > 0).sort((a, b) => b.currentAmount / b.targetAmount - a.currentAmount / a.targetAmount)[0];
  const goalPct = goal ? Math.min(100, (goal.currentAmount / goal.targetAmount) * 100) : savingTarget > 0 ? Math.min(100, (savedNow / savingTarget) * 100) : 0;
  const synced = !!household && (syncStatus === 'ok' || syncStatus === 'syncing');

  // ── Gráfica: lo gastado en el ciclo, día a día ──
  const series = cumulativeSpend(tx, cycle.start, d.dayOfCycle);
  const W = 300, GH = 46, maxV = Math.max(1, ...series);
  const pts = (series.length > 1 ? series : [0, ...series]).map((v, i, a) => [Math.round(i * W / (a.length - 1)), Math.round(GH - 4 - (v / maxV) * (GH - 8))]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(' ');
  const area = `${line} L ${W} ${GH} L 0 ${GH} Z`;
  const last = pts[pts.length - 1];
  const delta = s.expenseDelta;

  // 🔥 Racha: días seguidos anotando (Kai la celebra)
  const streak = streakDays(tx);
  if (streak >= 3) tips.push({ text: `Llevas ${streak} días seguidos anotando. ¡Así se hace! 🔥`, mood: 'celebra' });

  const lt = loanTotals();
  const loanNet = lt.meDeben - lt.debo;
  const pp = getProfile();
  const payDays = pp ? (() => { const mk = (y: number, m: number) => new Date(y, m, Math.min(pp.payDay, new Date(y, m + 1, 0).getDate())); let x = mk(now.getFullYear(), now.getMonth()); const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()); if (x < t0) x = mk(now.getFullYear(), now.getMonth() + 1); return Math.round((x.getTime() - t0.getTime()) / 86400000); })() : null;
  const paidBills = d.bills.filter(b => b.paid).length;
  const modules: { to: string; name: string; big: string; sub: string; Icon: LucideIcon; col: string; fg: string; solid: boolean }[] = [
    { to: '/finanzas', name: 'Finanzas', big: String(s.cur.length), sub: s.cur.length === 1 ? 'movimiento' : 'movimientos', Icon: Wallet, col: '#C6F432', fg: '#111216', solid: true },
    { to: '/pagos', name: 'Pagos', big: d.bills.length ? `${paidBills}/${d.bills.length}` : '—', sub: nextPayBill ? `${nextPayBill.bill.name} ${nextPayBill.daysLeft <= 0 ? 'hoy' : `en ${nextPayBill.daysLeft} d`}` : d.bills.length ? 'pagados' : 'agrega pagos', Icon: CalendarClock, col: '#2F6BFF', fg: '#FFFFFF', solid: true },
    { to: '/mercado', name: 'Mercado', big: market.items.length ? `${checkedItems}/${market.items.length}` : '—', sub: buyer ? `${buyer} compra` : synced ? 'en vivo · carrito' : market.items.length ? 'en el carrito' : 'arma tu lista', Icon: ShoppingCart, col: '#FF8A3D', fg: '#111216', solid: true },
    { to: '/nomina', name: 'Nómina', big: payDays == null ? '—' : payDays === 0 ? 'Hoy' : `${payDays} ${payDays === 1 ? 'día' : 'días'}`, sub: payDays == null ? 'configúrala' : 'para tu pago', Icon: Briefcase, col: '#8B6CFF', fg: '#FFFFFF', solid: true },
    { to: '/prestamos', name: 'Préstamos', big: loanNet === 0 ? '$0' : short(Math.abs(loanNet)), sub: loanNet > 0 ? 'a tu favor' : loanNet < 0 ? 'debes' : 'a paz y salvo', Icon: HandCoins, col: '#22C55E', fg: '#111216', solid: false },
    { to: '/finanzas?tab=metas', name: 'Metas', big: `${Math.round(goalPct)} %`, sub: goal ? goal.name : d.goals.length ? `${d.goals.length} metas` : 'crea una', Icon: Target, col: '#FF5A5F', fg: '#FFFFFF', solid: false },
  ];

  const tip = tips[tipI % tips.length];
  const listen = () => {
    haptic('light');
    if (talking) { stopSpeaking(); setTalking(false); return; }
    setTalking(true); speak(tip.text, () => setTalking(false));
  };

  return (
    <div className="overscroll-none">
      {/* 0. Encabezado: menú, saludo con la fecha, avisos y tu inicial */}
      <div className="flex items-center gap-2.5 h-12">
        <button data-tour="menu" onClick={openMenu} aria-label="Abrir menú" className="w-11 h-11 shrink-0 rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] flex items-center justify-center text-white active:scale-95 transition-transform"><Menu size={20} /></button>
        <div className="flex-1 min-w-0">
          <p className="text-[12px] text-slate-400 leading-4">{`${DAYS[now.getDay()][0].toUpperCase()}${DAYS[now.getDay()].slice(1)} ${now.getDate()} de ${MONTHS[now.getMonth()]}`}</p>
          <h1 className="v3-head text-[20px] leading-6 font-semibold text-white truncate">{name ? `Hola, ${name}` : 'Hola'}{season ? ` ${season.emoji}` : ''}</h1>
        </div>
        <NotificationBell />
        <Link to="/ajustes" aria-label={name ? `${name}, tus ajustes` : 'Tus ajustes'} className="w-11 h-11 shrink-0 rounded-full bg-[#C6F432] text-[#111216] text-[17px] font-bold flex items-center justify-center">{(name?.trim()[0] ?? 'M').toUpperCase()}</Link>
      </div>

      {/* 2. Tarjeta negra: lo que te queda */}
      <motion.div data-tour="home-hero" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
        className="theme-dark v3-hero relative z-[1] mt-3 rounded-[28px] px-[18px] pt-4 pb-3.5 overflow-hidden">
        <div className="flex items-center gap-2 text-[13px] text-[#A1A6B4] pr-12">
          <span className="truncate">{base > 0 ? (left >= 0 ? (cycle.isCalendar ? 'Te queda este mes' : 'Te queda este ciclo') : 'Gastaste de más') : 'Gastos del mes'}</span>
          <span className="shrink-0 h-[22px] px-2 rounded-full bg-[#C6F432]/15 text-[#C6F432] text-[11.5px] font-bold flex items-center">
            {delta != null ? `${delta > 0 ? '+' : ''}${Math.round(delta)} % gasto vs. ${d.prevCycle.short}` : cycle.isCalendar ? `${cycle.label[0].toUpperCase()}${cycle.label.slice(1)}` : cycle.label}
          </span>
        </div>
        <CountUp value={base > 0 ? Math.abs(left) : s.expense} className={`v3-head block text-[32px] leading-tight font-semibold tracking-tight mt-0.5 ${base > 0 && left < 0 ? 'text-[#FF8A8E]' : 'text-[#FFFFFF]'}`} />
        <div className="absolute top-3.5 right-3.5 flex gap-1.5">
          <button onClick={() => setAmountsHidden(!amountsHidden())} aria-label={amountsHidden() ? 'Mostrar saldos' : 'Ocultar saldos'} aria-pressed={amountsHidden()} className="w-[38px] h-[38px] rounded-full bg-white/10 flex items-center justify-center text-[#FFFFFF]">{amountsHidden() ? <EyeOff size={16} /> : <Eye size={16} />}</button>
          <Link to="/analisis" aria-label="Ver análisis del mes" className="w-[38px] h-[38px] rounded-full bg-white/10 flex items-center justify-center text-[#FFFFFF]"><ArrowUpRight size={17} /></Link>
        </div>
        <svg width="100%" height={GH + 6} viewBox={`0 -3 ${W} ${GH + 6}`} preserveAspectRatio="none" aria-hidden="true" className="block mt-1 overflow-visible">
          <defs><linearGradient id="v3hg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#C6F432" stopOpacity="0.35" /><stop offset="100%" stopColor="#C6F432" stopOpacity="0" /></linearGradient></defs>
          <path d={area} fill="url(#v3hg)" />
          <path d={line} fill="none" stroke="#C6F432" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <circle cx={last[0]} cy={last[1]} r="4.5" fill="#C6F432" stroke="#111216" strokeWidth="2" />
        </svg>
        <div className="flex gap-1.5 mt-2 text-[12px] text-[#FFFFFF]">
          <span className="h-7 px-2.5 rounded-full bg-white/[0.08] flex items-center gap-1 whitespace-nowrap"><ArrowUp size={13} strokeWidth={2.6} className="text-[#4ADE80]" aria-hidden="true" />Entró {short(s.income)}</span>
          <span className="h-7 px-2.5 rounded-full bg-white/[0.08] flex items-center gap-1 whitespace-nowrap"><ArrowDown size={13} strokeWidth={2.6} className="text-[#FF5A5F]" aria-hidden="true" />Salió {short(s.expense)}</span>
          {base > 0
            ? <span className="ml-auto h-7 px-2.5 rounded-full bg-[#C6F432] text-[#111216] font-bold flex items-center whitespace-nowrap">Hoy {short(perDayAllowed)}</span>
            : <button onClick={openAssistant} className="ml-auto h-7 px-2.5 rounded-full bg-[#C6F432] text-[#111216] font-bold flex items-center whitespace-nowrap">Dime tu sueldo</button>}
        </div>
      </motion.div>

      <div data-tour="home-icons">
        {/* 3. Botones redondos */}
        <div className="mt-3.5 flex justify-between px-0.5">
          <Action icon={Minus} label="Gasto" onClick={() => openQuickAdd('expense')} color="#FF5A5F" />
          <Action icon={Plus} label="Ingreso" onClick={() => openQuickAdd('income')} color="#22C55E" />
          <Action icon={Mic} label="Dictar" onClick={() => window.dispatchEvent(new CustomEvent('mf:quick-add', { detail: 'voice' }))} color="#8BB61E" />
          <Action icon={ScanLine} label="Escanear" to="/escaner" color="#2F6BFF" />
          <Action icon={CreditCard} label="Tarjetas" to="/tarjetas" color="#8B6CFF" />
        </div>

        {/* 4. Tus módulos: 6 cuadros con su dato en vivo */}
        <div className="flex items-center justify-between mt-5 mb-2.5 px-0.5"><p className="v3-head text-[16px] font-semibold text-white">Tus módulos</p></div>
        <div className="grid grid-cols-3 gap-2">
          {modules.map(m => (
            <Link key={m.to} to={m.to} className={`h-[98px] rounded-[22px] p-3 flex flex-col justify-between active:scale-[0.97] transition-transform min-w-0 ${m.solid ? '' : 'bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)]'}`} style={m.solid ? { background: m.col, color: m.fg } : undefined}>
              <span className="flex justify-between items-center gap-1">
                <span className="w-7 h-7 rounded-full flex items-center justify-center shrink-0" style={m.solid ? { background: m.fg === '#111216' ? 'rgba(17,18,22,0.12)' : 'rgba(255,255,255,0.2)' } : { background: `${m.col}26`, color: m.col }}><m.Icon size={15} strokeWidth={2.3} /></span>
                <span className={`text-[11px] font-bold truncate ${m.solid ? 'opacity-85' : 'text-slate-400'}`}>{m.name}</span>
              </span>
              <span className="min-w-0"><b className={`v3-head block text-[17px] leading-5 truncate ${m.solid ? '' : 'text-white'}`}>{m.big}</b><span className={`block text-[10.5px] truncate ${m.solid ? 'opacity-80' : 'text-slate-400'}`}>{m.sub}</span></span>
            </Link>
          ))}
        </div>
      </div>

      {/* 5. Kai te guía */}
      <div className="theme-dark mt-3 h-16 rounded-full pl-1.5 pr-2 flex items-center gap-2.5 bg-gradient-to-r from-[#0A1A44] to-[#14306E] text-[#EAF3FF]">
        <Link to="/kai" aria-label="Habla con Kai" className="w-[52px] h-[52px] shrink-0 rounded-full bg-[radial-gradient(circle_at_50%_40%,#1C3F86_0%,#050C24_100%)] flex items-center justify-center"><HoloKai size={38} talking={talking} /></Link>
        <button onClick={() => { haptic('light'); stopSpeaking(); setTalking(false); if (tip.action) tip.action(); else setTipI(x => x + 1); }} className="flex-1 min-w-0 text-left text-[12.5px] leading-snug line-clamp-2" aria-live="polite">
          <b>Kai:</b> {tip.text}
        </button>
        <button onClick={listen} aria-pressed={talking} aria-label={talking ? 'Callar a Kai' : 'Escuchar a Kai'} className="w-11 h-11 shrink-0 rounded-full bg-[#C6F432] text-[#111216] flex items-center justify-center">{talking ? <VolumeX size={19} /> : <Volume2 size={19} />}</button>
      </div>

      {/* 3. Para hoy */}
      <div data-tour="home-hoy">
        <p className="v3-head text-[16px] font-semibold text-white mt-5 mb-2.5 px-0.5">Para hoy</p>
        <div className="space-y-3">
          {hoy.slice(0, 3).map((h, i) => <motion.div key={h.key} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.06 }}>{h.node}</motion.div>)}
        </div>
      </div>

      {/* 4. Análisis completo */}
      <Link to="/analisis" className="flex items-center justify-center gap-1 mt-2 py-1 text-[13px] font-extrabold text-brand-lime">
        Ver análisis completo{hoy.length > 3 ? ` · ${hoy.length - 3} más` : ''} <ChevronRight size={15} />
      </Link>

      {/* 5. Sello de confianza */}
      <Link to="/confianza" className="mt-4 flex items-center gap-3 rounded-2xl px-3.5 py-3 bg-brand-lime/[0.08] ring-1 ring-brand-lime/30">
        <span className="text-2xl" aria-hidden="true">🛡️</span>
        <span className="flex-1"><span className="block text-[13px] font-extrabold text-white">No somos un banco · nunca te pedimos claves</span><span className="block text-[11.5px] font-extrabold text-brand-lime">¿Por qué confiar? ›</span></span>
      </Link>
    </div>
  );
}

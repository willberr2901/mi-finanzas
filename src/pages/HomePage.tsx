/**
 * ════════════════════════════════════════════════════════════════════
 * 🏠 PANTALLA INICIO (diseño tecnológico V2)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace:
 *   0. Kai holograma te guía: dice el consejo del momento y lo lee en voz alta.
 *   1. Círculos en vivo: gastado · días · ahorro, cuánto te queda, cuánto puedes
 *      gastar por día y, si tienes hogar, lo último que pasó en él.
 *   2. 4 tarjetas 3D (Pagos, Mercado, Metas, Escáner) + atajos (Gasto, Ingreso,
 *      Alcancía, Análisis).
 *   3. "Para hoy": máximo 3 avisos (1–3 según el alto del celular), lo más urgente primero.
 *   4. "Ver análisis completo" → pantalla Análisis del mes.
 * Mientras carga se ve el esqueleto.
 * Si lo cambias: los cálculos están en services/useMonthData.ts.
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, EyeOff, ChevronRight, CalendarDays, CalendarClock, ShoppingCart, Target, ScanLine, type LucideIcon } from 'lucide-react';
import ModuleHeader from '../components/ui/ModuleHeader';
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
import KaiGuide from '../components/v2/KaiGuide';
import LiveRings, { RING_COLORS } from '../components/v2/LiveRings';
import { timeAgo } from '../components/v2/timeAgo';
import { useHousehold } from '../services/household/householdSync';
import { useMarket } from '../services/market/marketStore';
import { getActivity } from '../services/notificationService';
import type { KaiMood } from '../components/assistant/Kai';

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

/** Cuántos avisos de "Para hoy" caben sin tener que bajar (y si los íconos van compactos). */
function useFit() {
  const calc = () => { const h = window.innerHeight; return { items: h >= 800 ? 3 : h >= 720 ? 2 : 1, compact: h < 700 }; };
  const [fit, setFit] = useState(calc);
  useEffect(() => { const on = () => setFit(calc()); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, []);
  return fit;
}

interface Hoy { key: string; node: ReactNode }
function HoyRow({ emoji, bg, title, sub, action, onClick, to }: { emoji: ReactNode; bg: string; title: ReactNode; sub: ReactNode; action?: string; onClick?: () => void; to?: string }) {
  const inner = (
    <>
      <span className={`w-10 h-10 rounded-[13px] flex items-center justify-center text-[19px] shrink-0 ${bg}`} aria-hidden="true">{emoji}</span>
      <span className="flex-1 min-w-0"><span className="block text-[#EAF3FF] font-bold text-[13.5px] truncate">{title}</span><span className="block text-[11.5px] text-[#9FB4DC] truncate">{sub}</span></span>
      {action ? <span className="shrink-0 rounded-full bg-[#C6F432] text-[#071236] text-xs font-extrabold px-3 py-2">{action}</span> : <ChevronRight size={18} className="text-[#5E77AD] shrink-0" />}
    </>
  );
  const cls = 'theme-dark card3d card3d-tap w-full flex items-center gap-3 rounded-[20px] p-3 text-left';
  return to ? <Link to={to} className={cls}>{inner}</Link> : <button onClick={onClick} className={cls}>{inner}</button>;
}

/** Tarjeta 3D de Inicio: ícono con degradado, nombre, una pista y una barrita de avance. */
function Tile({ to, label, hint, pct, icon: Icon, from, toC }: { to: string; label: string; hint: string; pct?: number; icon: LucideIcon; from: string; toC: string }) {
  return (
    <Link to={to} className="theme-dark card3d card3d-tap snow-cap block rounded-[22px] p-3.5 min-h-[112px]">
      <span className="w-10 h-10 rounded-[13px] flex items-center justify-center text-[#071236]" style={{ background: `linear-gradient(135deg, ${from}, ${toC})`, boxShadow: `0 0 16px ${from}55` }}>
        <Icon size={20} strokeWidth={2.3} aria-hidden="true" />
      </span>
      <span className="block mt-2.5 text-[15px] font-bold text-[#EAF3FF]">{label}</span>
      <span className="block text-[11.5px] text-[#9FB4DC] truncate">{hint}</span>
      {pct !== undefined && (
        <span className="block mt-2 h-1.5 rounded-full bg-white/[0.08] overflow-hidden" aria-hidden="true">
          <span className="block h-full rounded-full" style={{ width: `${Math.round(Math.min(100, Math.max(0, pct)))}%`, background: `linear-gradient(90deg, ${from}, ${toC})`, boxShadow: `0 0 10px ${from}` }} />
        </span>
      )}
    </Link>
  );
}

export default function HomePage() {
  const d = useMonthData();
  const { s, plan, base, left, rings, perDayAllowed, payInfo, upcoming, cycle, tx, loaded, prefs, daysLeft, savingTarget, savedNow } = d;
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const fit = useFit();
  const season = useSeason();
  const name = localStorage.getItem('miFinanzasUserName');
  const now = new Date();
  const { household, status: syncStatus } = useHousehold();
  const market = useMarket();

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
  useEffect(() => {
    if (!loaded || !(base > 0 && left >= 0)) return;
    const n = new Date();
    try { localStorage.setItem('mf_hoy', JSON.stringify({ d: `${n.getFullYear()}-${n.getMonth()}-${n.getDate()}`, t: formatCOP(perDayAllowed) })); } catch { /* sin almacenamiento */ }
  }, [loaded, base, left, perDayAllowed]);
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
  if (urgentBill) hoy.push({ key: 'pago', node: <HoyRow emoji="📅" bg={urgentBill.state === 'vencido' || urgentBill.state === 'hoy' ? 'bg-rose-500/20' : 'bg-amber-500/15'} title={`${urgentBill.bill.name} ${urgentBill.daysLeft < 0 ? 'está vencido' : urgentBill.daysLeft === 0 ? 'vence hoy' : urgentBill.daysLeft === 1 ? 'vence mañana' : `vence en ${urgentBill.daysLeft} días`}`} sub={formatCOP(urgentBill.bill.amount)} action="Pagar" to="/pagos" /> });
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

  // ── Tarjetas 3D ──
  const billsPaid = d.bills.filter(b => b.paid).length;
  const pendingItems = market.items.filter(i => !i.checked).length;
  const checkedItems = market.items.length - pendingItems;
  const tiles = [
    { to: '/pagos', label: 'Pagos', icon: CalendarClock, from: '#7FE8FF', toC: '#2E7BFF',
      hint: upcoming.length ? `${upcoming.length} por pagar` : d.bills.length ? 'Todo al día' : 'Agrega tus pagos fijos', pct: d.bills.length ? (billsPaid / d.bills.length) * 100 : undefined },
    { to: '/mercado', label: 'Mercado', icon: ShoppingCart, from: '#E4FF8A', toC: '#5FCB3A',
      hint: market.items.length ? `${checkedItems} de ${market.items.length}${household ? ' · compartido' : ''}` : 'Arma tu lista', pct: market.items.length ? (checkedItems / market.items.length) * 100 : undefined },
    { to: '/finanzas?tab=metas', label: 'Metas', icon: Target, from: '#FFE08A', toC: '#FF9B4A',
      hint: savingTarget > 0 ? `Ahorro ${Math.round(Math.min(100, (savedNow / savingTarget) * 100))} %` : 'Ponle meta a tu ahorro', pct: savingTarget > 0 ? (savedNow / savingTarget) * 100 : undefined },
    { to: '/escaner', label: 'Escáner', icon: ScanLine, from: '#FFB3D1', toC: '#8B6CFF', hint: 'Lee tus facturas' },
  ];
  const shortcuts: { emoji: string; label: string; to?: string; onClick?: () => void }[] = [
    { emoji: '➖', label: 'Gasto', onClick: () => openQuickAdd('expense') },
    { emoji: '➕', label: 'Ingreso', onClick: () => openQuickAdd('income') },
    { emoji: '🪙', label: 'Alcancía', to: '/finanzas?tab=metas&alcancia=1' },
    { emoji: '📊', label: 'Análisis', to: '/analisis' },
  ];

  // ── Lo último del hogar (para la tarjeta en vivo) ──
  const lastHome = household ? getActivity().find(a => a.kind === 'hogar') : undefined;
  const synced = !!household && (syncStatus === 'ok' || syncStatus === 'syncing');

  // 🤖 Kai reacciona a tu plata (cuando no está hablando)
  const hourNow = now.getHours();
  const streak = streakDays(tx);
  const kaiState: { mood: KaiMood; badge?: string } =
    salary ? { mood: 'celebra', badge: '🎉' }
    : worst?.level === 'over' ? { mood: 'calma', badge: '💧' }
    : hourNow >= 22 || hourNow < 5 ? { mood: 'calma', badge: '😴' }
    : streak >= 3 ? { mood: 'feliz', badge: `🔥${streak}` }
    : { mood: 'feliz' };

  return (
    <div className="overscroll-none">
      <ModuleHeader module="inicio" title={`${name ? `Hola, ${name}` : 'Mi Finanzas'}${season ? ` ${season.emoji}` : ''}`}
        subtitle={`${DAYS[now.getDay()][0].toUpperCase()}${DAYS[now.getDay()].slice(1)} ${now.getDate()} de ${MONTHS[now.getMonth()]}`} hideIcon />

      {/* 0. Kai te guía */}
      <KaiGuide tips={tips} onKai={openAssistant} badge={kaiState.badge} />

      {/* 1. Círculos en vivo */}
      <motion.div data-tour="home-hero" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
        className={`theme-dark card3d relative overflow-hidden rounded-[28px] ${fit.compact ? 'p-3.5' : 'p-4'}`}>
        <div aria-hidden="true" className="pointer-events-none absolute -top-16 -right-16 w-48 h-48 rounded-full bg-[#3FD0FF]/10 blur-2xl" />
        <div className="relative flex items-center gap-2 mb-1">
          {household
            ? <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C6F432]/12 ring-1 ring-[#C6F432]/35 px-2.5 py-1 text-[11px] font-bold text-[#C6F432] truncate"><span className={`w-1.5 h-1.5 rounded-full ${synced ? 'bg-[#C6F432] v2-live' : 'bg-[#FFB38A]'}`} aria-hidden="true" />{synced ? 'En vivo' : 'Conectando'} · {household.name}</span>
            : <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] ring-1 ring-white/10 px-2.5 py-1 text-[11px] text-[#CFE0FF]"><CalendarDays size={12} className="text-[#7FE8FF]" />{cycle.isCalendar ? `${cycle.label[0].toUpperCase()}${cycle.label.slice(1)}` : cycle.label}</span>}
          <button onClick={() => setAmountsHidden(!amountsHidden())} aria-label={amountsHidden() ? 'Mostrar saldos' : 'Ocultar saldos'} aria-pressed={amountsHidden()} className="ml-auto w-8 h-8 shrink-0 rounded-full bg-white/[0.08] ring-1 ring-white/10 flex items-center justify-center text-[#EAF3FF]">{amountsHidden() ? <EyeOff size={14} /> : <Eye size={14} />}</button>
        </div>
        <div className="relative flex items-center gap-3">
          <LiveRings rings={rings} size={fit.compact ? 150 : 168}>
            <span className="text-[10.5px] text-[#9FB4DC] leading-tight">{base > 0 ? (left >= 0 ? (cycle.isCalendar ? 'Te queda este mes' : 'Te queda este ciclo') : 'Gastaste de más') : 'Gastos del mes'}</span>
            <CountUp value={base > 0 ? Math.abs(left) : s.expense} className={`block text-[19px] leading-tight font-extrabold tracking-tight font-['Space_Grotesk',Inter,sans-serif] ${base > 0 ? (left >= 0 ? 'text-[#C6F432] v2-glow-text' : 'text-[#FF7A8A]') : 'text-[#EAF3FF]'}`} />
          </LiveRings>
          <div className="flex-1 min-w-0 space-y-1.5">
            {rings.map((r, i) => (
              <div key={r.label} className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: i === 0 && r.pct > 100 ? '#FF7A8A' : RING_COLORS[i], boxShadow: `0 0 8px ${RING_COLORS[i]}` }} aria-hidden="true" />
                <span className="text-[12px] text-[#CFE0FF] flex-1 truncate">{r.label}</span>
                <span className="text-[13px] font-bold text-[#EAF3FF]">{Math.round(r.pct)}%</span>
              </div>
            ))}
            {base > 0
              ? <p className="text-[12px] text-[#EAF3FF] pt-1">Puedes gastar <b className="text-[#C6F432]">{formatCOP(perDayAllowed)}/día</b></p>
              : <button onClick={openAssistant} className="pt-1 text-[12px] font-bold text-[#C6F432] text-left">+ Dime tu sueldo y lleno los círculos ›</button>}
          </div>
        </div>
        <div className="relative flex items-center gap-2 mt-2 pt-2.5 border-t border-white/[0.08] text-[11px] text-[#9FB4DC]">
          {lastHome
            ? <><span className="w-1.5 h-1.5 rounded-full bg-[#3FD0FF] shrink-0" aria-hidden="true" /><span className="truncate"><b className="text-[#EAF3FF] font-semibold">{lastHome.title}</b> · {timeAgo(lastHome.at)}</span></>
            : <span className="truncate">{payInfo}</span>}
          <span className="ml-auto shrink-0">Salió {formatCOP(s.expense)}</span>
        </div>
      </motion.div>

      {/* 2. Tarjetas 3D y atajos */}
      <div data-tour="home-icons">
        <motion.div className="grid grid-cols-2 gap-3 mt-4" initial="h" animate="s" variants={{ s: { transition: { staggerChildren: 0.05 } } }}>
          {tiles.map(t => <motion.div key={t.label} variants={{ h: { opacity: 0, y: 12 }, s: { opacity: 1, y: 0 } }}><Tile {...t} /></motion.div>)}
        </motion.div>
        <div className="grid grid-cols-4 gap-2 mt-3.5">
          {shortcuts.map(a => {
            const inner = <><span className="text-[17px] leading-none" aria-hidden="true">{a.emoji}</span><span className="text-[11px] font-bold text-[#EAF3FF]">{a.label}</span></>;
            const cls = 'h-11 rounded-full bg-white/[0.06] ring-1 ring-[#7FE3FF]/15 flex items-center justify-center gap-1.5 active:scale-95 transition-transform';
            return a.to ? <Link key={a.label} to={a.to} className={cls}>{inner}</Link> : <button key={a.label} onClick={a.onClick} className={cls}>{inner}</button>;
          })}
        </div>
      </div>

      {/* 3. Para hoy */}
      <div data-tour="home-hoy">
        <p className={`text-[11px] font-extrabold tracking-[.14em] text-[#7F93BF] ${fit.compact ? 'mt-4 mb-2' : 'mt-5 mb-2.5'} px-0.5`}>PARA HOY</p>
        <div className="space-y-3">
          {hoy.slice(0, fit.items).map((h, i) => <motion.div key={h.key} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.06 }}>{h.node}</motion.div>)}
        </div>
      </div>

      {/* 4. Análisis completo */}
      <Link to="/analisis" className="flex items-center justify-center gap-1 mt-2 py-1 text-[13px] font-extrabold text-brand-lime">
        Ver análisis completo{hoy.length > fit.items ? ` · ${hoy.length - fit.items} más` : ''} <ChevronRight size={15} />
      </Link>

      {/* 5. Sello de confianza */}
      <Link to="/confianza" className="mt-4 flex items-center gap-3 rounded-2xl px-3.5 py-3 bg-brand-lime/[0.08] ring-1 ring-brand-lime/30">
        <span className="text-2xl" aria-hidden="true">🛡️</span>
        <span className="flex-1"><span className="block text-[13px] font-extrabold text-white">No somos un banco · nunca te pedimos claves</span><span className="block text-[11.5px] font-extrabold text-brand-lime">¿Por qué confiar? ›</span></span>
      </Link>
    </div>
  );
}

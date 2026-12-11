/**
 * ════════════════════════════════════════════════════════════════════
 * 📊 ANÁLISIS DEL MES (V3 ronda 3: "Tus gastos" + "Presupuestos")
 * ────────────────────────────────────────────────────────────────────
 * Qué hace, de arriba abajo:
 *   1. Tarjeta negra "Tus gastos": Semana / Mes / Año con barras; marca el día
 *      (o semana, o mes) con más gasto y dice a cuánto cerrarías el mes.
 *   2. ¿En qué se va la plata?: círculo por categoría (CategoryDonut).
 *   3. Presupuestos: una barra por categoría con lo gastado, lo que queda al día
 *      y cuántos movimientos lleva. Coral si te pasaste. Kai da un consejo.
 *   4. Pagos del mes en filas, mercado y metas, créditos y salud financiera.
 * Dónde se ve: Finanzas → botón azul Análisis, o Inicio.
 * Si lo cambias: Solo lee datos; no guarda nada.
 * ════════════════════════════════════════════════════════════════════
 */
import { useState } from 'react';
import CategoryDonut from '../components/finance/CategoryDonut';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight, FileText, ShoppingCart, Target, Landmark } from 'lucide-react';
import HealthCard from '../components/home/HealthCard';
import ModuleHeader from '../components/ui/ModuleHeader';
import Kai from '../components/assistant/Kai';
import { formatCOP, parseLocalDate, todayISO } from '../utils/format';
import { getMarketHistory } from '../utils/marketHistory';
import { listItems, getBudget, estimateList } from '../services/market/marketStore';
import { usePageTour } from '../components/tour/Tour';
import { useMonthData } from '../services/useMonthData';
import { openBudgetCalc } from '../services/budgetPlan';
import MonthRecapCard from '../components/home/MonthRecap';
import BackupReminder from '../components/home/BackupReminder';
import { haptic } from '../utils/haptics';

const short = (n: number) => n >= 1e6 ? `$${(n / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 1 })} M` : n >= 1e3 ? `$${Math.round(n / 1e3)} mil` : formatCOP(n);
const Card = ({ children, className = '', ...rest }: any) => (
  <section className={`rounded-[26px] bg-surface p-4 shadow-[0_4px_14px_rgba(16,24,40,0.06)] ${className}`} {...rest}>{children}</section>
);
const Head = ({ children, to, link }: { children: React.ReactNode; to?: string; link?: string }) => (
  <div className="flex items-center justify-between mb-3">
    <h2 className="v3-head text-[16px] font-semibold text-white">{children}</h2>
    {to && <Link to={to} className="text-[12.5px] text-slate-400 font-semibold flex items-center">{link}<ChevronRight size={14} /></Link>}
  </div>
);
const DAY = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

/** Todo el análisis (sin cabecera). Se usa en /analisis y en Finanzas → Análisis. */
export function AnalysisContent() {
  const { tx, goals, bills, debts, cycle, daysLeft, s, health, upcoming, debtLeft, prefs } = useMonthData();
  const [range, setRange] = useState<'semana' | 'mes' | 'año'>('semana');
  usePageTour('analisis', [
    { target: 'an-gastos', title: 'Tus gastos', text: 'Cambia entre Semana, Mes y Año. La barra lima es el día (o semana, o mes) en que más gastaste.' },
    { target: 'home-budgets', title: 'Tus presupuestos', text: 'Una barra por categoría: cuánto llevas, cuánto te queda al día y si te pasaste.' },
  ]);

  // ─── 1. Barras según el rango ───
  const expenses = tx.filter(t => t.type === 'expense');
  const today = parseLocalDate(todayISO());
  const sumBetween = (a: Date, b: Date) => expenses.filter(t => { const d = parseLocalDate(t.date); return d >= a && d < b; }).reduce((x, t) => x + t.amount, 0);
  const bars: { label: string; value: number; now: boolean }[] = range === 'semana'
    ? Array.from({ length: 7 }, (_, i) => { const d = new Date(today); d.setDate(d.getDate() - 6 + i); const e = new Date(d); e.setDate(e.getDate() + 1); return { label: i === 6 ? 'Hoy' : DAY[d.getDay()], value: sumBetween(d, e), now: i === 6 }; })
    : range === 'mes'
      ? (() => { const out: { label: string; value: number; now: boolean }[] = []; const st = new Date(cycle.start); let w = 1; while (st <= today) { const e = new Date(st); e.setDate(e.getDate() + 7); out.push({ label: `Sem ${w}`, value: sumBetween(st, e), now: e > today }); st.setDate(st.getDate() + 7); w++; } return out; })()
      : s.months.map(m => ({ label: m.label, value: m.value, now: m.current }));
  const total = bars.reduce((a, b) => a + b.value, 0);
  const max = Math.max(1, ...bars.map(b => b.value));
  const peak = bars.reduce((p, b) => (b.value > p.value ? b : p), bars[0]);

  // ─── 3. Presupuestos ───
  const spentBy = new Map<string, { v: number; n: number }>();
  for (const t of s.cur) if (t.type === 'expense') { const c = spentBy.get(t.category) ?? { v: 0, n: 0 }; c.v += t.amount; c.n += 1; spentBy.set(t.category, c); }
  const rows = Object.entries(prefs.budgets).filter(([, v]) => v > 0).map(([cat, limit]) => {
    const sp = spentBy.get(cat) ?? { v: 0, n: 0 };
    return { cat, limit, spent: sp.v, n: sp.n, pct: (sp.v / limit) * 100, left: limit - sp.v };
  }).sort((a, b) => b.pct - a.pct);
  const bTotal = rows.reduce((a, r) => a + r.limit, 0), bSpent = rows.reduce((a, r) => a + r.spent, 0);
  const worst = rows.find(r => r.left < 0);
  const weeksLeft = Math.max(1, Math.ceil(daysLeft / 7));
  const tip = worst ? `${worst.cat} se pasó ${formatCOP(-worst.left)}. Si le bajas ${formatCOP(Math.ceil(-worst.left / weeksLeft / 1000) * 1000)} por semana a lo demás, cierras ${cycle.label} en verde.`
    : rows.length ? `Vas dentro de tus límites. Te quedan ${formatCOP(Math.max(0, bTotal - bSpent))} para ${daysLeft} días.` : '';

  // ─── 4. Pagos, mercado, metas ───
  const billTotal = bills.reduce((a, b) => a + (b.payment?.amount ?? b.bill.amount), 0);
  const billPaid = bills.filter(b => b.paid).reduce((a, b) => a + (b.payment?.amount ?? 0), 0);
  const billPct = billTotal ? Math.round((billPaid / billTotal) * 100) : 0;
  const marketList = listItems();
  const marketBudget = getBudget();
  const listTotal = estimateList(marketList).total;
  const lastMarket = getMarketHistory()[0];

  return (
    <div className="space-y-4">
      {/* Tu mes en tres números */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { l: 'Gastaste', v: short(s.expense), sub: s.expenseDelta == null ? cycle.label : `${s.expenseDelta > 0 ? '+' : '−'}${Math.abs(Math.round(s.expenseDelta))} % vs anterior`, tone: s.expenseDelta == null ? '' : s.expenseDelta > 0 ? 'text-[#FF5A5F]' : 'text-[#16A34A]' },
          { l: 'Por día', v: short(s.expense / Math.max(1, Math.round((Date.now() - cycle.start.getTime()) / 86400000) + 1)), sub: 'promedio', tone: '' },
          { l: 'Cerrarías', v: short(s.projection), sub: 'a este ritmo', tone: '' },
        ].map(x => (
          <div key={x.l} className="rounded-[18px] bg-surface p-2.5 shadow-[0_4px_14px_rgba(16,24,40,0.06)] min-w-0">
            <p className="text-[11px] text-slate-400">{x.l}</p>
            <p className="v3-head text-[16px] font-semibold text-white truncate">{x.v}</p>
            <p className={`text-[10.5px] truncate ${x.tone || 'text-slate-400'}`}>{x.sub}</p>
          </div>
        ))}
      </div>

      {/* 1. Tus gastos */}
      <div data-tour="an-gastos" className="theme-dark rounded-[28px] bg-[#111216] p-4 text-[#FFFFFF]">
        <div className="flex h-10 p-1 rounded-full bg-white/[0.08]" role="tablist" aria-label="Ver por">
          {(['semana', 'mes', 'año'] as const).map(r => (
            <button key={r} role="tab" aria-selected={range === r} onClick={() => { haptic('light'); setRange(r); }} className="relative flex-1 rounded-full text-[13px] font-semibold capitalize">
              {range === r && <motion.span layoutId="an-range" className="absolute inset-0 rounded-full bg-[#C6F432]" transition={{ type: 'spring', damping: 26, stiffness: 300 }} />}
              <span className={`relative ${range === r ? 'text-[#111216]' : 'text-[#C9CDD6]'}`}>{r === 'mes' ? (cycle.isCalendar ? 'Mes' : 'Ciclo') : r}</span>
            </button>
          ))}
        </div>
        <p className="mt-4 text-[13px] text-[#A1A6B4]">{range === 'semana' ? 'Gastaste en los últimos 7 días' : range === 'mes' ? `Gastaste en ${cycle.label}` : 'Gastaste en los últimos 6 meses'}</p>
        <p className="v3-head text-[32px] font-semibold leading-tight">{formatCOP(total)}</p>
        {peak && peak.value > 0 && <p className="text-[12.5px] text-[#C6F432] font-semibold">{range === 'semana' ? 'Día' : range === 'mes' ? 'Semana' : 'Mes'} con más gasto: {peak.label === 'Hoy' ? 'hoy' : peak.label} · {short(peak.value)}</p>}
        <div className="mt-4 flex items-end gap-2 h-[120px]" role="img" aria-label={bars.map(b => `${b.label} ${formatCOP(b.value)}`).join(', ')}>
          {bars.map((b, i) => (
            <div key={b.label + i} className="flex-1 h-full flex flex-col items-center justify-end gap-1.5">
              <motion.div className={`w-full rounded-[10px] ${b === peak && b.value > 0 ? 'bg-[#C6F432]' : 'bg-white/[0.14]'}`}
                initial={{ height: 0 }} animate={{ height: `${Math.max(b.value ? 8 : 3, (b.value / max) * 100)}%` }} transition={{ type: 'spring', damping: 18, delay: i * 0.04 }} />
              <span className={`text-[11px] ${b.now ? 'text-[#FFFFFF] font-bold' : 'text-[#A1A6B4]'}`}>{b.label}</span>
            </div>
          ))}
        </div>
        {range !== 'semana' && s.expense > 0 && <p className="mt-3 text-[12px] text-[#A1A6B4]">A este ritmo cerrarías {cycle.isCalendar ? cycle.label : 'el ciclo'} en <b className="text-[#FFFFFF]">{formatCOP(s.projection)}</b>{s.prevExpense > 0 ? <> · el anterior fue {formatCOP(s.prevExpense)}</> : null}.</p>}
      </div>

      <MonthRecapCard tx={tx} />
      <BackupReminder txCount={tx.length} />

      {/* 2. En qué se va la plata */}
      <CategoryDonut expenses={s.cur.filter(t => t.type === 'expense')} title="¿En qué se va la plata?" />

      {/* 3. Presupuestos */}
      <Card data-tour="home-budgets">
        <Head to="/ajustes?s=presupuestos" link="Editar">Presupuestos</Head>
        {rows.length ? (
          <>
            <p className="text-[12.5px] text-slate-400">{cycle.label} · faltan {daysLeft} días</p>
            <p className="v3-head text-[22px] font-semibold text-white">{formatCOP(bSpent)} <span className="text-[14px] text-slate-400 font-normal">de {formatCOP(bTotal)}</span></p>
            <div className="mt-4 space-y-4">
              {rows.map((r, i) => {
                const over = r.left < 0, warn = !over && r.pct >= 80;
                const col = over ? '#FF5A5F' : warn ? '#FF8A3D' : '#8B6CFF';
                return (
                  <div key={r.cat}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[14px] font-semibold text-white truncate">{r.cat}</span>
                      <span className="text-[13px] font-bold text-white shrink-0">{formatCOP(r.spent)}</span>
                    </div>
                    <div className="mt-1.5 h-2.5 rounded-full bg-black/[0.06] [html:not(.light)_&]:bg-white/10 overflow-hidden">
                      <motion.div className="h-full rounded-full" style={{ background: col }} initial={{ width: 0 }} animate={{ width: `${Math.min(100, r.pct)}%` }} transition={{ duration: 0.9, delay: 0.1 + i * 0.06 }} />
                    </div>
                    <div className="mt-1 flex justify-between text-[11.5px]">
                      <span className="text-slate-400">{r.n} mov.</span>
                      <span className={over ? 'text-[#FF5A5F] font-semibold' : 'text-slate-400'}>{over ? `Te pasaste de ${formatCOP(r.limit)}` : `Quedan ${formatCOP(r.left)}${daysLeft > 0 ? ` · ${formatCOP(r.left / (daysLeft + 1))}/día` : ''}`}</span>
                    </div>
                  </div>
                );
              })}
            </div>
            {tip && (
              <div className="theme-dark mt-4 rounded-[20px] bg-[#111216] p-3 flex items-center gap-2.5 text-[#FFFFFF]">
                <Kai size={40} mood={worst ? 'pensando' : 'feliz'} />
                <p className="flex-1 text-[12.5px] leading-snug">{tip}</p>
              </div>
            )}
          </>
        ) : (
          <div className="flex items-center gap-3">
            <Kai size={48} mood="pensando" />
            <div className="flex-1"><p className="text-[13.5px] font-semibold text-white">Ponle límite a tus gastos</p><p className="text-[12px] text-slate-400">Lo calculo con lo que gastas y te aviso antes de pasarte.</p></div>
            <button onClick={openBudgetCalc} className="h-10 px-3.5 rounded-full bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216] text-[12.5px] font-semibold shrink-0">Calcular</button>
          </div>
        )}
      </Card>

      {/* 4. Pagos del mes */}
      <Card data-tour="home-pagos">
        <Head to="/pagos" link="Calendario">Pagos del mes</Head>
        {bills.length === 0 ? (
          <Link to="/pagos" className="block rounded-2xl p-3.5 bg-black/[0.03] [html:not(.light)_&]:bg-white/[0.05]">
            <p className="text-white font-semibold text-[14px]">Programa tus pagos fijos</p>
            <p className="text-slate-400 text-[12.5px] mt-0.5">Arriendo, servicios, tarjetas y créditos se repiten solos cada mes y te avisamos antes de que venzan.</p>
          </Link>
        ) : (
          <>
            <div className="flex items-end justify-between">
              <p className="v3-head text-[22px] font-semibold text-white">{billPct}%<span className="text-[13px] text-slate-400 font-normal"> pagado</span></p>
              <p className="text-[12px] text-slate-400">{formatCOP(billPaid)} de {formatCOP(billTotal)}</p>
            </div>
            <div className="h-2.5 rounded-full bg-black/[0.06] [html:not(.light)_&]:bg-white/10 mt-2 overflow-hidden">
              <motion.div className="h-full rounded-full bg-[#2F6BFF] [html:not(.light)_&]:bg-[#C6F432]" initial={{ width: 0 }} animate={{ width: `${billPct}%` }} transition={{ duration: 1 }} />
            </div>
            {upcoming.slice(0, 4).map((b, i) => {
              const urgent = b.state === 'vencido' || b.state === 'hoy';
              return (
                <Link key={b.bill.id} to="/pagos" className={`flex items-center gap-3 py-2.5 ${i ? 'border-t border-black/[0.06] [html:not(.light)_&]:border-white/[0.07]' : 'mt-2'}`}>
                  <span className={`w-11 h-11 rounded-2xl flex flex-col items-center justify-center shrink-0 leading-none ${urgent ? 'bg-[#FF5A5F] text-[#FFFFFF]' : 'bg-black/[0.05] [html:not(.light)_&]:bg-white/[0.08] text-white'}`}>
                    <span className="text-[15px] font-bold">{b.dueDate.getDate()}</span><span className="text-[9px] opacity-80">{b.dueDate.toLocaleDateString('es-CO', { month: 'short' }).replace('.', '')}</span>
                  </span>
                  <span className="flex-1 min-w-0"><span className="block text-[14px] font-semibold text-white truncate">{b.bill.name}</span><span className={`block text-[12px] ${urgent ? 'text-[#FF5A5F]' : 'text-slate-400'}`}>{b.daysLeft < 0 ? 'Vencido' : b.daysLeft === 0 ? 'Vence hoy' : `En ${b.daysLeft} ${b.daysLeft === 1 ? 'día' : 'días'}`}</span></span>
                  <span className="text-[14px] font-bold text-white">{formatCOP(b.bill.amount)}</span>
                </Link>
              );
            })}
          </>
        )}
      </Card>

      {/* 5. Mercado + Metas */}
      <div className="grid grid-cols-2 gap-3">
        <Link to="/mercado" className="rounded-[24px] bg-[#C6F432] text-[#111216] p-4 block">
          <ShoppingCart size={20} />
          <p className="font-semibold text-[14px] mt-2">Mercado</p>
          {listTotal > 0 ? (<><p className="v3-head text-[19px] font-semibold">{short(listTotal)}</p><p className="text-[11.5px] opacity-75">≈ {marketList.length} en la lista{marketBudget ? ` · ${Math.round((listTotal / marketBudget) * 100)} % del presupuesto` : ''}</p></>)
            : lastMarket ? (<><p className="v3-head text-[19px] font-semibold">{short(lastMarket.total)}</p><p className="text-[11.5px] opacity-75">último mercado · {new Date(lastMarket.date).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}</p></>)
            : <p className="text-[12px] opacity-75 mt-1">Arma tu primera lista</p>}
        </Link>
        <Link to="/finanzas?tab=metas" className="rounded-[24px] bg-[#8B6CFF] text-[#FFFFFF] p-4 block">
          <Target size={20} />
          <p className="font-semibold text-[14px] mt-2">Metas</p>
          {goals.length ? goals.slice(0, 2).map(g => {
            const p = Math.min(100, Math.round((g.currentAmount / Math.max(1, g.targetAmount)) * 100));
            return (
              <div key={g.id} className="mt-1.5">
                <div className="flex justify-between text-[11.5px]"><span className="truncate opacity-90">{g.name}</span><span className="font-bold">{p}%</span></div>
                <div className="h-1.5 bg-[#FFFFFF]/25 rounded-full overflow-hidden mt-1"><motion.div className="h-full bg-[#FFFFFF] rounded-full" initial={{ width: 0 }} animate={{ width: `${p}%` }} transition={{ duration: 1, delay: 0.3 }} /></div>
              </div>
            );
          }) : <p className="text-[12px] opacity-80 mt-1">Crea una meta de ahorro</p>}
        </Link>
      </div>

      {/* 6. Créditos + Salud */}
      <div className="grid grid-cols-2 gap-3">
        <Link to="/pagos" className="rounded-[24px] bg-surface p-4 block shadow-[0_4px_14px_rgba(16,24,40,0.06)]">
          <Landmark size={20} className="text-[#FF5A5F]" />
          <p className="text-white font-semibold text-[14px] mt-2">Créditos</p>
          {debts.length ? (<><p className="v3-head text-[19px] font-semibold text-white">{short(debtLeft)}</p><p className="text-[11.5px] text-slate-400">por pagar en {debts.length} crédito{debts.length > 1 ? 's' : ''}</p></>)
            : <p className="text-[12px] text-slate-400 mt-1">Sin créditos en cuotas</p>}
        </Link>
        <HealthCard health={health} cycleLabel={cycle.label} />
      </div>
    </div>
  );
}

export default function AnalysisPage() {
  return (
    <div className="pb-28">
      <ModuleHeader module="analisis" right={
        <Link to="/finanzas?tab=reportes" aria-label="Descargar reporte en PDF o Excel" className="h-10 px-3.5 rounded-full bg-surface text-white text-[12.5px] font-semibold flex items-center gap-1.5 shadow-[0_4px_14px_rgba(16,24,40,0.06)]"><FileText size={15} />PDF</Link>
      } />
      <AnalysisContent />
    </div>
  );
}

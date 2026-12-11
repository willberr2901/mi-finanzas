/**
 * ════════════════════════════════════════════════════════════════════
 * 💰 PANTALLA FINANZAS
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: Pestañas: Movimientos (ingresos y gastos), Metas de ahorro y Reportes (PDF/Excel).
 * Dónde se ve: Menú → Finanzas.
 * Si lo cambias: Los movimientos se guardan en utils/database.ts (tabla transactions).
 * ════════════════════════════════════════════════════════════════════
 */
import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Trash2, Target, ArrowLeftRight, TrendingUp, TrendingDown, Pencil, PiggyBank, FileText, FileSpreadsheet, Loader2 } from 'lucide-react';
import MoneyInput from '../components/ui/MoneyInput';
import { formatCOP, todayISO, parseLocalDate } from '../utils/format';
import type { Transaction, SavingsGoal } from '../utils/database';
import { notify } from '../services/notificationService';
import { db, migrateData } from '../utils/database';
import { format } from 'date-fns';
import { availablePeriods, periodLabel } from '../services/reportPeriods';
import { triggerLocalRules, type RuleAlert } from '../services/financialIntelligence';

import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, guessCategory, segmentOf, SEGMENT_INFO } from '../utils/categories';
import { getPrefs, cycleFor, inCycle } from '../utils/prefs';
import { usePageTour } from '../components/tour/Tour';
import CategoryDonut from '../components/finance/CategoryDonut';
import { shrinkPhoto } from '../utils/photo';
import ModuleHeader from '../components/ui/ModuleHeader';
import WeekBars from '../components/v2/WeekBars';
import NewBadge from '../components/ui/NewBadge';
import PiggyCounter from '../components/goals/PiggyCounter';
import { motion, AnimatePresence } from 'framer-motion';
import { findMatchingBill, markPaidFromTransaction, createBillFromTransaction, RECURRING_CATEGORIES } from '../services/billsService';
import { askConfirm } from '../components/ui/ConfirmDialog';

const categoriesFor = (t: 'income' | 'expense'): readonly string[] => (t === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES);

export default function FinancePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<'transactions' | 'goals' | 'export'>(() => (searchParams.get('tab') === 'metas' ? 'goals' : searchParams.get('tab') === 'reportes' ? 'export' : 'transactions'));
  const [reportPeriod, setReportPeriod] = useState(() => todayISO().slice(0, 7));
  const [exporting, setExporting] = useState<'pdf' | 'csv' | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [piggyOpen, setPiggyOpen] = useState(() => searchParams.get('alcancia') === '1');
  // Enlaces directos desde Inicio (Alcancía): se limpian para que no se repitan al volver
  useEffect(() => { if (searchParams.has('tab') || searchParams.has('alcancia')) setSearchParams({}, { replace: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [txDate, setTxDate] = useState(todayISO());
  const [txType, setTxType] = useState<'income' | 'expense'>('expense');
  const [txAmount, setTxAmount] = useState(0);
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);
  usePageTour('finanzas', [
    { target: 'fin-tabs', title: 'Tres secciones', text: 'Movimientos para registrar lo que entra y sale, Metas para tus ahorros y Reportes para descargar todo en PDF o Excel.' },
    { target: 'fin-form', title: 'Registra un movimiento', text: 'Elige si es gasto o ingreso, escribe el monto y una descripción corta. Toca "Registrar movimiento" y listo.' },
    { target: 'fin-desc', title: 'Se clasifica solo', text: 'Mientras escribes ("Arriendo", "Uber", "Netflix") la app elige la categoría y el grupo: obligatorio, necesario, gusto o ahorro. Si es arriendo o un servicio, te ofrece programarlo cada mes en Pagos.' },
  ]);
  const [recurringAsk, setRecurringAsk] = useState<{ name: string; category: string; amount: number; date: Date } | null>(null);
  const [txCategory, setTxCategory] = useState<string>('Mercado');
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [txDesc, setTxDesc] = useState('');

  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState(0);
  const [depositGoalId, setDepositGoalId] = useState<string | null>(null);
  const [depositAmount, setDepositAmount] = useState(0);
  const [goalDeadline, setGoalDeadline] = useState('');
  const [goalPhoto, setGoalPhoto] = useState<string | undefined>();
  const pickPhoto = async (f: File | undefined, goal?: SavingsGoal) => {
    if (!f) return;
    try { const ph = await shrinkPhoto(f); if (goal) { await db.goals.update(goal.id, { photo: ph }); await loadData(); } else setGoalPhoto(ph); }
    catch { notify({ title: 'No se pudo usar esa foto', message: 'Prueba con otra imagen.', type: 'error' }); }
  };

  useEffect(() => {
    initializePage();
    const onChange = () => { loadData(); };
    window.addEventListener('mf:data-changed', onChange);
    return () => window.removeEventListener('mf:data-changed', onChange);
  }, []);

  const initializePage = async () => {
    try {
      setLoading(true);
      await migrateData();
      await loadData();
    } catch (err) {
      console.error('Error inicialización:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadData = async () => {
    try {
      const txs = await db.transactions.toArray();
      const gals = await db.goals.toArray();
      setTransactions(txs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
      setGoals(gals);
    } catch {}
  };

  // ═══ SECCIÓN: Guardar, editar y borrar movimientos y metas ═══
  const handleAddTransaction = async () => {
    if (!txAmount || !txDesc.trim()) { notify({ title: 'Faltan datos', message: 'Completa el monto y la descripción.', type: 'error' }); return; }

    if (editingTxId) {
      await db.transactions.update(editingTxId, { date: txDate, type: txType, amount: txAmount, category: txCategory, description: txDesc.trim() });
      await loadData();
      resetTxForm();
      notify({ title: 'Movimiento actualizado', message: `${txDesc.trim()}: ${formatCOP(txAmount)}`, type: 'success' });
      return;
    }

    const newTx: Transaction = {
      id: crypto.randomUUID(),
      date: txDate,
      type: txType,
      amount: txAmount,
      category: txCategory,
      description: txDesc.trim(),
      createdAt: Date.now()
    };
    await db.transactions.add(newTx);

    const updatedTx = await db.transactions.toArray();
    const alerts: RuleAlert[] = triggerLocalRules(newTx, updatedTx);
    alerts.forEach((alert: RuleAlert) => notify({ title: 'Aviso', message: alert.message, type: alert.type as any }));

    setLastAddedId(newTx.id);
    await loadData();
    resetTxForm();
    notify({ title: `${txType === 'income' ? 'Ingreso' : 'Gasto'} registrado`, message: `${newTx.description}: ${formatCOP(newTx.amount)}`, type: 'success' });

    // Sincroniza con Pagos: si es un pago del mes, lo marca; si parece recurrente, ofrece programarlo.
    if (newTx.type === 'expense') {
      const when = parseLocalDate(newTx.date);
      const bill = await findMatchingBill(newTx.description, newTx.category);
      if (bill) {
        if (await markPaidFromTransaction(bill, newTx.amount, when)) {
          notify({ title: `${bill.name} quedó pagado`, message: `Lo marcamos en Pagos para ${when.toLocaleDateString('es-CO', { month: 'long' })}.`, type: 'info' });
          window.dispatchEvent(new Event('mf:data-changed'));
        }
      } else if (RECURRING_CATEGORIES.has(newTx.category)) {
        setRecurringAsk({ name: newTx.description, category: newTx.category, amount: newTx.amount, date: when });
      }
    }
  };

  const confirmRecurring = async () => {
    if (!recurringAsk) return;
    const b = await createBillFromTransaction(recurringAsk.name, recurringAsk.category, recurringAsk.amount, recurringAsk.date);
    notify({ title: 'Pago programado cada mes', message: `${b.name} · día ${b.dueDay}. Lo verás en el calendario de Pagos.`, type: 'success' });
    window.dispatchEvent(new Event('mf:data-changed'));
    setRecurringAsk(null);
  };

  const handleEditTx = (tx: Transaction) => {
    setEditingTxId(tx.id);
    setTxDate(tx.date); setTxType(tx.type); setTxAmount(tx.amount); setTxCategory(tx.category); setTxDesc(tx.description); setCategoryTouched(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetTxForm = () => { setTxDate(todayISO()); setTxAmount(0); setTxDesc(''); setTxType('expense'); setTxCategory('Mercado'); setCategoryTouched(false); setEditingTxId(null); };

  // Clasifica sola la categoría según lo que se escribe en la descripción.
  const onDescChange = (v: string) => {
    setTxDesc(v);
    if (!categoryTouched) { const g = guessCategory(v, txType); if (g) setTxCategory(g); }
  };
  const onTypeChange = (t: 'income' | 'expense') => {
    setTxType(t);
    if (!categoriesFor(t).includes(txCategory)) setTxCategory(guessCategory(txDesc, t) ?? categoriesFor(t)[0]);
  };

  const handleDeposit = async (g: SavingsGoal) => {
    if (!depositAmount) return;
    await db.goals.update(g.id, { currentAmount: g.currentAmount + depositAmount });
    await loadData();
    notify({ title: 'Abono a tu meta', message: `${formatCOP(depositAmount)} para ${g.name}`, type: 'success' });
    setDepositGoalId(null); setDepositAmount(0);
  };

  const handleAddGoal = async () => {
    if (!goalName.trim() || !goalTarget || !goalDeadline) { notify({ title: 'Faltan datos', message: 'Completa nombre, monto y fecha.', type: 'error' }); return; }
    const newGoal: SavingsGoal = { id: crypto.randomUUID(), name: goalName, targetAmount: goalTarget, currentAmount: 0, deadline: goalDeadline, createdAt: new Date().toISOString(), ...(goalPhoto ? { photo: goalPhoto } : {}) };
    await db.goals.add(newGoal);
    await loadData();
    setGoalName(''); setGoalTarget(0); setGoalDeadline(''); setGoalPhoto(undefined);
    notify({ title: 'Meta creada', message: goalName, type: 'success' });
  };

  const handleDeleteTx = async (id: string) => { await db.transactions.delete(id); await loadData(); };
  const handleDeleteGoal = async (id: string) => { await db.goals.delete(id); await loadData(); };

  const calculateGoalProgress = (g: SavingsGoal) => {
    const daysLeft = Math.max(1, Math.ceil((new Date(g.deadline).getTime() - Date.now()) / 86400000));
    const remaining = Math.max(0, g.targetAmount - g.currentAmount);
    return { progress: g.targetAmount > 0 ? (g.currentAmount / g.targetAmount) * 100 : 0, dailyNeed: remaining / daysLeft, daysLeft };
  };

  const cycle = cycleFor(new Date(), getPrefs().payDay);
  const SEGS = ['obligatorio', 'necesario', 'gusto', 'ahorro'] as const;
  const monthSplit = transactions
    .filter(t => t.type === 'expense' && inCycle(t.date, cycle))
    .reduce((acc, t) => { const seg = segmentOf('expense', t.category) as typeof SEGS[number]; acc[seg] = (acc[seg] || 0) + t.amount; return acc; }, { obligatorio: 0, necesario: 0, gusto: 0, ahorro: 0 } as Record<typeof SEGS[number], number>);
  const monthTotal = SEGS.reduce((s, k) => s + monthSplit[k], 0);
  // Resumen del mes (ciclo de pago): lo que entró − lo que salió = lo que queda
  const cycleTx = transactions.filter(t => inCycle(t.date, cycle));
  const cycleIncome = cycleTx.filter(t => t.type === 'income').reduce((a, t) => a + t.amount, 0);
  const cycleExpense = cycleTx.filter(t => t.type === 'expense').reduce((a, t) => a + t.amount, 0);
  const cycleLeft = cycleIncome - cycleExpense;

  /** Título del día ("Hoy", "Ayer", "lunes 8 dic") cuando cambia el día en la lista. */
  const dayLabel = (tx: Transaction, i: number) => {
    if (i > 0 && transactions[i - 1].date.slice(0, 10) === tx.date.slice(0, 10)) return '';
    const d = parseLocalDate(tx.date), t = new Date(); t.setHours(0, 0, 0, 0);
    const diff = Math.round((t.getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000);
    return diff === 0 ? 'Hoy' : diff === 1 ? 'Ayer' : d.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'short' }).replace('.', '');
  };

  if (loading) return <div className="flex h-screen items-center justify-center text-emerald-400">Sincronizando datos locales...</div>;

  return (
    <div className="pb-24 space-y-6">
      <ModuleHeader module="finanzas" />
      <PiggyCounter open={piggyOpen} onClose={() => setPiggyOpen(false)} goals={goals} onSaved={loadData} />

      <div data-tour="fin-tabs" role="tablist" aria-label="Secciones de Finanzas" className="card3d grid grid-cols-3 gap-1 p-1.5 rounded-[24px]">
        {([
          { id: 'transactions', label: 'Movimientos', sub: 'Lo que entra y sale', Icon: ArrowLeftRight },
          { id: 'goals', label: 'Metas', sub: 'Tus ahorros', Icon: Target },
          { id: 'export', label: 'Reportes', sub: 'PDF y Excel', Icon: FileText },
        ] as const).map(({ id, label, sub, Icon }) => {
          const on = activeTab === id;
          return (
            <button key={id} role="tab" aria-selected={on} onClick={() => setActiveTab(id)}
              className="relative flex flex-col items-center gap-1 px-1 pt-2.5 pb-2 rounded-[18px] text-center">
              {on && <motion.span layoutId="fin-tab" className="absolute inset-0 rounded-[18px] bg-[#111216] [html:not(.light)_&]:bg-[#C6F432]" transition={{ type: 'spring', damping: 26, stiffness: 300 }} />}
              <span className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${on ? 'bg-[#C6F432] text-[#111216] [html:not(.light)_&]:bg-[#111216] [html:not(.light)_&]:text-[#C6F432]' : 'bg-[#F4F5F8] text-[#111216] [html:not(.light)_&]:bg-white/[0.07] [html:not(.light)_&]:text-[#F3F4F6]'}`}><Icon size={18} strokeWidth={2.3} /></span>
              <span className={`relative text-[13px] font-extrabold leading-tight ${on ? 'text-[#FFFFFF] [html:not(.light)_&]:text-[#111216]' : 'text-white'}`}>{label}</span>
              <span className={`relative text-[10px] leading-tight ${on ? 'text-[#FFFFFF]/70 [html:not(.light)_&]:text-[#111216]/70 font-semibold' : 'text-slate-400'}`}>{sub}</span>
            </button>
          );
        })}
      </div>

      {/* ═══ SECCIÓN: Pestaña Movimientos (formulario + lista) ═══ */}
      {activeTab === 'transactions' && (
        <>
          {/* 📊 V2: Gastos / Ingresos de la semana en barras */}
          <WeekBars all={transactions} cycleTx={cycleTx} cycleLabel={cycle.isCalendar ? 'este mes' : `este ciclo (${cycle.label})`} />
          {/* Resumen: Ingresos − Gastos = Te queda */}
          <div data-tour="fin-summary" className="card-modern p-4">
            <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase flex items-center gap-2">Tu mes · {cycle.label} <NewBadge id="fin-tu-mes" /></p>
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 mt-3 text-center">
              <div className="min-w-0"><p className="text-[11px] text-slate-400 flex items-center justify-center gap-1"><TrendingUp size={12} className="text-emerald-400" /> Ingresos</p><p className="text-base font-extrabold text-emerald-400 truncate">{formatCOP(cycleIncome)}</p></div>
              <span className="text-slate-500 font-bold" aria-hidden="true">−</span>
              <div className="min-w-0"><p className="text-[11px] text-slate-400 flex items-center justify-center gap-1"><TrendingDown size={12} className="text-red-400" /> Gastos</p><p className="text-base font-extrabold text-red-400 truncate">{formatCOP(cycleExpense)}</p></div>
            </div>
            <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between gap-2">
              {/* Sin ingresos registrados no decimos "Te pasaste": solo cuánto lleva gastado */}
              <span className="text-sm text-slate-300 font-semibold">{cycleIncome === 0 ? 'Llevas gastado' : cycleLeft >= 0 ? 'Te queda' : 'Te pasaste por'}</span>
              <span className={`text-2xl font-extrabold ${cycleIncome === 0 ? 'text-white' : cycleLeft >= 0 ? 'text-brand-lime' : 'text-red-400'}`}>{formatCOP(cycleIncome === 0 ? cycleExpense : Math.abs(cycleLeft))}</span>
            </div>
            {cycleIncome > 0 && <div className="mt-2 h-2 rounded-full bg-slate-800 overflow-hidden" aria-hidden="true"><div className={`h-full rounded-full ${cycleLeft >= 0 ? 'bg-emerald-400' : 'bg-red-400'}`} style={{ width: `${Math.min(100, (cycleExpense / cycleIncome) * 100)}%` }} /></div>}
            {cycleIncome > 0 && <p className="text-[11px] text-slate-400 mt-1">Has gastado el {Math.round((cycleExpense / cycleIncome) * 100)}% de lo que entró</p>}
            {cycleIncome === 0 && <p className="text-[11px] text-slate-400 mt-2">Registra tus ingresos del mes (sueldo, recargos…) para ver cuánto te queda.</p>}
          </div>
          {/* 🍩 Dona de categorías con íconos */}
          <CategoryDonut expenses={cycleTx.filter(t => t.type === 'expense')} />
          <div data-tour="fin-form" className="space-y-3 bg-slate-900/50 p-4 rounded-2xl border border-white/5">
            <div className="grid grid-cols-2 gap-2">
              <input type="date" value={txDate} onChange={e => setTxDate(e.target.value)} className="input-modern" />
              <select value={txType} onChange={e => onTypeChange(e.target.value as 'income' | 'expense')} className="input-modern">
                <option value="expense">💸 Gasto</option>
                <option value="income">💵 Ingreso</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <MoneyInput value={txAmount} onChange={setTxAmount} placeholder="Monto" prefix className="input-modern" />
              <select value={txCategory} onChange={e => { setTxCategory(e.target.value); setCategoryTouched(true); }} className="input-modern" aria-label="Categoría">
                {!categoriesFor(txType).includes(txCategory) && <option value={txCategory}>{txCategory}</option>}
                {categoriesFor(txType).map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <input data-tour="fin-desc" type="text" placeholder="Descripción (ej: Arriendo, Luz, Uber)" value={txDesc} onChange={e => onDescChange(e.target.value)} className="input-modern" />
            {txType === 'expense' && (
              <p className="text-[11px] text-slate-400 -mt-1">Se clasifica como <span className={SEGMENT_INFO[segmentOf('expense', txCategory) as 'obligatorio'].color}>{SEGMENT_INFO[segmentOf('expense', txCategory) as 'obligatorio'].label}</span> · {txCategory}</p>
            )}
            <button onClick={handleAddTransaction} className="btn-primary w-full flex items-center justify-center gap-2">
              {editingTxId ? <Pencil size={18} /> : <Plus size={18} />} {editingTxId ? 'Guardar cambios' : 'Registrar movimiento'}
            </button>
            {editingTxId && <button onClick={resetTxForm} className="w-full text-xs text-slate-400 py-1">Cancelar edición</button>}
          </div>

          {monthTotal > 0 && (
            <div data-tour="fin-segments" className="bg-slate-900/50 p-4 rounded-2xl border border-white/5">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs text-slate-400">{cycle.isCalendar ? 'Gastos de este mes por segmento' : `Gastos del ciclo (${cycle.label}) por segmento`}</p>
              </div>
              <div className="flex h-2.5 rounded-full overflow-hidden bg-slate-800">
                {SEGS.map(k => <div key={k} className={`${SEGMENT_INFO[k].bar} transition-all duration-700`} style={{ width: `${(monthSplit[k] / monthTotal) * 100}%` }} />)}
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs mt-2">
                {SEGS.filter(k => monthSplit[k] > 0).map(k => (
                  <span key={k} className={SEGMENT_INFO[k].color}>{SEGMENT_INFO[k].short} {formatCOP(monthSplit[k])}</span>
                ))}
              </div>
            </div>
          )}

          <div>
            <AnimatePresence initial={false}>
            {transactions.length > 0 ? transactions.map((tx, i) => (
              <motion.div key={tx.id} layout
                initial={{ opacity: 0, y: -16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 80, height: 0, marginTop: 0, paddingTop: 0, paddingBottom: 0 }}
                transition={{ type: 'spring', damping: 22, stiffness: 260 }}>
                {dayLabel(tx, i) && <p className="mt-3 mb-1.5 px-1 text-[13px] text-slate-400">{dayLabel(tx, i)}</p>}
                <div className={`card3d rounded-[20px] px-3 py-2.5 flex justify-between items-center ${tx.id === lastAddedId ? 'ring-2 ring-[#C6F432] animate-[pulse_1.2s_ease-in-out_2]' : ''}`}>
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-[13px] flex items-center justify-center text-[#FFFFFF] ${tx.type === 'income' ? 'bg-[#22C55E]' : 'bg-[#2F6BFF]'}`}>
                    {tx.type === 'income' ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
                  </div>
                  <div>
                    <p className="text-white font-semibold text-[14px]">{tx.description}</p>
                    <p className="text-xs text-slate-400">{tx.category}{tx.type === 'expense' ? ` · ${SEGMENT_INFO[segmentOf('expense', tx.category) as 'obligatorio'].short}` : ''} • {format(parseLocalDate(tx.date), 'dd/MM/yy')}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`font-bold ${tx.type === 'income' ? 'text-[#16A34A]' : 'text-white'}`}>
                    {tx.type === 'income' ? '+' : '-'}{formatCOP(tx.amount)}
                  </span>
                  <button onClick={() => handleEditTx(tx)} aria-label={`Editar ${tx.description}`} className="text-slate-400 hover:text-blue-400 p-2"><Pencil size={16} /></button>
                  <button onClick={async () => { if (await askConfirm({ title: `¿Eliminar ${tx.description}?`, message: `${tx.type === 'income' ? 'Ingreso' : 'Gasto'} de ${formatCOP(tx.amount)}. Esto no se puede deshacer.`, icon: 'trash', tone: 'danger', confirmText: 'Sí, eliminar' })) handleDeleteTx(tx.id); }} aria-label={`Eliminar ${tx.description}`} className="text-slate-400 hover:text-red-400 p-2"><Trash2 size={16} /></button>
                </div>
                </div>
              </motion.div>
            )) : <p className="text-center text-slate-500 py-8">Aún no hay movimientos. Registra tu primer ingreso o gasto arriba.</p>}
            </AnimatePresence>
          </div>
        </>
      )}

      {/* ═══ SECCIÓN: Pestaña Metas de ahorro ═══ */}
      {activeTab === 'goals' && (
        <>
          {/* 💙 V3: tarjeta azul con todo lo ahorrado y la alcancía */}
          <div data-tour="fin-piggy" className="relative overflow-hidden rounded-[28px] bg-[#2F6BFF] text-[#FFFFFF] px-5 pt-[18px] pb-4">
            <span aria-hidden="true" className="absolute -right-10 -top-10 w-[170px] h-[170px] rounded-full bg-[#FFFFFF]/10" />
            <PiggyBank aria-hidden="true" size={54} strokeWidth={1.6} className="absolute right-6 top-5 text-[#FFFFFF]/90" />
            <p className="text-[13px] text-[#FFFFFF]/85">Total ahorrado en tus metas</p>
            <p className="v3-head text-[32px] font-semibold leading-tight mt-0.5">{formatCOP(goals.reduce((a, g) => a + g.currentAmount, 0))}</p>
            <p className="mt-1 inline-flex h-6 px-2.5 rounded-full bg-[#FFFFFF]/20 text-[12px] font-semibold items-center">{goals.length} meta{goals.length === 1 ? '' : 's'} activa{goals.length === 1 ? '' : 's'}</p>
            <motion.button whileTap={{ scale: 0.97 }} onClick={() => setPiggyOpen(true)}
              className="mt-4 w-full h-11 rounded-full bg-[#C6F432] text-[#111216] text-[14px] font-semibold flex items-center justify-center gap-2">
              <span aria-hidden="true">🪙</span>Contar mi alcancía <NewBadge id="fin-alcancia" />
            </motion.button>
          </div>
          <div className="card3d space-y-3 p-4 rounded-[24px]">
            <p className="v3-head text-[15px] font-semibold text-white">Nueva meta</p>
            <input type="text" placeholder="Nombre de la meta" value={goalName} onChange={e => setGoalName(e.target.value)} className="input-modern" />
            <div className="grid grid-cols-2 gap-2">
              <MoneyInput value={goalTarget} onChange={setGoalTarget} placeholder="Monto objetivo" prefix className="input-modern" />
              <input type="date" value={goalDeadline} onChange={e => setGoalDeadline(e.target.value)} className="input-modern" />
            </div>
            <label className="flex items-center gap-3 rounded-xl bg-white/[0.04] ring-1 ring-white/10 p-2 cursor-pointer">
              {goalPhoto ? <img src={goalPhoto} alt="" className="w-14 h-10 rounded-lg object-cover" /> : <span className="w-14 h-10 rounded-lg bg-white/[0.06] flex items-center justify-center text-xl" aria-hidden="true">📷</span>}
              <span className="text-sm text-slate-300 font-semibold">{goalPhoto ? 'Cambiar foto' : 'Foto de tu meta (opcional)'}<span className="block text-[11px] text-slate-500 font-normal">Se queda en tu celular</span></span>
              <input type="file" accept="image/*" className="sr-only" onChange={e => pickPhoto(e.target.files?.[0])} />
            </label>
            <button onClick={handleAddGoal} className="w-full h-12 rounded-full bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216] font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform">
              <Target size={18} /> Crear meta
            </button>
          </div>

          <div className="space-y-4">
            {goals.length > 0 ? goals.map(g => {
              const { progress, dailyNeed, daysLeft } = calculateGoalProgress(g);
              return (
                <div key={g.id} className="card3d rounded-[24px] p-4 overflow-hidden">
                  {/* 🏖️ Portada con foto y % (v1.22) */}
                  <label className="relative block -mx-4 -mt-4 mb-3 h-36 cursor-pointer overflow-hidden" aria-label={g.photo ? `Cambiar foto de ${g.name}` : `Poner foto a ${g.name}`}>
                    {g.photo ? <img src={g.photo} alt="" className="absolute inset-0 w-full h-full object-cover" /> : <span className="absolute inset-0 bg-[#111216]" />}
                    <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                    {!g.photo && <span className="absolute right-3 top-3 text-[11px] font-bold text-white/90 bg-black/30 rounded-full px-2 py-1">📷 Poner foto</span>}
                    <span className="absolute left-4 bottom-3 right-20">
                      <span className="block text-white font-extrabold text-[17px] truncate">{g.name}</span>
                      <span className="block h-2 rounded-full bg-white/25 mt-1.5 overflow-hidden"><span className="block h-full rounded-full bg-brand-lime" style={{ width: `${Math.min(progress, 100)}%` }} /></span>
                    </span>
                    <span className="absolute right-4 bottom-2.5 text-brand-lime text-[28px] font-extrabold">{Math.min(100, Math.round(progress))}%</span>
                    <input type="file" accept="image/*" className="sr-only" onChange={e => pickPhoto(e.target.files?.[0], g)} />
                  </label>
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <p className="text-white font-bold text-sm">Llevas {formatCOP(g.currentAmount)} de {formatCOP(g.targetAmount)}</p>
                      <p className="text-xs text-slate-400">⏳ {daysLeft} días · {progress >= 100 ? <span className="text-emerald-400 font-bold">¡Meta cumplida! 🎉</span> : <span className="text-emerald-400">ahorra {formatCOP(dailyNeed)}/día</span>}</p>
                    </div>
                    <button onClick={() => handleDeleteGoal(g.id)} className="text-slate-500 hover:text-red-400"><Trash2 size={14} /></button>
                  </div>
                  {depositGoalId === g.id ? (
                    <div className="flex gap-2 mt-3">
                      <MoneyInput value={depositAmount} onChange={setDepositAmount} placeholder="¿Cuánto abonas?" prefix className="input-modern flex-1" />
                      <button onClick={() => handleDeposit(g)} className="btn-primary px-4">Abonar</button>
                    </div>
                  ) : (
                    <button onClick={() => { setDepositGoalId(g.id); setDepositAmount(0); }} className="mt-3 w-full h-11 flex items-center justify-center gap-2 text-[14px] font-semibold text-white rounded-full ring-1 ring-black/10 [html:not(.light)_&]:ring-white/15 active:scale-[0.98] transition-transform">
                      <PiggyBank size={16} /> Abonar a esta meta
                    </button>
                  )}
                </div>
              );
            }) : <p className="text-center text-slate-500 py-8">No hay metas activas</p>}
          </div>
        </>
      )}

      {/* ═══ SECCIÓN: Pestaña Reportes (PDF / Excel) ═══ */}
      {activeTab === 'export' && (() => {
        const periods = availablePeriods(transactions);
        const monthTx = transactions.filter(t => t.date?.startsWith(reportPeriod));
        const inc = monthTx.filter(t => t.type === 'income').reduce((a, t) => a + t.amount, 0);
        const exp = monthTx.filter(t => t.type === 'expense').reduce((a, t) => a + t.amount, 0);
        const run = async (f: 'pdf' | 'csv') => { setExporting(f); try { const { generateFinancialReport } = await import('../services/exportService'); await generateFinancialReport(reportPeriod, f); } catch (e) { console.error(e); notify({ title: 'No se pudo generar', message: 'Intenta de nuevo.', type: 'error' }); } finally { setExporting(null); } };
        return (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
          <div className="card-modern p-4">
            <p className="text-sm font-bold text-white mb-1">Reporte del mes</p>
            <p className="text-xs text-slate-400 mb-3">Incluye tus métricas, en qué se fue la plata, pagos fijos, tarjetas, deudas, metas, mercado y todos los movimientos.</p>
            <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
              {periods.map(p => (
                <button key={p} onClick={() => setReportPeriod(p)} className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold border transition-all ${reportPeriod === p ? 'bg-lime-300 text-slate-900 border-lime-300' : 'border-white/10 text-slate-300 bg-white/5'}`}>{periodLabel(p)}</button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2 mt-3 text-center">
              <div className="rounded-xl bg-white/5 py-2"><p className="text-[10px] text-slate-400">Ingresos</p><p className="text-sm font-bold text-emerald-300">{formatCOP(inc)}</p></div>
              <div className="rounded-xl bg-white/5 py-2"><p className="text-[10px] text-slate-400">Gastos</p><p className="text-sm font-bold text-rose-300">{formatCOP(exp)}</p></div>
              <div className="rounded-xl bg-white/5 py-2"><p className="text-[10px] text-slate-400">Movimientos</p><p className="text-sm font-bold text-white">{monthTx.length}</p></div>
            </div>
          </div>
          <button disabled={!!exporting} onClick={() => run('pdf')} className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-60">
            {exporting === 'pdf' ? <Loader2 size={18} className="animate-spin" /> : <FileText size={18} />} Descargar reporte PDF
          </button>
          <button disabled={!!exporting} onClick={() => run('csv')} className="w-full bg-slate-800 hover:bg-slate-700 text-white font-bold py-3 px-6 rounded-xl transition-all flex items-center justify-center gap-2 disabled:opacity-60">
            {exporting === 'csv' ? <Loader2 size={18} className="animate-spin" /> : <FileSpreadsheet size={18} />} Descargar en Excel
          </button>
        </motion.div>
        );
      })()}
      <AnimatePresence>
        {recurringAsk && (
          <motion.div className="fixed inset-0 z-[95] bg-black/70 backdrop-blur-sm flex items-end justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setRecurringAsk(null)}>
            <motion.div onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="rec-title"
              className="w-full max-w-md bg-surface border border-white/10 rounded-t-3xl p-6 pb-10" initial={{ y: 120 }} animate={{ y: 0 }} exit={{ y: 120 }} transition={{ type: 'spring', damping: 24, stiffness: 260 }}>
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 flex items-center justify-center mb-3 shadow-lg shadow-amber-500/30">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M12 14v3"/></svg>
              </div>
              <h2 id="rec-title" className="text-white text-lg font-bold">¿{recurringAsk.name} se paga cada mes?</h2>
              <p className="text-slate-400 text-sm mt-1">Si dices que sí, lo programamos el día <strong className="text-white">{recurringAsk.date.getDate()}</strong> de cada mes en el calendario de Pagos. Cada mes solo te preguntaremos si ya lo pagaste.</p>
              <div className="flex flex-col gap-2 mt-5">
                <button onClick={confirmRecurring} className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-black font-bold">Sí, programarlo cada mes</button>
                <button onClick={() => setRecurringAsk(null)} className="w-full py-3 rounded-2xl border border-white/15 text-white">No, fue un gasto de una sola vez</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
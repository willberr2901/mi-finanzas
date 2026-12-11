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
import { useSearchParams, Link } from 'react-router-dom';
import { Plus, Trash2, Target, Pencil, PiggyBank, FileText, FileSpreadsheet, Loader2, Search, X, BarChart3 } from 'lucide-react';
import MoneyInput from '../components/ui/MoneyInput';
import { formatCOP, todayISO, parseLocalDate } from '../utils/format';
import type { Transaction, SavingsGoal } from '../utils/database';
import { notify } from '../services/notificationService';
import { db, migrateData } from '../utils/database';
import { availablePeriods, periodLabel } from '../services/reportPeriods';
import { triggerLocalRules, type RuleAlert } from '../services/financialIntelligence';

import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, guessCategory, segmentOf, SEGMENT_INFO } from '../utils/categories';
import { getPrefs, cycleFor, inCycle } from '../utils/prefs';
import { usePageTour } from '../components/tour/Tour';
import { CATEGORY_LOOK } from '../components/finance/CategoryDonut';
import BottomSheet from '../components/ui/BottomSheet';
import Kai from '../components/assistant/Kai';
import { shrinkPhoto } from '../utils/photo';
import ModuleHeader from '../components/ui/ModuleHeader';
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
    { target: 'fin-tabs', title: 'Tres secciones', text: 'Movimientos con todo lo que entra y sale, Metas para tus ahorros y Reportes para descargar en PDF o Excel. El botón azul abre el Análisis del mes.' },
    { target: 'fin-summary', title: 'Entró y salió', text: 'Lo que entró y salió en tu mes. Para registrar algo nuevo usa el botón + de abajo; para corregir uno, tócalo en la lista.' },
  ]);
  const [recurringAsk, setRecurringAsk] = useState<{ name: string; category: string; amount: number; date: Date } | null>(null);
  const [txCategory, setTxCategory] = useState<string>('Mercado');
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [txDesc, setTxDesc] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'todo' | 'gastos' | 'ingresos' | 'fijos'>('todo');

  const [goalName, setGoalName] = useState('');
  const [newGoalOpen, setNewGoalOpen] = useState(false);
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
    setGoalName(''); setGoalTarget(0); setGoalDeadline(''); setGoalPhoto(undefined); setNewGoalOpen(false);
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
  // Resumen del mes (ciclo de pago): lo que entró − lo que salió = lo que queda
  const cycleTx = transactions.filter(t => inCycle(t.date, cycle));
  const cycleIncome = cycleTx.filter(t => t.type === 'income').reduce((a, t) => a + t.amount, 0);
  const cycleExpense = cycleTx.filter(t => t.type === 'expense').reduce((a, t) => a + t.amount, 0);
  const cycleLeft = cycleIncome - cycleExpense;

  /** Título del día ("Hoy", "Ayer", "lunes 8 dic"). */
  const dayTitle = (date: string) => {
    const d = parseLocalDate(date), t = new Date(); t.setHours(0, 0, 0, 0);
    const diff = Math.round((t.getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000);
    return diff === 0 ? 'Hoy' : diff === 1 ? 'Ayer' : d.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'short' }).replace('.', '');
  };

  if (loading) return <div className="flex h-screen items-center justify-center text-emerald-400">Sincronizando datos locales...</div>;

  return (
    <div className="pb-24 space-y-5">
      <ModuleHeader module="finanzas" />
      <PiggyCounter open={piggyOpen} onClose={() => setPiggyOpen(false)} goals={goals} onSaved={loadData} />

      {/* V3 ronda 3: tres pestañas pequeñas y el botón Análisis */}
      <div className="flex items-center gap-2">
        <div data-tour="fin-tabs" role="tablist" aria-label="Secciones de Finanzas" className="flex-1 h-11 p-1 rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] flex">
          {([
            { id: 'transactions', label: 'Movimientos' },
            { id: 'goals', label: 'Metas' },
            { id: 'export', label: 'Reportes' },
          ] as const).map(({ id, label }) => {
            const on = activeTab === id;
            return (
              <button key={id} role="tab" aria-selected={on} onClick={() => setActiveTab(id)} className="relative flex-1 rounded-full text-[13px] font-semibold">
                {on && <motion.span layoutId="fin-tab" className="absolute inset-0 rounded-full bg-[#111216] [html:not(.light)_&]:bg-[#C6F432]" transition={{ type: 'spring', damping: 26, stiffness: 300 }} />}
                <span className={`relative ${on ? 'text-[#FFFFFF] [html:not(.light)_&]:text-[#111216]' : 'text-slate-400'}`}>{label}</span>
              </button>
            );
          })}
        </div>
        <Link to="/analisis" className="h-11 px-4 rounded-full bg-[#2F6BFF] text-[#FFFFFF] text-[13px] font-semibold flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"><BarChart3 size={16} />Análisis</Link>
      </div>

      {/* ═══ SECCIÓN: Pestaña Movimientos (buscador, filtros, Entró/Salió y lista por día) ═══ */}
      {activeTab === 'transactions' && (() => {
        const q = search.trim().toLowerCase();
        const shown = transactions.filter(t =>
          (filter === 'todo' || (filter === 'ingresos' ? t.type === 'income' : filter === 'gastos' ? t.type === 'expense' : t.type === 'expense' && segmentOf('expense', t.category) === 'obligatorio')) &&
          (!q || t.description.toLowerCase().includes(q) || t.category.toLowerCase().includes(q)));
        const groups: { label: string; items: Transaction[] }[] = [];
        shown.forEach(t => { const l = dayTitle(t.date); const g = groups[groups.length - 1]; if (g && g.label === l) g.items.push(t); else groups.push({ label: l, items: [t] }); });
        const FILTERS = [['todo', 'Todo'], ['gastos', 'Gastos'], ['ingresos', 'Ingresos'], ['fijos', 'Fijos']] as const;
        return (
        <>
          <label className="h-12 rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] flex items-center gap-2.5 px-4 text-slate-400">
            <Search size={18} aria-hidden="true" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Busca: pan, arriendo, Uber…" aria-label="Buscar movimientos"
              className="flex-1 min-w-0 bg-transparent outline-none text-[14px] text-white placeholder:text-slate-400" />
            {search && <button onClick={() => setSearch('')} aria-label="Borrar búsqueda" className="text-slate-400"><X size={16} /></button>}
          </label>
          <div className="-mt-3 flex gap-2 overflow-x-auto -mx-1 px-1 pb-1" role="group" aria-label="Filtrar">
            {FILTERS.map(([id, label]) => (
              <button key={id} onClick={() => setFilter(id)} aria-pressed={filter === id}
                className={`h-9 px-4 rounded-full text-[13px] font-semibold shrink-0 transition-colors ${filter === id ? 'bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216]' : 'bg-surface text-white'}`}>{label}</button>
            ))}
          </div>

          {/* Entró / Salió del ciclo */}
          <div data-tour="fin-summary" className="-mt-2">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-[20px] bg-surface px-4 py-3 shadow-[0_4px_14px_rgba(16,24,40,0.06)]"><p className="text-[12px] text-slate-400">Entró</p><p className="v3-head text-[17px] font-semibold text-[#16A34A] truncate">+{formatCOP(cycleIncome)}</p></div>
              <div className="rounded-[20px] bg-surface px-4 py-3 shadow-[0_4px_14px_rgba(16,24,40,0.06)]"><p className="text-[12px] text-slate-400">Salió</p><p className="v3-head text-[17px] font-semibold text-white truncate">−{formatCOP(cycleExpense)}</p></div>
            </div>
            <p className="mt-2 px-1 text-[12.5px] text-slate-400">
              {cycleIncome === 0 ? `${cycle.label}: registra tus ingresos para ver cuánto te queda.` : cycleLeft >= 0 ? <>Te quedan <b className="text-white">{formatCOP(cycleLeft)}</b> de {cycle.label}.</> : <>Te pasaste por <b className="text-[#FF5A5F]">{formatCOP(-cycleLeft)}</b> en {cycle.label}.</>}
            </p>
          </div>

          {/* Lista por día */}
          <div className="-mt-2">
            {groups.length ? groups.map(g => (
              <section key={g.label} aria-label={g.label}>
                <p className="mt-3 mb-2 px-1 text-[13px] text-slate-400 first-letter:uppercase">{g.label}</p>
                <div className="rounded-[22px] bg-surface px-3.5 shadow-[0_4px_14px_rgba(16,24,40,0.06)]">
                  <AnimatePresence initial={false}>
                  {g.items.map((tx, i) => {
                    const [emoji, col] = tx.type === 'income' ? ['💵', '#16A34A'] : (CATEGORY_LOOK[tx.category] ?? ['•', '#94A3B8']);
                    return (
                      <motion.button layout key={tx.id} onClick={() => handleEditTx(tx)} aria-label={`${tx.description}, ${formatCOP(tx.amount)}. Tocar para editar`}
                        initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }}
                        className={`w-full min-h-[58px] py-2 flex items-center gap-3 text-left ${i ? 'border-t border-black/[0.06] [html:not(.light)_&]:border-white/[0.07]' : ''} ${tx.id === lastAddedId ? 'animate-[pulse_1.2s_ease-in-out_2]' : ''}`}>
                        <span className="w-[38px] h-[38px] rounded-[12px] flex items-center justify-center text-[17px] shrink-0" style={{ background: `${col}26` }} aria-hidden="true">{emoji}</span>
                        <span className="flex-1 min-w-0"><span className="block text-[14px] font-semibold text-white truncate">{tx.description}</span><span className="block text-[12px] text-slate-400 truncate">{tx.category}{tx.type === 'expense' ? ` · ${SEGMENT_INFO[segmentOf('expense', tx.category) as 'obligatorio'].short}` : ''}</span></span>
                        <span className={`text-[14px] font-bold shrink-0 ${tx.type === 'income' ? 'text-[#16A34A]' : 'text-white'}`}>{tx.type === 'income' ? '+' : '−'}{formatCOP(tx.amount)}</span>
                      </motion.button>
                    );
                  })}
                  </AnimatePresence>
                </div>
              </section>
            )) : (
              <div className="mt-2 rounded-[24px] bg-surface p-5 text-center">
                <p className="text-[14px] font-semibold text-white">{transactions.length ? 'No hay movimientos con ese filtro' : 'Aún no hay movimientos'}</p>
                <p className="mt-1 text-[12.5px] text-slate-400">{transactions.length ? 'Prueba con otra palabra o toca Todo.' : 'Toca el botón + de abajo para registrar tu primer gasto o ingreso.'}</p>
                {!transactions.length && <button onClick={() => window.dispatchEvent(new CustomEvent('mf:quick-add', { detail: 'expense' }))} className="mt-3 h-11 px-5 rounded-full bg-[#C6F432] text-[#111216] text-[14px] font-semibold inline-flex items-center gap-2"><Plus size={18} />Registrar</button>}
              </div>
            )}
          </div>

          {/* Editar un movimiento */}
          <BottomSheet open={!!editingTxId} onClose={resetTxForm} title="Editar movimiento" subtitle={txDesc || undefined}>
            <div data-tour="fin-form" className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {(['expense', 'income'] as const).map(t => (
                  <button key={t} onClick={() => onTypeChange(t)} aria-pressed={txType === t} className={`h-11 rounded-full text-[14px] font-semibold ${txType === t ? 'bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216]' : 'bg-surface text-white ring-1 ring-black/10 [html:not(.light)_&]:ring-white/10'}`}>{t === 'expense' ? 'Gasto' : 'Ingreso'}</button>
                ))}
              </div>
              <MoneyInput value={txAmount} onChange={setTxAmount} placeholder="Monto" prefix className="input-modern" />
              <input data-tour="fin-desc" type="text" placeholder="Descripción (ej: Arriendo, Luz, Uber)" value={txDesc} onChange={e => onDescChange(e.target.value)} className="input-modern" />
              <div className="grid grid-cols-2 gap-2">
                <input type="date" value={txDate} onChange={e => setTxDate(e.target.value)} className="input-modern" aria-label="Fecha" />
                <select value={txCategory} onChange={e => { setTxCategory(e.target.value); setCategoryTouched(true); }} className="input-modern" aria-label="Categoría">
                  {!categoriesFor(txType).includes(txCategory) && <option value={txCategory}>{txCategory}</option>}
                  {categoriesFor(txType).map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <button onClick={handleAddTransaction} className="btn-primary w-full flex items-center justify-center gap-2"><Pencil size={18} /> Guardar cambios</button>
              <button onClick={async () => { const id = editingTxId; if (id && await askConfirm({ title: `¿Eliminar ${txDesc}?`, message: `${txType === 'income' ? 'Ingreso' : 'Gasto'} de ${formatCOP(txAmount)}. Esto no se puede deshacer.`, icon: 'trash', tone: 'danger', confirmText: 'Sí, eliminar' })) { await handleDeleteTx(id); resetTxForm(); } }}
                className="w-full h-11 rounded-full text-[14px] font-semibold text-[#FF5A5F] flex items-center justify-center gap-2"><Trash2 size={16} /> Eliminar este movimiento</button>
            </div>
          </BottomSheet>
        </>
        );
      })()}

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
          {/* Kai: cuánto separar para la meta más cercana */}
          {(() => {
            const next = goals.filter(g => g.currentAmount < g.targetAmount && g.deadline).sort((x, y) => x.deadline.localeCompare(y.deadline))[0];
            if (!next) return null;
            const { dailyNeed } = calculateGoalProgress(next);
            return (
              <div className="theme-dark rounded-full pl-1.5 pr-4 h-14 flex items-center gap-2.5 bg-[#111216] text-[#FFFFFF]">
                <span className="w-11 h-11 shrink-0 flex items-center justify-center"><Kai size={40} mood="feliz" /></span>
                <p className="flex-1 text-[12.5px] leading-snug">Para {next.name} te faltan <b className="text-[#C6F432]">{formatCOP(next.targetAmount - next.currentAmount)}</b>: unos <b className="text-[#C6F432]">{formatCOP(dailyNeed)} al día</b>.</p>
              </div>
            );
          })()}

          <div className="flex items-center justify-between">
            <p className="v3-head text-[16px] font-semibold text-white">Tus metas</p>
            <button onClick={() => setNewGoalOpen(true)} className="h-9 px-3.5 rounded-full bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216] text-[13px] font-semibold flex items-center gap-1.5"><Plus size={16} />Nueva meta</button>
          </div>

          <div className="space-y-2.5">
            {goals.length > 0 ? goals.map(g => {
              const { progress, dailyNeed, daysLeft } = calculateGoalProgress(g);
              const pct = Math.min(100, Math.round(progress));
              const R = 25, Cc = 2 * Math.PI * R;
              return (
                <div key={g.id} className="rounded-[22px] bg-surface p-3.5 shadow-[0_4px_14px_rgba(16,24,40,0.06)]">
                  <div className="flex items-center gap-3">
                    <label className="relative w-[62px] h-[62px] shrink-0 cursor-pointer" aria-label={g.photo ? `Cambiar foto de ${g.name}` : `Poner foto a ${g.name}`}>
                      {g.photo && <img src={g.photo} alt="" className="absolute inset-[9px] w-[44px] h-[44px] rounded-full object-cover opacity-60" />}
                      <svg width="62" height="62" className="-rotate-90 relative" aria-hidden="true">
                        <circle cx="31" cy="31" r={R} fill="none" stroke="currentColor" strokeWidth="6" className="text-black/[0.07] [html:not(.light)_&]:text-white/10" />
                        <circle cx="31" cy="31" r={R} fill="none" stroke={pct >= 100 ? '#22C55E' : '#8B6CFF'} strokeWidth="6" strokeLinecap="round" strokeDasharray={Cc} strokeDashoffset={Cc * (1 - pct / 100)} />
                      </svg>
                      <span className="absolute inset-0 flex items-center justify-center text-[13px] font-bold text-white">{pct}%</span>
                      <input type="file" accept="image/*" className="sr-only" onChange={e => pickPhoto(e.target.files?.[0], g)} />
                    </label>
                    <div className="flex-1 min-w-0">
                      <p className="text-[15px] font-semibold text-white truncate">{g.name}</p>
                      <p className="text-[12.5px] text-slate-400 truncate">{formatCOP(g.currentAmount)} de {formatCOP(g.targetAmount)}{g.deadline ? ` · ${parseLocalDate(g.deadline).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }).replace('.', '')}` : ''}</p>
                      <p className="text-[12px] mt-0.5">{progress >= 100 ? <span className="text-[#16A34A] font-semibold">¡Meta cumplida! 🎉</span> : <span className="text-slate-400">{daysLeft} días · {formatCOP(dailyNeed)} al día</span>}</p>
                    </div>
                    <button onClick={async () => { if (await askConfirm({ title: `¿Eliminar la meta ${g.name}?`, message: `Llevas ${formatCOP(g.currentAmount)}. Esto no se puede deshacer.`, icon: 'trash', tone: 'danger', confirmText: 'Sí, eliminar' })) handleDeleteGoal(g.id); }} aria-label={`Eliminar ${g.name}`} className="text-slate-400 p-2 self-start"><Trash2 size={15} /></button>
                  </div>
                  {depositGoalId === g.id ? (
                    <div className="flex gap-2 mt-3">
                      <MoneyInput value={depositAmount} onChange={setDepositAmount} placeholder="¿Cuánto abonas?" prefix className="input-modern flex-1" />
                      <button onClick={() => handleDeposit(g)} className="btn-primary px-4">Abonar</button>
                    </div>
                  ) : (
                    <button onClick={() => { setDepositGoalId(g.id); setDepositAmount(0); }} className="mt-3 w-full h-10 flex items-center justify-center gap-2 text-[13.5px] font-semibold text-white rounded-full ring-1 ring-black/10 [html:not(.light)_&]:ring-white/15 active:scale-[0.98] transition-transform">
                      <PiggyBank size={16} /> Abonar a esta meta
                    </button>
                  )}
                </div>
              );
            }) : (
              <div className="rounded-[24px] bg-surface p-5 text-center">
                <p className="text-[14px] font-semibold text-white">Aún no tienes metas</p>
                <p className="mt-1 text-[12.5px] text-slate-400">Ponle nombre a lo que quieres: Navidad, la moto, un fondo para emergencias.</p>
              </div>
            )}
          </div>

          <BottomSheet open={newGoalOpen} onClose={() => setNewGoalOpen(false)} title="Nueva meta" subtitle="Ponle nombre, cuánto y para cuándo">
            <div className="space-y-3">
              <input type="text" placeholder="Nombre de la meta" value={goalName} onChange={e => setGoalName(e.target.value)} className="input-modern" />
              <div className="grid grid-cols-2 gap-2">
                <MoneyInput value={goalTarget} onChange={setGoalTarget} placeholder="Monto objetivo" prefix className="input-modern" />
                <input type="date" value={goalDeadline} onChange={e => setGoalDeadline(e.target.value)} className="input-modern" aria-label="Fecha" />
              </div>
              <label className="flex items-center gap-3 rounded-xl bg-white/[0.04] ring-1 ring-black/10 [html:not(.light)_&]:ring-white/10 p-2 cursor-pointer">
                {goalPhoto ? <img src={goalPhoto} alt="" className="w-14 h-10 rounded-lg object-cover" /> : <span className="w-14 h-10 rounded-lg bg-black/[0.04] [html:not(.light)_&]:bg-white/[0.06] flex items-center justify-center text-xl" aria-hidden="true">📷</span>}
                <span className="text-sm text-white font-semibold">{goalPhoto ? 'Cambiar foto' : 'Foto de tu meta (opcional)'}<span className="block text-[11px] text-slate-400 font-normal">Se queda en tu celular</span></span>
                <input type="file" accept="image/*" className="sr-only" onChange={e => pickPhoto(e.target.files?.[0])} />
              </label>
              <button onClick={async () => { await handleAddGoal(); }} className="w-full h-12 rounded-full bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216] font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform">
                <Target size={18} /> Crear meta
              </button>
            </div>
          </BottomSheet>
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
          <div className="theme-dark rounded-[26px] bg-[#111216] p-4 text-[#FFFFFF]">
            <p className="v3-head text-[17px] font-semibold text-[#FFFFFF] mb-1">Reporte del mes</p>
            <p className="text-[12.5px] text-[#A1A6B4] mb-3">Incluye tus métricas, en qué se fue la plata, pagos fijos, tarjetas, deudas, metas, mercado y todos los movimientos.</p>
            <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
              {periods.map(p => (
                <button key={p} onClick={() => setReportPeriod(p)} className={`shrink-0 h-9 px-3.5 rounded-full text-[12.5px] font-semibold transition-all ${reportPeriod === p ? 'bg-[#C6F432] text-[#111216]' : 'text-[#E5E7EB] bg-white/[0.08]'}`}>{periodLabel(p)}</button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2 mt-3 text-center">
              <div className="rounded-2xl bg-white/[0.07] py-2.5"><p className="text-[11px] text-[#A1A6B4]">Ingresos</p><p className="text-sm font-bold text-[#C6F432]">{formatCOP(inc)}</p></div>
              <div className="rounded-2xl bg-white/[0.07] py-2.5"><p className="text-[11px] text-[#A1A6B4]">Gastos</p><p className="text-sm font-bold text-[#FF8A3D]">{formatCOP(exp)}</p></div>
              <div className="rounded-2xl bg-white/[0.07] py-2.5"><p className="text-[11px] text-[#A1A6B4]">Movimientos</p><p className="text-sm font-bold text-[#FFFFFF]">{monthTx.length}</p></div>
            </div>
          </div>
          <button disabled={!!exporting} onClick={() => run('pdf')} className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-60">
            {exporting === 'pdf' ? <Loader2 size={18} className="animate-spin" /> : <FileText size={18} />} Descargar reporte PDF
          </button>
          <button disabled={!!exporting} onClick={() => run('csv')} className="w-full h-12 rounded-full bg-surface ring-1 ring-black/10 [html:not(.light)_&]:ring-white/15 text-white font-semibold transition-all flex items-center justify-center gap-2 disabled:opacity-60">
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
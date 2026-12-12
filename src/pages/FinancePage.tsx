/**
 * ════════════════════════════════════════════════════════════════════
 * 💰 FINANZAS (Fase 1 · rehecha con la forma del Inicio)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace, de arriba abajo:
 *   • Cabecera con el mes ‹ › (si el mes nuevo está vacío abre el anterior).
 *   • 4 mosaicos para cambiar de parte, cada uno con su dato:
 *     Movimientos · Metas · Reportes · Análisis.
 *   • Movimientos: tarjeta negra como la del Inicio (te queda, línea del mes,
 *     Entró/Salió), barra de 4 botones (Gasto, Ingreso, Dictar, Escanear) y
 *     la lista por día con el total del día. Tocar uno abre "Editar".
 *   • Metas: tarjeta violeta con lo ahorrado, metas que se deslizan, Kai.
 *   • Reportes: meses en barras, vista previa del reporte, PDF, Excel, WhatsApp.
 *   • Análisis: el mismo de /analisis, aquí adentro (AnalysisContent).
 * Datos: utils/database.ts (transactions, goals). Esta pantalla solo cambia
 * lo que tú editas o borras; nunca borra nada sola.
 * ════════════════════════════════════════════════════════════════════
 */
import { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Plus, Trash2, Pencil, Search, X, ChevronLeft, ChevronRight, ArrowDownRight, ArrowUpRight, Mic, ScanLine, ArrowLeftRight, Target, FileText, BarChart3, Loader2, MessageCircle, ArrowUp, ArrowDown } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import MoneyInput from '../components/ui/MoneyInput';
import ModuleHeader from '../components/ui/ModuleHeader';
import BottomSheet from '../components/ui/BottomSheet';
import Kai from '../components/assistant/Kai';
import PiggyCounter from '../components/goals/PiggyCounter';
import { CATEGORY_LOOK } from '../components/finance/CategoryDonut';
import { AnalysisContent } from './AnalysisPage';
import { askConfirm } from '../components/ui/ConfirmDialog';
import { formatCOP, todayISO, parseLocalDate } from '../utils/format';
import { db, migrateData, type Transaction, type SavingsGoal } from '../utils/database';
import { notify } from '../services/notificationService';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, guessCategory, segmentOf, SEGMENT_INFO } from '../utils/categories';
import { getPrefs, cycleFor, inCycle } from '../utils/prefs';
import { usePageTour } from '../components/tour/Tour';
import { shrinkPhoto } from '../utils/photo';
import { haptic } from '../utils/haptics';

type Section = 'mov' | 'met' | 'rep' | 'ana';
const categoriesFor = (t: 'income' | 'expense'): readonly string[] => (t === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES);
const short = (n: number) => n >= 1e6 ? `$${(n / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 1 })} M` : n >= 1e3 ? `$${Math.round(n / 1e3)} mil` : formatCOP(n);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const MONTH_LONG = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const GOAL_COLORS = ['#C6F432', '#2F6BFF', '#FF8A3D', '#FF5A5F', '#22C55E', '#F472B6'];
const goalEmoji = (n: string) => { const s = n.toLowerCase(); return /navidad|diciembre/.test(s) ? '🎄' : /emergencia|imprevist/.test(s) ? '🛟' : /moto|carro|bici/.test(s) ? '🛵' : /viaje|vacacion|playa/.test(s) ? '🏖️' : /casa|apartamento|arriendo/.test(s) ? '🏠' : /estudio|curso|universidad/.test(s) ? '🎓' : /celular|computador|tv/.test(s) ? '📱' : '🎯'; };
const sectionFromParam = (p: string | null): Section => (p === 'metas' ? 'met' : p === 'reportes' ? 'rep' : p === 'analisis' ? 'ana' : 'mov');

export default function FinancePage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [section, setSection] = useState<Section>(() => sectionFromParam(params.get('tab')));
  const [piggyOpen, setPiggyOpen] = useState(() => params.get('alcancia') === '1');
  useEffect(() => { if (params.has('tab') || params.has('alcancia')) setParams({}, { replace: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [offset, setOffset] = useState(0);
  const [autoMoved, setAutoMoved] = useState(false);

  // Editar un movimiento
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [txDate, setTxDate] = useState(todayISO());
  const [txType, setTxType] = useState<'income' | 'expense'>('expense');
  const [txAmount, setTxAmount] = useState(0);
  const [txCategory, setTxCategory] = useState('Mercado');
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [txDesc, setTxDesc] = useState('');
  // Lista
  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);
  const [filter, setFilter] = useState<'todo' | 'gastos' | 'ingresos' | 'fijos'>('todo');
  // Metas
  const [newGoalOpen, setNewGoalOpen] = useState(false);
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState(0);
  const [goalDeadline, setGoalDeadline] = useState('');
  const [goalPhoto, setGoalPhoto] = useState<string | undefined>();
  const [depositFor, setDepositFor] = useState<SavingsGoal | null>(null);
  const [depositAmount, setDepositAmount] = useState(0);
  // Reportes
  const [reportPeriod, setReportPeriod] = useState(() => todayISO().slice(0, 7));
  const [exporting, setExporting] = useState<'pdf' | 'csv' | null>(null);

  usePageTour('finanzas', [
    { target: 'fin-tiles', title: 'Cuatro partes', text: 'Movimientos, Metas, Reportes y Análisis. Cada mosaico te muestra un dato; tócalo para abrir esa parte.' },
    { target: 'fin-month', title: 'Cambia de mes', text: 'Con las flechas ves lo que entró y salió en cualquier mes.' },
    { target: 'fin-actions', title: 'Anota rápido', text: 'Gasto, Ingreso, Dictar o Escanear una factura. Para corregir algo, tócalo en la lista.' },
  ]);

  const loadData = async () => {
    try {
      const [txs, gals] = await Promise.all([db.transactions.toArray(), db.goals.toArray()]);
      setTransactions(txs.sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? 0) - (a.createdAt ?? 0)));
      setGoals(gals);
    } catch { /* sin datos */ }
  };
  useEffect(() => {
    (async () => { try { await migrateData(); await loadData(); } finally { setLoading(false); } })();
    const on = () => { loadData(); };
    window.addEventListener('mf:data-changed', on);
    return () => window.removeEventListener('mf:data-changed', on);
  }, []);

  // ═══ Mes que se ve ═══
  const payDay = getPrefs().payDay;
  const cycle = useMemo(() => cycleFor(new Date(), payDay, offset), [payDay, offset]);
  const prevCycle = useMemo(() => cycleFor(new Date(), payDay, offset - 1), [payDay, offset]);
  // Si el mes actual aún no tiene nada y el anterior sí, abre el anterior (una sola vez).
  useEffect(() => {
    if (loading || autoMoved || offset !== 0) return;
    setAutoMoved(true);
    const cur = cycleFor(new Date(), payDay, 0), prev = cycleFor(new Date(), payDay, -1);
    if (!transactions.some(t => inCycle(t.date, cur)) && transactions.some(t => inCycle(t.date, prev))) setOffset(-1);
  }, [loading]); // eslint-disable-line react-hooks/exhaustive-deps
  const isNow = offset === 0;
  const monthName = cycle.isCalendar ? cap(cycle.label) : cycle.label;
  const cycleTx = transactions.filter(t => inCycle(t.date, cycle));
  const income = cycleTx.filter(t => t.type === 'income').reduce((a, t) => a + t.amount, 0);
  const expense = cycleTx.filter(t => t.type === 'expense').reduce((a, t) => a + t.amount, 0);
  const left = income - expense;
  const prevExpense = transactions.filter(t => t.type === 'expense' && inCycle(t.date, prevCycle)).reduce((a, t) => a + t.amount, 0);
  const expDelta = prevExpense > 0 ? Math.round(((expense - prevExpense) / prevExpense) * 100) : null;

  // Línea del mes: saldo acumulado día a día
  const line = useMemo(() => {
    const days = cycle.days, pts: number[] = []; let acc = 0;
    const byDay = new Map<string, number>();
    for (const t of cycleTx) byDay.set(t.date.slice(0, 10), (byDay.get(t.date.slice(0, 10)) ?? 0) + (t.type === 'income' ? t.amount : -t.amount));
    const lastDay = isNow ? Math.min(days, Math.round((parseLocalDate(todayISO()).getTime() - cycle.start.getTime()) / 86400000) + 1) : days;
    for (let i = 0; i < lastDay; i++) { const d = new Date(cycle.start); d.setDate(d.getDate() + i); const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; acc += byDay.get(k) ?? 0; pts.push(acc); }
    return pts.length ? pts : [0];
  }, [cycleTx, cycle, isNow]);

  // ═══ Editar / borrar ═══
  const openEdit = (tx: Transaction) => { setEditingTxId(tx.id); setTxDate(tx.date); setTxType(tx.type); setTxAmount(tx.amount); setTxCategory(tx.category); setTxDesc(tx.description); setCategoryTouched(true); };
  const closeEdit = () => setEditingTxId(null);
  const saveEdit = async () => {
    if (!editingTxId) return;
    if (!txAmount || !txDesc.trim()) { notify({ title: 'Faltan datos', message: 'Completa el monto y la descripción.', type: 'error' }); return; }
    await db.transactions.update(editingTxId, { date: txDate, type: txType, amount: txAmount, category: txCategory, description: txDesc.trim() });
    notify({ title: 'Movimiento actualizado', message: `${txDesc.trim()}: ${formatCOP(txAmount)}`, type: 'success' });
    closeEdit(); await loadData(); window.dispatchEvent(new Event('mf:data-changed'));
  };
  const onDescChange = (v: string) => { setTxDesc(v); if (!categoryTouched) { const g = guessCategory(v, txType); if (g) setTxCategory(g); } };
  const onTypeChange = (t: 'income' | 'expense') => { setTxType(t); if (!categoriesFor(t).includes(txCategory)) setTxCategory(guessCategory(txDesc, t) ?? categoriesFor(t)[0]); };
  const removeTx = async () => {
    if (!editingTxId) return;
    if (!await askConfirm({ title: `¿Eliminar ${txDesc}?`, message: `${txType === 'income' ? 'Ingreso' : 'Gasto'} de ${formatCOP(txAmount)}. Esto no se puede deshacer.`, icon: 'trash', tone: 'danger', confirmText: 'Sí, eliminar' })) return;
    await db.transactions.delete(editingTxId); closeEdit(); await loadData(); window.dispatchEvent(new Event('mf:data-changed'));
  };

  // ═══ Metas ═══
  const goalInfo = (g: SavingsGoal) => {
    const daysLeft = g.deadline ? Math.max(1, Math.ceil((parseLocalDate(g.deadline).getTime() - Date.now()) / 86400000)) : 0;
    const remaining = Math.max(0, g.targetAmount - g.currentAmount);
    return { pct: g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0, perDay: daysLeft ? remaining / daysLeft : 0, daysLeft, remaining };
  };
  const pickPhoto = async (f: File | undefined, goal?: SavingsGoal) => {
    if (!f) return;
    try { const ph = await shrinkPhoto(f); if (goal) { await db.goals.update(goal.id, { photo: ph }); await loadData(); } else setGoalPhoto(ph); }
    catch { notify({ title: 'No se pudo usar esa foto', message: 'Prueba con otra imagen.', type: 'error' }); }
  };
  const addGoal = async () => {
    if (!goalName.trim() || !goalTarget || !goalDeadline) { notify({ title: 'Faltan datos', message: 'Completa nombre, monto y fecha.', type: 'error' }); return; }
    await db.goals.add({ id: crypto.randomUUID(), name: goalName.trim(), targetAmount: goalTarget, currentAmount: 0, deadline: goalDeadline, createdAt: new Date().toISOString(), ...(goalPhoto ? { photo: goalPhoto } : {}) });
    notify({ title: 'Meta creada', message: goalName.trim(), type: 'success' });
    setGoalName(''); setGoalTarget(0); setGoalDeadline(''); setGoalPhoto(undefined); setNewGoalOpen(false); await loadData();
  };
  const deposit = async () => {
    if (!depositFor || !depositAmount) return;
    await db.goals.update(depositFor.id, { currentAmount: depositFor.currentAmount + depositAmount });
    notify({ title: 'Abono a tu meta', message: `${formatCOP(depositAmount)} para ${depositFor.name}`, type: 'success' });
    setDepositFor(null); setDepositAmount(0); await loadData();
  };
  const removeGoal = async (g: SavingsGoal) => {
    if (!await askConfirm({ title: `¿Eliminar la meta ${g.name}?`, message: `Llevas ${formatCOP(g.currentAmount)}. Esto no se puede deshacer.`, icon: 'trash', tone: 'danger', confirmText: 'Sí, eliminar' })) return;
    await db.goals.delete(g.id); setDepositFor(null); await loadData();
  };
  const saved = goals.reduce((a, g) => a + g.currentAmount, 0);
  const targetAll = goals.reduce((a, g) => a + g.targetAmount, 0);
  const avgPct = goals.length ? Math.round(goals.reduce((a, g) => a + goalInfo(g).pct, 0) / goals.length) : 0;

  // ═══ Reportes ═══
  const months = useMemo(() => {
    const out: { p: string; label: string; exp: number }[] = []; const d = new Date();
    for (let i = 5; i >= 0; i--) { const m = new Date(d.getFullYear(), d.getMonth() - i, 1); const p = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`; out.push({ p, label: cap(MONTH_LONG[m.getMonth()].slice(0, 3)), exp: transactions.filter(t => t.type === 'expense' && t.date.startsWith(p)).reduce((a, t) => a + t.amount, 0) }); }
    return out;
  }, [transactions]);
  const repTx = transactions.filter(t => t.date.startsWith(reportPeriod));
  const repIn = repTx.filter(t => t.type === 'income').reduce((a, t) => a + t.amount, 0);
  const repOut = repTx.filter(t => t.type === 'expense').reduce((a, t) => a + t.amount, 0);
  const repCats = (() => { const m = new Map<string, number>(); for (const t of repTx) if (t.type === 'expense') m.set(t.category, (m.get(t.category) ?? 0) + t.amount); return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4); })();
  const repName = (() => { const [y, m] = reportPeriod.split('-').map(Number); return `${cap(MONTH_LONG[m - 1])} ${y}`; })();
  const runReport = async (f: 'pdf' | 'csv') => {
    setExporting(f);
    try { const { generateFinancialReport } = await import('../services/exportService'); await generateFinancialReport(reportPeriod, f); }
    catch (e) { console.error(e); notify({ title: 'No se pudo generar', message: 'Intenta de nuevo.', type: 'error' }); }
    finally { setExporting(null); }
  };
  const shareWhatsApp = () => {
    const txt = `📊 Mi Finanzas · ${repName}\nEntró: ${formatCOP(repIn)}\nSalió: ${formatCOP(repOut)}\nMe quedó: ${formatCOP(repIn - repOut)}${repCats.length ? `\nEn qué se fue: ${repCats.map(([c, v]) => `${c} ${Math.round((v / Math.max(1, repOut)) * 100)} %`).join(', ')}` : ''}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, '_blank', 'noopener,noreferrer');
  };

  if (loading) return <div className="flex h-[60vh] items-center justify-center text-slate-400">Cargando tus datos…</div>;

  // ═══ Mosaicos ═══
  const TILES: { id: Section; label: string; sub: string; Icon: typeof Target; col: string; fg: string }[] = [
    { id: 'mov', label: 'Movimientos', sub: `${cycleTx.length} en ${cycle.short}`, Icon: ArrowLeftRight, col: '#C6F432', fg: '#111216' },
    { id: 'met', label: 'Metas', sub: goals.length ? `${goals.length} · ${avgPct} %` : 'Crea una', Icon: Target, col: '#8B6CFF', fg: '#FFFFFF' },
    { id: 'rep', label: 'Reportes', sub: 'PDF y Excel', Icon: FileText, col: '#2F6BFF', fg: '#FFFFFF' },
    { id: 'ana', label: 'Análisis', sub: expDelta == null ? 'Tu mes' : `${expDelta > 0 ? '+' : '−'}${Math.abs(expDelta)} % gasto`, Icon: BarChart3, col: '#FF8A3D', fg: '#111216' },
  ];

  // Lista agrupada por día
  const q = search.trim().toLowerCase();
  const base = q ? transactions : cycleTx;
  const shown = base.filter(t =>
    (filter === 'todo' || (filter === 'ingresos' ? t.type === 'income' : filter === 'gastos' ? t.type === 'expense' : t.type === 'expense' && segmentOf('expense', t.category) === 'obligatorio')) &&
    (!q || t.description.toLowerCase().includes(q) || t.category.toLowerCase().includes(q)));
  const groups: { key: string; label: string; total: number; items: Transaction[] }[] = [];
  for (const t of shown) {
    const k = t.date.slice(0, 10); let g = groups[groups.length - 1];
    if (!g || g.key !== k) { const d = parseLocalDate(k); const today = parseLocalDate(todayISO()); const diff = Math.round((today.getTime() - d.getTime()) / 86400000); g = { key: k, label: diff === 0 ? 'Hoy' : diff === 1 ? 'Ayer' : cap(d.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'short' }).replace('.', '')), total: 0, items: [] }; groups.push(g); }
    g.items.push(t); g.total += t.type === 'income' ? t.amount : -t.amount;
  }
  const FILTERS = { todo: 'Todo', gastos: 'Gastos', ingresos: 'Ingresos', fijos: 'Fijos' } as const;
  const nextFilter = () => setFilter(f => (f === 'todo' ? 'gastos' : f === 'gastos' ? 'ingresos' : f === 'ingresos' ? 'fijos' : 'todo'));

  // Dibujo de la línea
  const W = 300, HH = 46;
  const lo = Math.min(0, ...line), hi = Math.max(1, ...line);
  const xy = line.map((v, i) => [line.length === 1 ? W : (i * W) / (line.length - 1), HH - ((v - lo) / (hi - lo || 1)) * HH]);
  const path = xy.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const end = xy[xy.length - 1];

  const quick = (detail?: string) => { haptic('light'); window.dispatchEvent(new CustomEvent('mf:quick-add', detail ? { detail } : undefined)); };

  return (
    <div className="pb-28">
      <ModuleHeader module="finanzas" subtitle={section === 'mov' ? `${isNow ? 'Este mes' : 'Viendo'}: ${monthName}` : undefined} right={section === 'mov' ? (
        <div data-tour="fin-month" className="h-10 rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] flex items-center shrink-0">
          <button onClick={() => setOffset(o => o - 1)} aria-label="Mes anterior" className="w-9 h-10 flex items-center justify-center text-slate-400"><ChevronLeft size={18} /></button>
          <span className="text-[12.5px] font-semibold text-white min-w-[34px] text-center capitalize">{cycle.short}</span>
          <button onClick={() => setOffset(o => Math.min(0, o + 1))} disabled={isNow} aria-label="Mes siguiente" className="w-9 h-10 flex items-center justify-center text-slate-400 disabled:opacity-30"><ChevronRight size={18} /></button>
        </div>
      ) : undefined} />
      <PiggyCounter open={piggyOpen} onClose={() => setPiggyOpen(false)} goals={goals} onSaved={loadData} />

      {/* ═══ 4 mosaicos ═══ */}
      <div data-tour="fin-tiles" role="tablist" aria-label="Partes de Finanzas" className="-mt-1 grid grid-cols-4 gap-2">
        {TILES.map(({ id, label, sub, Icon, col, fg }) => {
          const on = section === id;
          return (
            <motion.button key={id} role="tab" aria-selected={on} whileTap={{ scale: 0.95 }} onClick={() => { haptic('light'); setSection(id); }}
              className="h-[86px] rounded-[20px] p-2.5 flex flex-col justify-between text-left transition-colors"
              style={on ? { background: col, color: fg, boxShadow: `0 10px 22px ${col}40` } : undefined}>
              <span className={`w-8 h-8 rounded-full flex items-center justify-center ${on ? '' : ''}`} style={on ? { background: fg === '#111216' ? 'rgba(17,18,22,0.12)' : 'rgba(255,255,255,0.2)', color: fg } : { background: `${col}26`, color: col }}><Icon size={16} strokeWidth={2.3} /></span>
              <span className="min-w-0 w-full">
                <span className={`block text-[12px] font-bold leading-[15px] truncate ${on ? '' : 'text-white'}`}>{label}</span>
                <span className={`block text-[10px] truncate ${on ? 'opacity-80' : 'text-slate-400'}`}>{sub}</span>
              </span>
            </motion.button>
          );
        })}
      </div>
      <style>{`[data-tour="fin-tiles"] > button[aria-selected="false"]{background:rgb(var(--c-surface));box-shadow:0 4px 14px rgba(16,24,40,0.06)}`}</style>

      <AnimatePresence mode="wait">
        <motion.div key={section} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }} className="mt-3 space-y-3">

          {/* ═══════════ MOVIMIENTOS ═══════════ */}
          {section === 'mov' && <>
            <div className="theme-dark rounded-[28px] bg-[#111216] [html:not(.light)_&]:bg-black [html:not(.light)_&]:ring-1 [html:not(.light)_&]:ring-[#262A35] px-4 pt-3.5 pb-4 text-[#FFFFFF] overflow-hidden">
              <div className="flex items-center gap-2 text-[12.5px] text-[#A1A6B4] flex-wrap">
                {income === 0 ? (expense ? `Llevas gastado en ${monthName.toLowerCase()}` : `${monthName}: aún sin movimientos`) : isNow ? `Te queda en ${monthName.toLowerCase()}` : `Te quedó en ${monthName.toLowerCase()}`}
                {income > 0 && left > 0 && <span className="h-[22px] px-2 rounded-full bg-[#C6F432]/15 text-[#C6F432] text-[11px] font-bold flex items-center">ahorraste {Math.round((left / income) * 100)} %</span>}
                {income > 0 && left < 0 && <span className="h-[22px] px-2 rounded-full bg-[#FF5A5F]/20 text-[#FF8A8A] text-[11px] font-bold flex items-center">te pasaste</span>}
              </div>
              <p className="v3-head text-[30px] font-semibold tracking-tight leading-tight">{formatCOP(income === 0 ? expense : Math.abs(left))}</p>
              <svg viewBox={`0 -4 ${W} ${HH + 8}`} className="w-full mt-1 overflow-visible" style={{ height: HH + 8 }} aria-hidden="true">
                <defs><linearGradient id="finArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#C6F432" stopOpacity="0.35" /><stop offset="100%" stopColor="#C6F432" stopOpacity="0" /></linearGradient></defs>
                <path d={`${path} L ${W} ${HH} L 0 ${HH} Z`} fill="url(#finArea)" />
                <motion.path d={path} fill="none" stroke="#C6F432" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1 }} />
                <circle cx={end[0]} cy={end[1]} r="5" fill="#C6F432" stroke="#000" strokeWidth="2" />
              </svg>
              <div className="flex gap-1.5 mt-2 flex-wrap">
                <span className="h-7 px-2.5 rounded-full bg-white/[0.08] text-[12px] flex items-center gap-1"><ArrowUp size={13} className="text-[#4ADE80]" />Entró {short(income)}</span>
                <span className="h-7 px-2.5 rounded-full bg-white/[0.08] text-[12px] flex items-center gap-1"><ArrowDown size={13} className="text-[#FF5A5F]" />Salió {short(expense)}</span>
                <span className="ml-auto h-7 px-2.5 rounded-full bg-[#C6F432] text-[#111216] text-[11.5px] font-bold flex items-center">{cycleTx.length} movimiento{cycleTx.length === 1 ? '' : 's'}</span>
              </div>
              {autoMoved && offset === -1 && <button onClick={() => setOffset(0)} className="mt-3 w-full h-9 rounded-full bg-white/[0.08] text-[12px] text-[#E5E7EB]">{cap(cycleFor(new Date(), payDay, 0).label)} aún no tiene movimientos · ver de todos modos</button>}
            </div>

            {/* Barra de 4 botones, como en el Inicio */}
            <div data-tour="fin-actions" className="relative rounded-[26px] bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] h-[82px] px-1.5 flex items-center">
              <span aria-hidden="true" className="absolute -top-[9px] left-1/2 -ml-[18px] w-9 h-[18px] rounded-b-[18px] bg-appbg" />
              {([['Gasto', ArrowDownRight, () => quick('expense'), true], ['Ingreso', ArrowUpRight, () => quick('income'), false], ['Dictar', Mic, () => quick('voice'), false], ['Escanear', ScanLine, () => navigate('/escaner'), false]] as const).map(([l, Icon, fn, main]) => (
                <button key={l} onClick={fn} className="flex-1 flex flex-col items-center gap-1.5 active:scale-95 transition-transform">
                  <span className={`w-12 h-12 rounded-full flex items-center justify-center ${main ? 'bg-[#111216] text-[#C6F432] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216]' : 'bg-black/[0.04] [html:not(.light)_&]:bg-white/[0.06] text-white ring-1 ring-black/[0.06] [html:not(.light)_&]:ring-white/[0.08]'}`}><Icon size={21} strokeWidth={2.2} /></span>
                  <span className="text-[11.5px] font-semibold text-white">{l}</span>
                </button>
              ))}
            </div>

            {/* Lista */}
            <div className="flex items-center justify-between pt-1">
              <h2 className="v3-head text-[16px] font-semibold text-white">{q ? 'Resultados' : 'Lo que entró y salió'}</h2>
              <div className="flex gap-2">
                <button onClick={() => { setSearching(v => !v); if (searching) setSearch(''); }} aria-label="Buscar" aria-pressed={searching} className={`w-9 h-9 rounded-full flex items-center justify-center ${searching ? 'bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216]' : 'bg-surface text-white'}`}><Search size={16} /></button>
                <button onClick={nextFilter} className={`h-9 px-3 rounded-full text-[12px] font-semibold ${filter !== 'todo' ? 'bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216]' : 'bg-surface text-white'}`}>{FILTERS[filter]} ▾</button>
              </div>
            </div>
            <AnimatePresence>
              {searching && (
                <motion.label initial={{ height: 0, opacity: 0 }} animate={{ height: 48, opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="rounded-full bg-surface flex items-center gap-2.5 px-4 text-slate-400 overflow-hidden">
                  <Search size={17} aria-hidden="true" />
                  <input autoFocus value={search} onChange={e => setSearch(e.target.value)} placeholder="Busca en todos los meses: pan, arriendo…" aria-label="Buscar movimientos" className="flex-1 min-w-0 bg-transparent outline-none text-[14px] text-white placeholder:text-slate-400" />
                  {search && <button onClick={() => setSearch('')} aria-label="Borrar búsqueda"><X size={16} /></button>}
                </motion.label>
              )}
            </AnimatePresence>
            {groups.length ? groups.map(g => (
              <section key={g.key} aria-label={g.label}>
                <div className="flex justify-between px-1 mb-1.5 text-[12px] text-slate-400"><span>{g.label}</span><span className={g.total >= 0 ? 'text-[#16A34A] [html:not(.light)_&]:text-[#4ADE80]' : ''}>{g.total >= 0 ? '+' : '−'}{formatCOP(Math.abs(g.total))}</span></div>
                <div className="rounded-[22px] bg-surface px-3.5 shadow-[0_4px_14px_rgba(16,24,40,0.06)]">
                  {g.items.map((tx, i) => {
                    const [emoji, col] = tx.type === 'income' ? ['💵', '#22C55E'] : (CATEGORY_LOOK[tx.category] ?? ['•', '#94A3B8']);
                    return (
                      <button key={tx.id} onClick={() => openEdit(tx)} aria-label={`${tx.description}, ${formatCOP(tx.amount)}. Tocar para editar`}
                        className={`w-full min-h-[56px] py-2 flex items-center gap-3 text-left ${i ? 'border-t border-black/[0.06] [html:not(.light)_&]:border-white/[0.07]' : ''}`}>
                        <span className="w-[38px] h-[38px] rounded-[12px] flex items-center justify-center text-[17px] shrink-0" style={{ background: `${col}2E` }} aria-hidden="true">{emoji}</span>
                        <span className="flex-1 min-w-0"><span className="block text-[14px] font-semibold text-white truncate">{tx.description}</span><span className="block text-[11.5px] text-slate-400 truncate">{tx.type === 'income' ? 'Ingreso' : `${tx.category} · ${SEGMENT_INFO[segmentOf('expense', tx.category) as 'obligatorio'].short.toLowerCase()}`}{q ? ` · ${parseLocalDate(tx.date).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}` : ''}</span></span>
                        <span className={`text-[14px] font-bold shrink-0 ${tx.type === 'income' ? 'text-[#16A34A] [html:not(.light)_&]:text-[#4ADE80]' : 'text-white'}`}>{tx.type === 'income' ? '+' : '−'}{formatCOP(tx.amount)}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )) : (
              <div className="rounded-[24px] bg-surface p-5 text-center">
                <p className="text-[14px] font-semibold text-white">{q || filter !== 'todo' ? 'Nada con ese filtro' : `${monthName} no tiene movimientos`}</p>
                <p className="mt-1 text-[12.5px] text-slate-400">{q || filter !== 'todo' ? 'Prueba otra palabra o vuelve a Todo.' : 'Usa los botones de arriba o el + para anotar algo.'}</p>
              </div>
            )}
          </>}

          {/* ═══════════ METAS ═══════════ */}
          {section === 'met' && <>
            <div className="relative overflow-hidden rounded-[28px] p-4 text-[#FFFFFF]" style={{ background: 'linear-gradient(135deg,#8B6CFF 0%,#5B3FE0 100%)' }}>
              <span aria-hidden="true" className="absolute -right-8 -top-8 w-36 h-36 rounded-full bg-[#FFFFFF]/10" />
              <p className="relative text-[12.5px] opacity-85">Ahorrado en tus metas</p>
              <p className="relative v3-head text-[30px] font-semibold leading-tight">{formatCOP(saved)}</p>
              <div className="relative mt-2.5 h-2.5 rounded-full bg-[#FFFFFF]/20 overflow-hidden flex">
                {goals.map((g, i) => <motion.span key={g.id} initial={{ width: 0 }} animate={{ width: `${targetAll ? (g.currentAmount / targetAll) * 100 : 0}%` }} transition={{ duration: 0.9, delay: i * 0.08 }} style={{ background: GOAL_COLORS[i % GOAL_COLORS.length] }} />)}
              </div>
              <p className="relative mt-1.5 text-[11.5px] opacity-85">{targetAll ? `${Math.round((saved / targetAll) * 100)} % de todo lo que te propusiste · ${short(targetAll)}` : 'Crea tu primera meta con el +'}</p>
              <div className="relative mt-3 flex gap-2">
                <motion.button whileTap={{ scale: 0.97 }} onClick={() => setPiggyOpen(true)} className="flex-1 h-11 rounded-full bg-[#C6F432] text-[#111216] text-[13.5px] font-bold flex items-center justify-center gap-1.5"><span aria-hidden="true">🪙</span>Contar mi alcancía</motion.button>
                <motion.button whileTap={{ scale: 0.92 }} onClick={() => setNewGoalOpen(true)} aria-label="Nueva meta" className="w-11 h-11 rounded-full bg-[#FFFFFF]/20 flex items-center justify-center"><Plus size={20} strokeWidth={2.6} /></motion.button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1"><h2 className="v3-head text-[16px] font-semibold text-white">Tus metas</h2>{goals.length > 1 && <span className="text-[12px] text-slate-400">Desliza →</span>}</div>
            {goals.length ? (
              <div className="-mx-4 px-4 flex gap-2.5 overflow-x-auto snap-x snap-mandatory pb-1 no-scrollbar">
                {goals.map((g, i) => {
                  const { pct, perDay, daysLeft } = goalInfo(g);
                  const col = GOAL_COLORS[i % GOAL_COLORS.length], R = 27, Cc = 2 * Math.PI * R;
                  return (
                    <div key={g.id} className="snap-start shrink-0 w-[156px] min-h-[214px] rounded-[24px] bg-surface p-3.5 flex flex-col shadow-[0_4px_14px_rgba(16,24,40,0.06)]">
                      <div className="flex justify-between items-start">
                        <label className="relative w-[66px] h-[66px] cursor-pointer" aria-label={`Foto de ${g.name}`}>
                          <svg width="66" height="66" className="-rotate-90" aria-hidden="true">
                            <circle cx="33" cy="33" r={R} fill="none" strokeWidth="6" className="stroke-black/[0.07] [html:not(.light)_&]:stroke-white/10" />
                            <motion.circle cx="33" cy="33" r={R} fill="none" stroke={col} strokeWidth="6" strokeLinecap="round" strokeDasharray={Cc} initial={{ strokeDashoffset: Cc }} animate={{ strokeDashoffset: Cc * (1 - pct / 100) }} transition={{ duration: 1, delay: 0.1 + i * 0.07 }} />
                          </svg>
                          {g.photo ? <img src={g.photo} alt="" className="absolute inset-[10px] w-[46px] h-[46px] rounded-full object-cover" /> : <span className="absolute inset-0 flex items-center justify-center text-[24px]" aria-hidden="true">{goalEmoji(g.name)}</span>}
                          <input type="file" accept="image/*" className="sr-only" onChange={e => pickPhoto(e.target.files?.[0], g)} />
                        </label>
                        <span className="text-[15px] font-bold" style={{ color: pct >= 100 ? '#22C55E' : col === '#C6F432' ? undefined : col }}>{pct}%</span>
                      </div>
                      <p className="mt-2.5 text-[14px] font-bold text-white leading-[17px] line-clamp-2">{g.name}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400 leading-[14px]">{short(g.currentAmount)} de {short(g.targetAmount)}</p>
                      <p className="text-[11px] text-slate-400">{pct >= 100 ? '¡Cumplida! 🎉' : g.deadline ? `${daysLeft} días · ${short(perDay)}/día` : 'Sin fecha'}</p>
                      <button onClick={() => { setDepositFor(g); setDepositAmount(0); }} className="mt-auto pt-2.5"><span className="h-9 rounded-full bg-black/[0.05] [html:not(.light)_&]:bg-white/[0.07] text-[12.5px] font-semibold text-white flex items-center justify-center gap-1"><Plus size={14} strokeWidth={2.6} />Abonar</span></button>
                    </div>
                  );
                })}
                <button onClick={() => setNewGoalOpen(true)} className="snap-start shrink-0 w-[120px] min-h-[214px] rounded-[24px] border-2 border-dashed border-black/15 [html:not(.light)_&]:border-white/15 text-slate-400 flex flex-col items-center justify-center gap-2"><Plus size={26} /><span className="text-[12.5px] font-semibold">Nueva meta</span></button>
              </div>
            ) : (
              <button onClick={() => setNewGoalOpen(true)} className="w-full rounded-[24px] border-2 border-dashed border-black/15 [html:not(.light)_&]:border-white/15 p-6 text-center">
                <p className="text-[14px] font-semibold text-white">Crea tu primera meta</p>
                <p className="mt-1 text-[12.5px] text-slate-400">Navidad, la moto, un fondo para emergencias…</p>
              </button>
            )}
            {(() => {
              const next = goals.filter(g => g.currentAmount < g.targetAmount && g.deadline).sort((a, b) => a.deadline.localeCompare(b.deadline))[0];
              if (!next) return null;
              const { remaining, perDay } = goalInfo(next);
              return (
                <div className="theme-dark rounded-full pl-1.5 pr-4 min-h-[62px] flex items-center gap-2 bg-[#111216] [html:not(.light)_&]:bg-black [html:not(.light)_&]:ring-1 [html:not(.light)_&]:ring-[#262A35] text-[#FFFFFF]">
                  <span className="w-12 h-12 shrink-0 flex items-center justify-center"><Kai size={44} mood="feliz" /></span>
                  <p className="flex-1 text-[12.5px] leading-snug py-2">Para <b>{next.name}</b> te faltan <b className="text-[#C6F432]">{formatCOP(remaining)}</b>: unos <b className="text-[#C6F432]">{formatCOP(perDay)} al día</b>.</p>
                </div>
              );
            })()}
          </>}

          {/* ═══════════ REPORTES ═══════════ */}
          {section === 'rep' && <>
            <h2 className="v3-head text-[16px] font-semibold text-white">Elige el mes</h2>
            <div className="flex gap-1.5" role="radiogroup" aria-label="Mes del reporte">
              {months.map(m => {
                const on = m.p === reportPeriod, max = Math.max(1, ...months.map(x => x.exp));
                return (
                  <button key={m.p} role="radio" aria-checked={on} onClick={() => setReportPeriod(m.p)} aria-label={`${m.label}: ${formatCOP(m.exp)} en gastos`}
                    className={`flex-1 h-[80px] rounded-[18px] flex flex-col items-center justify-end gap-1.5 pb-2 ${on ? 'bg-[#2F6BFF] text-[#FFFFFF]' : 'bg-surface text-white'}`}>
                    <motion.span className={`w-3 rounded-full ${on ? 'bg-[#FFFFFF]' : 'bg-black/[0.12] [html:not(.light)_&]:bg-white/15'}`} initial={{ height: 0 }} animate={{ height: Math.max(4, (m.exp / max) * 40) }} />
                    <span className="text-[12px] font-semibold">{m.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="relative pt-1.5 pb-1">
              <span aria-hidden="true" className="absolute left-5 right-5 top-0 bottom-3 rounded-[18px] bg-black/10 [html:not(.light)_&]:bg-[#2A2F3B] -rotate-3" />
              <div className="relative rounded-[18px] bg-[#F7F7F4] text-[#111216] p-4 shadow-[0_16px_30px_rgba(0,0,0,0.25)]">
                <div className="flex justify-between items-center"><span className="text-[10px] font-bold tracking-[0.08em] text-[#6B7280]">MI FINANZAS · REPORTE</span><span className="h-5 px-2 rounded-full bg-[#C6F432] text-[10px] font-bold flex items-center">Vista previa</span></div>
                <p className="v3-head text-[20px] font-semibold mt-1">{repName}</p>
                <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                  {[['Entró', repIn, '#ECF9C6', '#3F5A00'], ['Salió', repOut, '#FFE4E4', '#9F1239'], ['Te quedó', repIn - repOut, '#E6EDFF', '#1E3A8A']].map(([l, v, bg, fg]) => (
                    <div key={l as string} className="rounded-xl p-2 min-w-0" style={{ background: bg as string }}><p className="text-[10px]" style={{ color: fg as string }}>{l as string}</p><p className="text-[14px] font-bold truncate">{short(v as number)}</p></div>
                  ))}
                </div>
                {repCats.length ? (
                  <div className="mt-3 flex gap-3 items-center">
                    {(() => { let acc = 0; return (
                      <svg width="74" height="74" viewBox="0 0 42 42" className="-rotate-90 shrink-0" aria-hidden="true">
                        {repCats.map(([c, v]) => { const f = (v / Math.max(1, repOut)) * 100; const el = <circle key={c} cx="21" cy="21" r="15.9" fill="none" stroke={(CATEGORY_LOOK[c] ?? ['', '#94A3B8'])[1]} strokeWidth="7" strokeDasharray={`${f} ${100 - f}`} strokeDashoffset={-acc} />; acc += f; return el; })}
                      </svg>); })()}
                    <div className="flex-1 text-[11.5px] leading-[19px]">
                      {repCats.map(([c, v]) => <div key={c} className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-sm" style={{ background: (CATEGORY_LOOK[c] ?? ['', '#94A3B8'])[1] }} /><span className="flex-1 truncate">{c}</span><b>{Math.round((v / Math.max(1, repOut)) * 100)} %</b></div>)}
                    </div>
                  </div>
                ) : <p className="mt-3 text-[12px] text-[#6B7280]">Este mes no tiene gastos registrados.</p>}
                <p className="mt-3 text-[11px] text-[#6B7280]">El reporte completo trae también pagos fijos, tarjetas, deudas, metas, mercado y todos los movimientos ({repTx.length}).</p>
              </div>
            </div>
            <div className="flex gap-2">
              <button disabled={!!exporting} onClick={() => runReport('pdf')} className="flex-[1.3] h-[50px] rounded-full bg-[#C6F432] text-[#111216] text-[14px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-60">{exporting === 'pdf' ? <Loader2 size={17} className="animate-spin" /> : <ArrowDown size={17} />}Descargar PDF</button>
              <button disabled={!!exporting} onClick={() => runReport('csv')} className="flex-1 h-[50px] rounded-full bg-surface text-white text-[14px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60 shadow-[0_4px_14px_rgba(16,24,40,0.06)]">{exporting === 'csv' ? <Loader2 size={17} className="animate-spin" /> : <span aria-hidden="true">📗</span>}Excel</button>
            </div>
            <button onClick={shareWhatsApp} className="w-full h-12 rounded-full ring-1 ring-black/10 [html:not(.light)_&]:ring-white/15 text-white text-[13.5px] font-semibold flex items-center justify-center gap-1.5"><MessageCircle size={16} />Enviar el resumen por WhatsApp</button>
            <p className="text-[11px] text-slate-400 text-center px-4">WhatsApp se abre con el resumen escrito; tú eliges a quién mandarlo.</p>
          </>}

          {/* ═══════════ ANÁLISIS ═══════════ */}
          {section === 'ana' && <AnalysisContent />}
        </motion.div>
      </AnimatePresence>

      {/* Editar un movimiento */}
      <BottomSheet open={!!editingTxId} onClose={closeEdit} title="Editar movimiento" subtitle={txDesc || undefined}>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {(['expense', 'income'] as const).map(t => (
              <button key={t} onClick={() => onTypeChange(t)} aria-pressed={txType === t} className={`h-11 rounded-full text-[14px] font-semibold ${txType === t ? 'bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216]' : 'bg-surface text-white ring-1 ring-black/10 [html:not(.light)_&]:ring-white/10'}`}>{t === 'expense' ? 'Gasto' : 'Ingreso'}</button>
            ))}
          </div>
          <MoneyInput value={txAmount} onChange={setTxAmount} placeholder="Monto" prefix className="input-modern" />
          <input type="text" placeholder="Descripción (ej: Arriendo, Luz, Uber)" value={txDesc} onChange={e => onDescChange(e.target.value)} className="input-modern" />
          <div className="grid grid-cols-2 gap-2">
            <input type="date" value={txDate} onChange={e => setTxDate(e.target.value)} className="input-modern" aria-label="Fecha" />
            <select value={txCategory} onChange={e => { setTxCategory(e.target.value); setCategoryTouched(true); }} className="input-modern" aria-label="Categoría">
              {!categoriesFor(txType).includes(txCategory) && <option value={txCategory}>{txCategory}</option>}
              {categoriesFor(txType).map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <button onClick={saveEdit} className="btn-primary w-full flex items-center justify-center gap-2"><Pencil size={18} /> Guardar cambios</button>
          <button onClick={removeTx} className="w-full h-11 rounded-full text-[14px] font-semibold text-[#FF5A5F] flex items-center justify-center gap-2"><Trash2 size={16} /> Eliminar este movimiento</button>
        </div>
      </BottomSheet>

      {/* Abonar a una meta */}
      <BottomSheet open={!!depositFor} onClose={() => setDepositFor(null)} title={depositFor ? `Abonar a ${depositFor.name}` : ''} subtitle={depositFor ? `Llevas ${formatCOP(depositFor.currentAmount)} de ${formatCOP(depositFor.targetAmount)}` : undefined}>
        {depositFor && (
          <div className="space-y-3">
            <MoneyInput value={depositAmount} onChange={setDepositAmount} placeholder="¿Cuánto abonas?" prefix className="input-modern text-lg" />
            <div className="flex gap-2 flex-wrap">{[20000, 50000, 100000].map(v => <button key={v} onClick={() => setDepositAmount(v)} className={`h-9 px-3.5 rounded-full text-[12.5px] font-semibold ${depositAmount === v ? 'bg-[#C6F432] text-[#111216]' : 'bg-black/[0.05] [html:not(.light)_&]:bg-white/[0.07] text-white'}`}>{formatCOP(v)}</button>)}</div>
            <button onClick={deposit} disabled={!depositAmount} className="btn-primary w-full disabled:opacity-50">Abonar</button>
            <button onClick={() => removeGoal(depositFor)} className="w-full h-11 rounded-full text-[14px] font-semibold text-[#FF5A5F] flex items-center justify-center gap-2"><Trash2 size={16} /> Eliminar esta meta</button>
          </div>
        )}
      </BottomSheet>

      {/* Nueva meta */}
      <BottomSheet open={newGoalOpen} onClose={() => setNewGoalOpen(false)} title="Nueva meta" subtitle="Ponle nombre, cuánto y para cuándo">
        <div className="space-y-3">
          <input type="text" placeholder="Nombre de la meta" value={goalName} onChange={e => setGoalName(e.target.value)} className="input-modern" />
          <div className="grid grid-cols-2 gap-2">
            <MoneyInput value={goalTarget} onChange={setGoalTarget} placeholder="Monto objetivo" prefix className="input-modern" />
            <input type="date" value={goalDeadline} onChange={e => setGoalDeadline(e.target.value)} className="input-modern" aria-label="Fecha" />
          </div>
          <label className="flex items-center gap-3 rounded-xl ring-1 ring-black/10 [html:not(.light)_&]:ring-white/10 p-2 cursor-pointer">
            {goalPhoto ? <img src={goalPhoto} alt="" className="w-14 h-10 rounded-lg object-cover" /> : <span className="w-14 h-10 rounded-lg bg-black/[0.04] [html:not(.light)_&]:bg-white/[0.06] flex items-center justify-center text-xl" aria-hidden="true">📷</span>}
            <span className="text-sm text-white font-semibold">{goalPhoto ? 'Cambiar foto' : 'Foto de tu meta (opcional)'}<span className="block text-[11px] text-slate-400 font-normal">Se queda en tu celular</span></span>
            <input type="file" accept="image/*" className="sr-only" onChange={e => pickPhoto(e.target.files?.[0])} />
          </label>
          <button onClick={addGoal} className="w-full h-12 rounded-full bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216] font-semibold flex items-center justify-center gap-2"><Target size={18} /> Crear meta</button>
        </div>
      </BottomSheet>
    </div>
  );
}

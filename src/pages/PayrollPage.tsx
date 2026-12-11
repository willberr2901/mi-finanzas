/**
 * ════════════════════════════════════════════════════════════════════
 * 💼 MI NÓMINA
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: Proyecta tu próximo pago según tu contrato y las reglas del año,
 *           proyecta tus comisiones, guarda mes a mes lo estimado vs lo que te
 *           pagaron (con lectura del desprendible en el celular), y calcula
 *           prima, cesantías, vacaciones y una liquidación simulada.
 * Dónde se ve: Menú → Mi nómina (/nomina).
 * Reglas: services/payroll/payrollRules.ts · Datos: services/payroll/payrollStore.ts
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { motion, AnimatePresence, animate } from 'framer-motion';
import { Briefcase, Camera, Check, ChevronRight, Info, Pencil, Receipt, Sparkles, AlertTriangle, TrendingUp, LogOut, PlusCircle, Calculator, Copy, Scale, Wallet, BarChart3, ArrowUp, ArrowDown, Delete } from 'lucide-react';
import { pressKey } from '../components/quick/keypad';
import ModuleHeader from '../components/ui/ModuleHeader';
import BottomSheet from '../components/ui/BottomSheet';
import MoneyInput from '../components/ui/MoneyInput';
import Kai from '../components/assistant/Kai';
import { formatCOP } from '../utils/format';
import { haptic } from '../utils/haptics';
import { notify } from '../services/notificationService';
import {
  computeMonth, computeBenefits, indemnity, projectCommission, paramsFor, paramsInfo, sundayRate,
  type PayrollProfile, type Contract, type CommissionKind, type MonthInput, type Breakdown, type ExitReason,
} from '../services/payroll/payrollRules';
import { getProfile, saveProfile, listMonths, getMonth, saveMonth, ymOf, PAYROLL_EVENT, type MonthRecord } from '../services/payroll/payrollStore';
import { parsePayslip, SLIP_LABEL, type SlipKey } from '../services/payroll/payslipParser';

// ── Paleta del módulo ────────────────────────────────────────────────
const AC = '#2F6BFF', AC2 = '#8B6CFF', LI = '#C6F432', OK = '#22C55E', WA = '#FF8A3D', BAD = '#FF5A5F';
/** Lima como texto se pierde en fondo claro: para letras se usa el azul V3. */
const LT = '#2F6BFF';
const LINE_COLOR: Record<string, string> = { basico: AC, comision: LI, dominical: '#F472B6', nocturno: '#818CF8', extra_d: '#FB923C', extra_n: '#F59E0B', no_salarial: '#2DD4BF', auxilio: '#38BDF8', apoyo: AC, honorarios: AC };
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MONTHS_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const ymLabel = (ym: string, long = false) => { const [y, m] = ym.split('-').map(Number); return long ? `${MONTHS_L[m - 1]} ${y}` : MONTHS[m - 1]; };
const dateOfYm = (ym: string, day: number) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, Math.min(day, new Date(y, m, 0).getDate())); };
/** $1,2 M · $850 mil: para los mosaicos. */
const shortCOP = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 1 })} M` : `$${Math.round(n / 1000)} mil`);
const prevYm = (ym: string, n = 1) => { const [y, m] = ym.split('-').map(Number); return ymOf(new Date(y, m - 1 - n, 1)); };
const CONTRACTS: { id: Contract; label: string; hint: string }[] = [
  { id: 'indefinido', label: 'Indefinido', hint: 'La regla general' },
  { id: 'fijo', label: 'Término fijo', hint: 'Máximo 4 años' },
  { id: 'obra', label: 'Obra o labor', hint: 'Hasta que termine la obra' },
  { id: 'aprendiz', label: 'Aprendiz SENA', hint: 'Contrato especial' },
  { id: 'servicios', label: 'Prestación de servicios', hint: 'Sin prestaciones' },
];
const ROLES = ['Asesor comercial', 'Guarda de seguridad', 'Enfermería', 'Operario', 'Auxiliar administrativo', 'Call center', 'Conductor', 'Otro'];

// ── Utilidades visuales ──────────────────────────────────────────────
/** Número que cuenta hasta su valor (y anima los cambios). */
function Money({ value, className = '', sign = false }: { value: number; className?: string; sign?: boolean }) {
  const [v, setV] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (from.current === value) return;
    const c = animate(from.current, value, { duration: 1.1, ease: [0.2, 0.8, 0.2, 1], onUpdate: x => setV(x) });
    from.current = value;
    return () => c.stop();
  }, [value]);
  const n = Math.round(v);
  return <span className={`tabular-nums ${className}`}>{sign && n > 0 ? '+' : ''}{n < 0 ? '−' : ''}{formatCOP(Math.abs(n))}</span>;
}
const Card = ({ children, className = '', delay = 0 }: { children: ReactNode; className?: string; delay?: number }) => (
  <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
    className={`rounded-[24px] bg-surface shadow-[0_6px_20px_rgba(16,24,40,0.06)] ${className}`}>{children}</motion.section>
);
const Chip = ({ on, children, onClick, color = AC }: { on: boolean; children: ReactNode; onClick: () => void; color?: string }) => (
  <button type="button" onClick={onClick} aria-pressed={on}
    className={`px-3.5 py-2 rounded-full text-[13px] font-semibold transition-colors ${on ? 'text-[#FFFFFF]' : 'bg-surface text-white shadow-[0_2px_8px_rgba(16,24,40,0.05)]'}`}
    style={on ? { background: color === AC ? '#111216' : color } : undefined}>{children}</button>
);
const Note = ({ tone = 'info', children }: { tone?: 'info' | 'ok' | 'warn' | 'bad'; children: ReactNode }) => {
  const c = { info: AC, ok: OK, warn: WA, bad: BAD }[tone];
  const Icon = tone === 'ok' ? Check : tone === 'info' ? Info : AlertTriangle;
  return (
    <div className="flex gap-2.5 items-start rounded-2xl px-3.5 py-3 text-[12.5px] leading-snug text-white" style={{ background: `${c}18` }}>
      <Icon size={16} className="shrink-0 mt-px" style={{ color: c }} aria-hidden="true" /><span>{children}</span>
    </div>
  );
};
function Hours({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center justify-between py-2">
      <span className="text-[14px] text-slate-200">{label}</span>
      <div className="flex items-center gap-2">
        <button type="button" aria-label={`Menos ${label}`} onClick={() => onChange(Math.max(0, value - 1))} className="w-9 h-9 rounded-full bg-black/[0.05] [html:not(.light)_&]:bg-white/[0.07] text-lg font-bold">−</button>
        <input aria-label={label} inputMode="numeric" value={value} onChange={e => onChange(Math.max(0, Math.min(300, Number(e.target.value.replace(/\D/g, '')) || 0)))}
          className="w-14 h-9 rounded-full bg-black/[0.05] [html:not(.light)_&]:bg-white/[0.07] text-center font-bold tabular-nums" />
        <button type="button" aria-label={`Más ${label}`} onClick={() => onChange(value + 1)} className="w-9 h-9 rounded-full bg-[#111216] text-[#C6F432] text-lg font-bold">+</button>
      </div>
    </div>
  );
}

/** Próxima fecha de pago según el día de pago del perfil. */
function nextPayDate(p: PayrollProfile, now = new Date()): Date {
  const mk = (y: number, m: number) => new Date(y, m, Math.min(p.payDay, new Date(y, m + 1, 0).getDate()));
  let d = mk(now.getFullYear(), now.getMonth());
  if (d < new Date(now.getFullYear(), now.getMonth(), now.getDate())) d = mk(now.getFullYear(), now.getMonth() + 1);
  return d;
}

/** Comisión efectiva de un mes guardado (la del desprendible si existe). */
const commissionOf = (r: MonthRecord) => r.real?.concepts?.comision ?? r.input.commission;

// ════════════════════════════════════════════════════════════════════
export default function PayrollPage() {
  const [, setTick] = useState(0);
  useEffect(() => { const on = () => setTick(t => t + 1); window.addEventListener(PAYROLL_EVENT, on); return () => window.removeEventListener(PAYROLL_EVENT, on); }, []);
  const profile = getProfile();
  const [editing, setEditing] = useState(false);

  return (
    <div className="pb-28">
      <ModuleHeader module="nomina" right={profile ? (
        <button onClick={() => setEditing(true)} aria-label="Editar mi contrato" className="w-11 h-11 shrink-0 rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] flex items-center justify-center text-white"><Pencil size={17} /></button>
      ) : undefined} />
      {!profile || editing
        ? <Setup initial={profile} onDone={p => { saveProfile(p); setEditing(false); haptic('success'); notify({ title: 'Listo, ya calculo tu nómina', message: 'Con las reglas de Colombia 2026.', type: 'success' }); }} onCancel={profile ? () => setEditing(false) : undefined} />
        : <Dashboard profile={profile} />}
    </div>
  );
}

// ── Configuración en 4 pasos ─────────────────────────────────────────
function Setup({ initial, onDone, onCancel }: { initial?: PayrollProfile; onDone: (p: PayrollProfile) => void; onCancel?: () => void }) {
  const [step, setStep] = useState(0);
  const nowParams = paramsInfo(new Date());
  const MIN = nowParams.params.smmlv;
  const [p, setP] = useState<PayrollProfile>(initial ?? { contract: 'indefinido', salary: 0, role: 'Asesor comercial', commission: 'no', payFreq: 'mensual', payDay: 30, startDate: `${new Date().getFullYear()}-01-01` });
  const set = (x: Partial<PayrollProfile>) => setP(o => ({ ...o, ...x }));
  const canNext = step === 1 ? p.salary > 0 || p.contract === 'aprendiz' : true;
  const steps = [
    { title: '¿Qué tipo de contrato tienes?', body: (
      <>
        <div className="grid grid-cols-1 gap-2">
          {CONTRACTS.map(c => (
            <button key={c.id} type="button" onClick={() => set({ contract: c.id })} aria-pressed={p.contract === c.id}
              className={`flex items-center justify-between rounded-2xl px-4 py-3 text-left ring-1 transition-colors ${p.contract === c.id ? 'bg-[#7C7CFF22] ring-[#7C7CFF]' : 'bg-white/[0.04] ring-white/10'}`}>
              <span><span className="block font-bold text-[15px]">{c.label}</span><span className="block text-[12px] text-slate-400">{c.hint}</span></span>
              {p.contract === c.id && <Check size={18} style={{ color: AC }} />}
            </button>
          ))}
        </div>
        {p.contract === 'aprendiz' && <div className="mt-3 flex gap-2"><Chip on={p.apprenticeStage === 'lectiva'} onClick={() => set({ apprenticeStage: 'lectiva' })}>Etapa lectiva (75 %)</Chip><Chip on={p.apprenticeStage !== 'lectiva'} onClick={() => set({ apprenticeStage: 'productiva' })}>Etapa productiva (100 %)</Chip></div>}
        {p.contract === 'fijo' && <label className="mt-3 block text-[13px] text-slate-300">¿Cuándo termina el contrato?<input type="date" value={p.endDate ?? ''} onChange={e => set({ endDate: e.target.value })} className="mt-1 w-full rounded-xl bg-white/[0.06] px-3 py-2.5" /></label>}
        {p.contract === 'servicios' && <div className="mt-3"><Note tone="warn">En prestación de servicios no hay prima, cesantías ni vacaciones, y tú pagas salud, pensión y ARL sobre el 40 % del valor del contrato.</Note></div>}
      </>
    ) },
    { title: p.contract === 'servicios' ? '¿Cuánto vale tu contrato al mes?' : '¿Cuánto es tu salario básico?', body: (
      <>
        {p.contract !== 'aprendiz' && <MoneyInput value={p.salary} onChange={v => set({ salary: v })} prefix ariaLabel="Salario básico mensual" className="w-full h-14 px-4 rounded-2xl bg-surface border border-black/[0.06] [html:not(.light)_&]:border-white/10 text-white text-xl font-bold outline-none focus:border-[#7C7CFF]" />}
        {p.contract === 'aprendiz' && <Note>Como aprendiz recibes un apoyo de sostenimiento de {formatCOP(Math.round(MIN * (p.apprenticeStage === 'lectiva' ? 0.75 : 1)))} al mes (Ley 2466 de 2025).</Note>}
        {p.contract !== 'aprendiz' && p.salary > 0 && p.salary < MIN && p.contract !== 'servicios' && <div className="mt-2"><Note tone="warn">Es menos que el salario mínimo {nowParams.usingYear} ({formatCOP(MIN)}). Si trabajas tiempo completo, la ley no lo permite.</Note></div>}
        <p className="text-[13px] text-slate-300 mt-4 mb-2">Tu cargo</p>
        <div className="flex flex-wrap gap-2">{ROLES.map(r => <Chip key={r} on={p.role === r} onClick={() => set({ role: r })}>{r}</Chip>)}</div>
        <label className="mt-4 block text-[13px] text-slate-300">Fecha de ingreso<input type="date" value={p.startDate} onChange={e => set({ startDate: e.target.value || p.startDate })} className="mt-1 w-full rounded-xl bg-white/[0.06] px-3 py-2.5" /></label>
      </>
    ) },
    { title: '¿Ganas comisiones?', body: (
      <>
        <div className="flex gap-2 flex-wrap">
          <Chip on={p.commission === 'no'} onClick={() => set({ commission: 'no' })}>No</Chip>
          <Chip on={p.commission !== 'no'} onClick={() => set({ commission: p.commission === 'no' ? 'prestacional' : p.commission })}>Sí</Chip>
        </div>
        {p.commission !== 'no' && (
          <>
            <p className="text-[14px] font-bold mt-4">¿Cuentan para prima, cesantías y vacaciones?</p>
            <div className="grid grid-cols-2 gap-2 mt-2">
              {([['prestacional', 'Sí, prestacional', 'Lo normal por ley'], ['no_prestacional', 'No prestacional', 'Solo si se pactó']] as [CommissionKind, string, string][]).map(([k, t, h]) => (
                <button key={k} type="button" onClick={() => set({ commission: k })} aria-pressed={p.commission === k}
                  className={`rounded-2xl p-3 text-left ring-2 ${p.commission === k ? 'ring-[#7C7CFF] bg-[#7C7CFF1f]' : 'ring-transparent bg-white/[0.05]'}`}>
                  <span className="block font-bold text-[14px]">{t}</span><span className="block text-[11.5px] text-slate-400">{h}</span>
                </button>
              ))}
            </div>
            <div className="mt-3"><Note tone="warn">Por ley las comisiones son salario (art. 127 CST): suman para la prima, las cesantías y los aportes. Solo los bonos ocasionales pactados por escrito pueden ser no salariales (art. 128).</Note></div>
            <label className="mt-3 block text-[13px] text-slate-300">¿Qué porcentaje de las ventas te pagan? (opcional)
              <input inputMode="decimal" value={p.commissionPct ?? ''} onChange={e => set({ commissionPct: Number(e.target.value.replace(',', '.')) || undefined })} placeholder="Ej: 3" className="mt-1 w-full rounded-xl bg-white/[0.06] px-3 py-2.5" />
            </label>
          </>
        )}
      </>
    ) },
    { title: '¿Cuándo te pagan?', body: (
      <>
        <div className="flex gap-2"><Chip on={p.payFreq === 'mensual'} onClick={() => set({ payFreq: 'mensual' })}>Mensual</Chip><Chip on={p.payFreq === 'quincenal'} onClick={() => set({ payFreq: 'quincenal' })}>Quincenal</Chip></div>
        <p className="text-[13px] text-slate-300 mt-4 mb-2">{p.payFreq === 'quincenal' ? 'Día del segundo pago del mes' : 'Día de pago'}</p>
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: 31 }, (_, i) => i + 1).map(d => (
            <button key={d} type="button" onClick={() => set({ payDay: d })} aria-pressed={p.payDay === d}
              className={`h-10 rounded-full text-[13px] font-bold tabular-nums ${p.payDay === d ? 'text-[#FFFFFF] bg-[#111216]' : 'bg-surface text-white'}`}>{d}</button>
          ))}
        </div>
        {p.payFreq === 'quincenal' && <p className="text-[12px] text-slate-400 mt-3">Te mostraré el total del mes; cada quincena es más o menos la mitad.</p>}
      </>
    ) },
  ];
  const s = steps[step];
  return (
    <div className="px-4 pt-2">
      <p className="text-[11px] font-extrabold tracking-[.14em] uppercase" style={{ color: AC2 }}>Configura tu nómina · 1 minuto</p>
      <div className="flex gap-1.5 mt-3" aria-label={`Paso ${step + 1} de ${steps.length}`}>
        {steps.map((_, i) => <motion.span key={i} className="flex-1 h-1.5 rounded-full" animate={{ background: i <= step ? (i < step ? '#C6F432' : '#111216') : 'rgba(127,127,127,.18)' }} />)}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}>
          <h2 className="v3-head text-[24px] font-semibold leading-tight mt-5 mb-4">{s.title}</h2>
          {s.body}
        </motion.div>
      </AnimatePresence>
      <div className="flex gap-2 mt-6">
        {(step > 0 || onCancel) && <button type="button" onClick={() => (step > 0 ? setStep(step - 1) : onCancel?.())} className="h-14 px-5 rounded-full bg-surface font-semibold">{step > 0 ? 'Atrás' : 'Cancelar'}</button>}
        <motion.button type="button" whileTap={{ scale: 0.97 }} disabled={!canNext}
          onClick={() => (step < steps.length - 1 ? setStep(step + 1) : onDone({ ...p, salary: p.contract === 'aprendiz' ? Math.round(MIN * (p.apprenticeStage === 'lectiva' ? 0.75 : 1)) : p.salary }))}
          className="flex-1 h-14 rounded-full font-semibold text-[16px] text-[#FFFFFF] bg-[#111216] disabled:opacity-40 flex items-center justify-center gap-2">
          {step < steps.length - 1 ? 'Continuar' : 'Calcular mi nómina'} <ChevronRight size={18} />
        </motion.button>
      </div>
    </div>
  );
}

// ── Tablero ──────────────────────────────────────────────────────────
type Tab = 'proximo' | 'comisiones' | 'simular' | 'mes' | 'prestaciones';
function Dashboard({ profile: p }: { profile: PayrollProfile }) {
  const [tab, setTab] = useState<Tab>('proximo');
  const payDate = useMemo(() => nextPayDate(p), [p]);
  const ym = ymOf(payDate);
  const months = listMonths();
  const rec = getMonth(ym);
  const hasComm = p.commission !== 'no';
  const commHistory = months.filter(m => m.ym < ym).map(commissionOf);
  const proj = projectCommission(commHistory);
  const typed = rec.input.commission > 0;
  const commission = hasComm ? (typed ? rec.input.commission : proj.avg) : 0;
  const input: MonthInput = { ...rec.input, commission };
  const bd = computeMonth(p, input, payDate);
  const low = hasComm && !typed && proj.min < proj.max ? computeMonth(p, { ...input, commission: proj.min }, payDate).net : bd.net;
  const high = hasComm && !typed && proj.min < proj.max ? computeMonth(p, { ...input, commission: proj.max }, payDate).net : bd.net;

  // Promedios del año para prestaciones (meses guardados del año + el mes en curso)
  const yearRecs = months.filter(m => m.ym.startsWith(String(payDate.getFullYear())) && m.ym !== ym);
  const salarials = [...yearRecs.map(m => computeMonth(p, { ...m.input, commission: hasComm ? commissionOf(m) : 0 }, dateOfYm(m.ym, p.payDay)).salarial), bd.salarial];
  const comms = [...yearRecs.map(m => (p.commission === 'prestacional' ? commissionOf(m) : 0)), p.commission === 'prestacional' ? commission : 0];
  const avgSal = Math.round(salarials.reduce((a, v) => a + v, 0) / salarials.length);
  const avgComm = Math.round(comms.reduce((a, v) => a + v, 0) / comms.length);
  const ben = computeBenefits(p, avgSal, avgComm, payDate);

  const tabs: { id: Tab; label: string; sub: string; Icon: typeof Wallet; col: string; fg: string }[] = [
    { id: 'proximo', label: 'Mi pago', sub: (() => { const d = Math.max(0, Math.ceil((payDate.getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000)); return d === 0 ? 'llega hoy' : `en ${d} ${d === 1 ? 'día' : 'días'}`; })(), Icon: Wallet, col: LI, fg: '#111216' },
    ...(hasComm ? [{ id: 'comisiones' as Tab, label: 'Comisiones', sub: proj.avg ? `prom. ${shortCOP(proj.avg)}` : 'anótalas', Icon: TrendingUp, col: '#F472B6', fg: '#111216' }] : []),
    ...(p.contract !== 'servicios' ? [{ id: 'simular' as Tab, label: 'Simular', sub: 'extras', Icon: Sparkles, col: AC, fg: '#FFFFFF' }] : []),
    { id: 'mes', label: 'Mes a mes', sub: `${Math.min(6, months.filter(m => m.ym < ym).length + 1)} ${months.filter(m => m.ym < ym).length ? 'meses' : 'mes'}`, Icon: BarChart3, col: AC2, fg: '#FFFFFF' },
    { id: 'prestaciones', label: p.contract === 'servicios' ? 'Aportes' : 'Derechos', sub: ben.applies ? `prima ${ben.primaDue.replace(' de ', ' ').replace('diciembre', 'dic').replace('junio', 'jun')}` : 'salud y pensión', Icon: Scale, col: WA, fg: '#111216' },
  ];
  const tiles = (
    <div role="tablist" aria-label="Partes de Mi nómina" className="pr-tiles flex gap-2 mt-3">
      {tabs.map(({ id, label, sub, Icon, col, fg }) => {
        const on = tab === id;
        return (
          <motion.button key={id} role="tab" aria-selected={on} whileTap={{ scale: 0.95 }} onClick={() => { haptic('light'); setTab(id); }}
            className="flex-1 min-w-0 h-[86px] rounded-[20px] p-2.5 flex flex-col justify-between text-left transition-colors"
            style={on ? { background: col, color: fg, boxShadow: `0 10px 22px ${col}40` } : undefined}>
            <span className="w-8 h-8 rounded-full flex items-center justify-center" style={on ? { background: fg === '#111216' ? 'rgba(17,18,22,0.12)' : 'rgba(255,255,255,0.2)', color: fg } : { background: `${col}26`, color: col === LI ? LT : col }}><Icon size={16} strokeWidth={2.3} /></span>
            <span className="min-w-0 w-full">
              <span className={`block text-[12px] font-bold leading-[15px] truncate ${on ? '' : 'text-white'}`}>{label}</span>
              <span className={`block text-[10px] truncate ${on ? 'opacity-80' : 'text-slate-400'}`}>{sub}</span>
            </span>
          </motion.button>
        );
      })}
      <style>{`.pr-tiles > button[aria-selected="false"]{background:rgb(var(--c-surface));box-shadow:0 4px 14px rgba(16,24,40,0.06)}`}</style>
    </div>
  );
  const lastRec = months.find(m => m.ym === prevYm(ym));
  return (
    <div className="px-4">
      {paramsInfo(payDate).pending && (
        <div className="mb-3"><Note tone="warn">
          Todavía no salen los valores oficiales de {payDate.getFullYear()} (salario mínimo, auxilio de transporte y UVT). Mientras tanto calculo con los de {paramsInfo(payDate).usingYear}, así que tu pago real puede cambiar un poco. Apenas salgan, la app se actualiza.
        </Note></div>
      )}
      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}>
          {tab === 'proximo' && <NextPay tiles={tiles} onSimulate={p.contract !== 'servicios' ? () => setTab('simular') : undefined} proj={hasComm && !typed ? proj : null} p={p} bd={bd} low={low} high={high} payDate={payDate} rec={rec} input={input} projected={hasComm && !typed} lastNet={lastRec?.real?.net ?? lastRec?.estimatedNet} lastYm={prevYm(ym)} />}
          {tab === 'comisiones' && <>{tiles}<Commissions p={p} ym={ym} months={months} proj={proj} ben={ben} /></>}
          {tab === 'simular' && <Simulate tiles={tiles} p={p} input={input} rec={rec} payDate={payDate} base={bd} />}
          {tab === 'mes' && <MonthByMonth tiles={tiles} p={p} ym={ym} months={months} current={bd} payDate={payDate} />}
          {tab === 'prestaciones' && <Benefits tiles={tiles} p={p} ben={ben} bd={bd} payDate={payDate} avgSal={avgSal} avgComm={avgComm} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ── Pestaña: Próximo pago ────────────────────────────────────────────
function NextPay({ tiles, onSimulate, proj, p, bd: bdBase, low, high, payDate, rec, input, projected, lastNet, lastYm }: { tiles: ReactNode; onSimulate?: () => void; proj: { avg: number; min: number; max: number } | null; p: PayrollProfile; bd: Breakdown; low: number; high: number; payDate: Date; rec: MonthRecord; input: MonthInput; projected: boolean; lastNet?: number; lastYm: string }) {
  const [adjust, setAdjust] = useState(false);
  // V3 ronda 2: "¿Cuánto vendes este mes?" — 5 puntos de comisión que cambian el pago al instante (no se guarda).
  const stops = proj && proj.max > proj.min ? [proj.min, Math.round((proj.min + proj.avg) / 2), proj.avg, Math.round((proj.avg + proj.max) / 2), proj.max] : null;
  const [stop, setStop] = useState(2);
  const bd = stops && stop !== 2 ? computeMonth(p, { ...input, commission: stops[stop] }, payDate) : bdBase;
  const days = Math.max(0, Math.ceil((payDate.getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000));
  const cycleDays = p.payFreq === 'quincenal' ? 15 : 30;
  const devs = bd.lines.filter(l => l.kind === 'dev');
  const dedsRaw = bd.lines.filter(l => l.kind === 'ded');
  // Salud y pensión van juntas en una sola línea (Fase 4)
  const sal = dedsRaw.find(l => l.key === 'salud'), pen = dedsRaw.find(l => l.key === 'pension');
  const deds = sal && pen ? [{ ...sal, key: 'salud_pension', label: 'Salud y pensión', rule: 'Lo que va a tu EPS y a tu fondo de pensión', value: sal.value + pen.value }, ...dedsRaw.filter(l => l !== sal && l !== pen)] : dedsRaw;
  const earned = devs.reduce((a, l) => a + Math.abs(l.value), 0);
  const taken = dedsRaw.reduce((a, l) => a + Math.abs(l.value), 0);
  const span = Math.max(1, high - low);
  const pos = high > low ? ((bd.net - low) / span) * 100 : 50;
  const delta = lastNet != null && lastNet > 0 ? bd.net - lastNet : null;
  useEffect(() => { if (rec.estimatedNet !== bdBase.net && !rec.real) saveMonth({ ...rec, estimatedNet: bdBase.net }); }, [bdBase.net]); // guarda lo estimado del mes
  return (
    <div className="space-y-3">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="theme-dark rounded-[28px] bg-[#111216] text-[#FFFFFF] px-[18px] py-4 flex items-center gap-3.5">
        <div className="flex-1 min-w-0">
          <p className="text-[12.5px] text-[#A1A6B4]">{days === 0 ? 'Te llega hoy' : `Te llega el ${payDate.getDate()} de ${MONTHS_L[payDate.getMonth()]}`}</p>
          <Money value={bd.net} className="v3-head block text-[32px] font-semibold tracking-tight leading-tight" />
          {delta != null && Math.abs(delta) >= 1 && (
            <span className={`inline-flex items-center gap-1 h-[26px] px-2.5 mt-1.5 rounded-full text-[11.5px] font-bold ${delta >= 0 ? 'bg-[#C6F432]/20 text-[#C6F432]' : 'bg-[#FF5A5F]/20 text-[#FF8A8D]'}`}>
              {delta >= 0 ? <ArrowUp size={12} strokeWidth={2.8} /> : <ArrowDown size={12} strokeWidth={2.8} />} {formatCOP(Math.abs(delta))} {delta >= 0 ? 'más' : 'menos'} que {MONTHS_L[Number(lastYm.slice(5)) - 1]}
            </span>
          )}
          <p className="text-[11px] text-[#A1A6B4] mt-1.5">Neto {projected ? 'estimado' : 'calculado'}{bd.hourValue > 0 ? ` · tu hora vale ${formatCOP(bd.hourValue)}` : ` · ${p.role}`}</p>
        </div>
        <div className="relative w-[82px] h-[82px] shrink-0" aria-label={`Faltan ${days} días`}>
          <svg viewBox="0 0 82 82" className="absolute inset-0 -rotate-90" aria-hidden="true"><circle cx="41" cy="41" r="35" fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="8" />
            <motion.circle cx="41" cy="41" r="35" fill="none" stroke="#C6F432" strokeWidth="8" strokeLinecap="round" strokeDasharray={220} initial={{ strokeDashoffset: 220 }} animate={{ strokeDashoffset: 220 * Math.min(1, days / cycleDays) }} transition={{ duration: 1 }} /></svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="v3-head text-[22px] font-semibold leading-6">{days}</span><span className="text-[10.5px] text-[#A1A6B4]">{days === 1 ? 'día' : 'días'}</span></div>
        </div>
      </motion.div>
      {tiles}

      {stops && (
        <Card className="p-4" delay={0.05}>
          <div className="flex items-center justify-between"><p className="text-[14px] font-bold text-white">¿Cuánto vendes este mes?</p><span className="text-[13px] font-bold" style={{ color: LT }}>Comisión {formatCOP(stops[stop])}</span></div>
          <p className="text-[11.5px] text-slate-400 mt-0.5">Toca un punto: tu pago cambia al instante (no se guarda)</p>
          <div className="relative mt-4 h-[34px]">
            <div className="absolute left-[14px] right-[14px] top-[15px] h-1 rounded-full bg-black/[0.07] [html:not(.light)_&]:bg-white/10" />
            <motion.div className="absolute left-[14px] top-[15px] h-1 rounded-full bg-[#2F6BFF]" animate={{ width: `calc((100% - 28px) * ${stop / 4})` }} />
            <div className="absolute inset-0 flex justify-between items-center">
              {stops.map((v, k) => (
                <button key={k} type="button" onClick={() => { setStop(k); haptic('light'); }} aria-label={`Comisión de ${formatCOP(v)}`} aria-pressed={k === stop}
                  className={`rounded-full transition-all ${k === stop ? 'w-[34px] h-[34px] bg-[#2F6BFF] border-4 border-surface shadow-[0_0_0_2px_#2F6BFF]' : `w-7 h-7 ${k < stop ? 'bg-[#2F6BFF]' : 'bg-black/[0.12] [html:not(.light)_&]:bg-white/20'}`}`} />
              ))}
            </div>
          </div>
          <div className="flex justify-between text-[11px] text-slate-400 mt-1"><span>Mes flojo</span><span>Tu promedio</span><span>Mes top</span></div>
        </Card>
      )}

      {!stops && high > low && (
        <Card className="p-4" delay={0.05}>
          <div className="flex justify-between text-[11.5px] text-slate-400"><span>Rango posible</span><span>según tus últimas 3 comisiones</span></div>
          <div className="relative h-8 mt-2">
            <div className="absolute inset-x-0 top-3.5 h-1 rounded-full bg-white/[0.07]" />
            <motion.div className="absolute top-3 h-2 rounded-full" style={{ left: '4%', right: '4%', background: `linear-gradient(90deg, ${AC}66, ${LI}88)` }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.2, duration: 0.7 }} />
            <motion.div className="absolute top-1 w-6 h-6 -ml-3 rounded-full border-4 border-[#FFFFFF]" style={{ background: LI, boxShadow: `0 0 0 2px ${LI}` }}
              initial={{ left: '4%' }} animate={{ left: `${4 + pos * 0.92}%` }} transition={{ delay: 0.35, duration: 1.1, ease: [0.2, 0.8, 0.2, 1] }} />
          </div>
          <div className="flex justify-between text-[12.5px] font-bold tabular-nums"><span className="text-slate-400">{formatCOP(low)}</span><span style={{ color: LT }}>{formatCOP(bd.net)}</span><span className="text-slate-400">{formatCOP(high)}</span></div>
        </Card>
      )}

      <Card className="p-4" delay={0.1}>
        <div className="flex items-center justify-between"><p className="text-[14px] font-bold text-white">De dónde sale</p>
          <button onClick={() => setAdjust(true)} className="text-[12.5px] font-bold flex items-center gap-1" style={{ color: LT }}><Pencil size={13} /> Ajustar mes</button></div>
        <div className="flex h-3.5 rounded-full overflow-hidden gap-0.5 mt-3" aria-hidden="true">
          {devs.map((l, i) => <motion.span key={l.key} style={{ flex: Math.abs(l.value), background: LINE_COLOR[l.key] ?? AC, transformOrigin: 'left' }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.2 + i * 0.08, duration: 0.6 }} />)}
          {taken > 0 && <motion.span style={{ flex: taken, background: BAD, transformOrigin: 'left' }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.5, duration: 0.6 }} />}
        </div>
        <div className="flex justify-between text-[11px] text-slate-400 mt-1"><span>Te ganas {formatCOP(earned)}</span>{taken > 0 && <span>Te descuentan {formatCOP(taken)}</span>}</div>
        <ul className="mt-1">
          {[...devs, ...deds].map((l, i) => (
            <motion.li key={l.key} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 + i * 0.05 }} className="flex items-center gap-2.5 py-2.5 border-b border-black/[0.05] [html:not(.light)_&]:border-white/[0.05] last:border-0">
              <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ background: l.kind === 'ded' ? BAD : LINE_COLOR[l.key] ?? AC }} />
              <span className="flex-1 min-w-0"><span className="block text-[13.5px] font-semibold text-white">{l.label}{l.key === 'comision' && projected ? ' (proyectada)' : ''}</span><span className="block text-[11px] text-slate-400 truncate">{l.rule}</span></span>
              <span className="tabular-nums font-bold text-[14px]" style={l.kind === 'ded' ? { color: BAD } : undefined}>{l.kind === 'ded' ? '−' : '+'}{formatCOP(Math.abs(l.value))}</span>
            </motion.li>
          ))}
        </ul>
        <div className="flex justify-between items-center pt-3 mt-1 border-t border-black/[0.06] [html:not(.light)_&]:border-white/10"><span className="font-bold text-white">Te llega</span><Money value={bd.net} className="font-bold text-[17px] text-white" /></div>
      </Card>

      {p.contract !== 'servicios' && bd.employer > 0 && (
        <Card className="p-4 flex items-center gap-3" delay={0.15}>
          <span className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: `${AC2}22`, color: AC2 }}><Briefcase size={18} /></span>
          <span className="flex-1"><span className="block text-[13.5px] font-bold text-white">Tu empresa además paga</span><span className="block text-[11.5px] text-slate-400">Pensión 12 %, ARL y caja (aprox.)</span></span>
          <span className="tabular-nums font-bold text-white">{formatCOP(bd.employer)}</span>
        </Card>
      )}
      {projected && <Note>La comisión es el promedio de tus últimos 3 meses. Cuando te paguen, regístralo en <b>Mes a mes</b> y la proyección mejora sola.</Note>}
      <Card className="px-3.5 py-3 flex items-center gap-3" delay={0.2}>
        <Kai mood={delta != null && delta < 0 ? 'pensando' : 'feliz'} size={40} still />
        <p className="flex-1 text-[12.5px] leading-[17px] text-white">
          {delta != null && delta < -1000 ? <>Este mes te llega {formatCOP(-delta)} menos que en {MONTHS_L[Number(lastYm.slice(5)) - 1]}.{onSimulate ? <> ¿Trabajas un domingo o haces horas extra? Pruébalo en <button onClick={onSimulate} className="font-bold" style={{ color: LT }}>Simular</button>.</> : ''}</>
            : delta != null && delta > 1000 ? <>¡Este mes te llega {formatCOP(delta)} más que en {MONTHS_L[Number(lastYm.slice(5)) - 1]}! Piensa a qué meta le abonas la diferencia.</>
            : <>Te faltan {days} {days === 1 ? 'día' : 'días'} para tu pago.{onSimulate ? <> Mira cuánto sumaría un domingo en <button onClick={onSimulate} className="font-bold" style={{ color: LT }}>Simular</button>.</> : ''}</>}
        </p>
      </Card>

      <AdjustSheet open={adjust} onClose={() => setAdjust(false)} p={p} rec={rec} input={input} />
    </div>
  );
}

function AdjustSheet({ open, onClose, p, rec, input }: { open: boolean; onClose: () => void; p: PayrollProfile; rec: MonthRecord; input: MonthInput }) {
  const [m, setM] = useState<MonthInput>(input);
  useEffect(() => { if (open) setM(input); }, [open]);
  const set = (x: Partial<MonthInput>) => setM(o => ({ ...o, ...x }));
  const laboral = p.contract !== 'servicios' && p.contract !== 'aprendiz';
  return (
    <BottomSheet open={open} onClose={onClose} title={`Novedades de ${ymLabel(rec.ym, true)}`} subtitle="Lo que cambia este mes" icon={<Pencil size={20} />} labelId="pr-adjust">
      {p.commission !== 'no' && (<><p className="text-[13px] text-slate-300 mb-1.5">Comisión del mes</p><MoneyInput value={m.commission} onChange={v => set({ commission: v })} prefix ariaLabel="Comisión del mes" className="w-full h-14 px-4 rounded-2xl bg-surface border border-black/[0.06] [html:not(.light)_&]:border-white/10 text-white text-xl font-bold outline-none focus:border-[#7C7CFF]" /><p className="text-[11.5px] text-slate-500 mt-1 mb-3">Déjala en 0 para usar el promedio de tus últimos 3 meses.</p></>)}
      {laboral && (
        <div className="rounded-2xl bg-white/[0.04] px-3 py-1 mb-3">
          <Hours label="Horas en domingo o festivo" value={m.sundayHours} onChange={v => set({ sundayHours: v })} />
          <Hours label="Horas nocturnas (7 p. m.–6 a. m.)" value={m.nightHours} onChange={v => set({ nightHours: v })} />
          <Hours label="Horas extra de día" value={m.extraDayHours} onChange={v => set({ extraDayHours: v })} />
          <Hours label="Horas extra de noche" value={m.extraNightHours} onChange={v => set({ extraNightHours: v })} />
        </div>
      )}
      {laboral && (m.extraDayHours + m.extraNightHours) > 48 && <div className="mb-3"><Note tone="warn">La ley permite máximo 2 horas extra al día y 12 a la semana (Ley 2466).</Note></div>}
      {laboral && (<><p className="text-[13px] text-slate-300 mb-1.5">Bonos no salariales (pactados por escrito)</p><MoneyInput value={m.bonusNoSalarial} onChange={v => set({ bonusNoSalarial: v })} prefix ariaLabel="Bonos no salariales" className="w-full h-14 px-4 rounded-2xl bg-surface border border-black/[0.06] [html:not(.light)_&]:border-white/10 text-white text-xl font-bold outline-none focus:border-[#7C7CFF]" /></>)}
      <p className="text-[13px] text-slate-300 mb-1.5 mt-3">Otros descuentos (libranzas, cooperativa…)</p>
      <MoneyInput value={m.otherDeductions} onChange={v => set({ otherDeductions: v })} prefix ariaLabel="Otros descuentos" className="w-full h-14 px-4 rounded-2xl bg-surface border border-black/[0.06] [html:not(.light)_&]:border-white/10 text-white text-xl font-bold outline-none focus:border-[#7C7CFF]" />
      <button onClick={() => { saveMonth({ ...rec, input: m }); haptic('success'); onClose(); }} className="mt-5 w-full h-14 rounded-2xl font-extrabold text-white" style={{ background: `linear-gradient(90deg, ${AC}, ${AC2})` }}>Guardar y recalcular</button>
    </BottomSheet>
  );
}

// ── Pestaña: Comisiones ──────────────────────────────────────────────
function Commissions({ p, ym, months, proj, ben }: { p: PayrollProfile; ym: string; months: MonthRecord[]; proj: { avg: number; min: number; max: number }; ben: ReturnType<typeof computeBenefits> }) {
  const [sel, setSel] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [sales, setSales] = useState(0);
  const pct = p.commissionPct ?? 0;
  const series = Array.from({ length: 6 }, (_, i) => prevYm(ym, 6 - i)).map(k => ({ ym: k, v: (() => { const r = months.find(m => m.ym === k); return r ? commissionOf(r) : 0; })() }));
  const cur = months.find(m => m.ym === ym);
  const all = [...series, { ym, v: cur?.input.commission || proj.avg, projected: !cur?.input.commission }];
  const max = Math.max(1, ...all.map(x => x.v));
  const first = series.find(x => x.v > 0)?.v ?? 0;
  const growth = first ? Math.round(((all[all.length - 1].v - first) / first) * 100) : 0;
  const shown = sel ? all.find(x => x.ym === sel) : all[all.length - 1];
  return (
    <div className="space-y-3 mt-4">
      <div className="flex items-end justify-between px-1">
        <div><p className="text-[13px] text-slate-400">{shown?.ym === ym ? `Comisión proyectada de ${ymLabel(ym, true)}` : `Comisión de ${ymLabel(shown!.ym, true)}`}</p>
          <Money value={shown?.v ?? 0} className="block text-[34px] font-extrabold" /></div>
        {growth !== 0 && <span className="text-[12px] font-bold px-2.5 py-1 rounded-full mb-2" style={{ color: growth > 0 ? OK : WA, background: `${growth > 0 ? OK : WA}1f` }}>{growth > 0 ? '↑' : '↓'} {Math.abs(growth)} % en 6 meses</span>}
      </div>
      <Card className="p-4 pt-5">
        {proj.avg > 0 || series.some(x => x.v) ? (
          <div className="relative flex items-end gap-2 h-44" role="img" aria-label={`Comisiones: ${all.map(x => `${ymLabel(x.ym)} ${formatCOP(x.v)}`).join(', ')}`}>
            {proj.avg > 0 && <div className="absolute inset-x-0 border-t border-dashed" style={{ bottom: `${(proj.avg / max) * 140 + 22}px`, borderColor: `${LI}88` }} />}
            {all.map((x, i) => {
              const last = i === all.length - 1;
              return (
                <button key={x.ym} type="button" onClick={() => setSel(x.ym === sel ? null : x.ym)} className="flex-1 min-w-0 flex flex-col items-center justify-end gap-1.5 h-full">
                  <span className="text-[9.5px] font-bold tabular-nums" style={{ color: last ? LI : '#6B7280' }}>{x.v ? `${(x.v / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 2 })}M` : '—'}</span>
                  <motion.span className="w-full rounded-t-[9px] rounded-b-[4px]" style={{ height: Math.max(4, (x.v / max) * 140), transformOrigin: 'bottom', ...(last ? { border: `2px dashed ${LI}`, background: `${LI}1a` } : { background: `linear-gradient(180deg, ${sel === x.ym ? LI : AC}, #3B3B9E)` }) }}
                    initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ type: 'spring', damping: 14, stiffness: 140, delay: 0.1 + i * 0.07 }} />
                  <span className={`text-[11.5px] ${last ? 'font-extrabold text-white' : 'text-slate-400'}`}>{ymLabel(x.ym)}</span>
                </button>
              );
            })}
          </div>
        ) : <p className="text-[13.5px] text-slate-300 py-6 text-center">Aún no hay comisiones guardadas.<br />Anota las de los meses pasados para proyectar.</p>}
        <p className="text-[11.5px] text-slate-400 mt-3 flex items-center gap-2"><span className="w-4 border-t border-dashed" style={{ borderColor: LI }} />Promedio de 3 meses · base de la proyección</p>
      </Card>
      <button onClick={() => setSheet(true)} className="w-full h-12 rounded-2xl bg-white/[0.06] ring-1 ring-white/10 font-bold flex items-center justify-center gap-2"><PlusCircle size={17} /> Anotar comisión de un mes</button>

      <Card className="p-4">
        <p className="text-[11px] font-extrabold tracking-[.12em] text-slate-400 uppercase flex items-center gap-1.5"><Calculator size={13} /> Calcula con tus ventas</p>
        <p className="text-[12.5px] text-slate-400 mt-3 mb-1.5">Ventas del mes{pct ? ` × ${pct.toLocaleString('es-CO')} %` : ''}</p>
        <MoneyInput value={sales} onChange={setSales} prefix ariaLabel="Ventas del mes" className="w-full h-14 px-4 rounded-2xl bg-surface border border-black/[0.06] [html:not(.light)_&]:border-white/10 text-white text-xl font-bold outline-none focus:border-[#7C7CFF]" />
        {pct > 0 && sales > 0 && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-3 flex items-center justify-between rounded-2xl px-3.5 py-3" style={{ background: `${LI}1a` }}>
            <span className="text-[13px]" style={{ color: LT }}>Comisión</span><Money value={Math.round((sales * pct) / 100)} className="font-extrabold text-[18px]" />
            <button onClick={() => { const r = getMonth(ym); saveMonth({ ...r, input: { ...r.input, commission: Math.round((sales * pct) / 100) } }); haptic('success'); notify({ title: 'Comisión guardada', message: `Para ${ymLabel(ym, true)}.`, type: 'success' }); }} className="text-[12.5px] font-extrabold px-3 py-2 rounded-xl text-[#0A0E1F]" style={{ background: LI }}>Usar</button>
          </motion.div>
        )}
        {!pct && <p className="text-[12px] text-slate-400 mt-2">Pon tu porcentaje de comisión en ✏️ (arriba) para usar la calculadora.</p>}
      </Card>
      {p.commission === 'prestacional' && ben.applies && ben.prima > ben.primaNoCommission && (
        <Note tone="ok"><b>Prestacional:</b> tus comisiones suben tu prima de {ben.primaDue} en <b>{formatCOP(ben.prima - ben.primaNoCommission)}</b>.</Note>
      )}
      {p.commission === 'no_prestacional' && <Note tone="warn">Marcaste tus comisiones como no prestacionales. Si son por tus ventas, la ley dice que son salario (art. 127 CST): pregúntale a tu empresa.</Note>}
      <CommissionSheet open={sheet} onClose={() => setSheet(false)} ym={ym} />
    </div>
  );
}

function CommissionSheet({ open, onClose, ym }: { open: boolean; onClose: () => void; ym: string }) {
  const opts = Array.from({ length: 6 }, (_, i) => prevYm(ym, 6 - i));
  const [k, setK] = useState(opts[opts.length - 1]);
  const [v, setV] = useState(0);
  useEffect(() => { if (open) setV(getMonth(k).input.commission); }, [open, k]);
  return (
    <BottomSheet open={open} onClose={onClose} title="Comisión de un mes" subtitle="Para proyectar mejor" icon={<TrendingUp size={20} />} labelId="pr-comm">
      <div className="flex flex-wrap gap-2 mb-4">{opts.map(o => <Chip key={o} on={k === o} onClick={() => setK(o)}>{ymLabel(o, true)}</Chip>)}</div>
      <MoneyInput value={v} onChange={setV} prefix ariaLabel="Comisión del mes" className="w-full h-14 px-4 rounded-2xl bg-surface border border-black/[0.06] [html:not(.light)_&]:border-white/10 text-white text-xl font-bold outline-none focus:border-[#7C7CFF]" />
      <button onClick={() => { const r = getMonth(k); saveMonth({ ...r, input: { ...r.input, commission: v } }); haptic('success'); onClose(); }} className="mt-5 w-full h-14 rounded-2xl font-extrabold text-white" style={{ background: `linear-gradient(90deg, ${AC}, ${AC2})` }}>Guardar</button>
    </BottomSheet>
  );
}

// ── Pestaña: Mes a mes ───────────────────────────────────────────────
function MonthByMonth({ tiles, p, ym, months, current, payDate }: { tiles: ReactNode; p: PayrollProfile; ym: string; months: MonthRecord[]; current: Breakdown; payDate: Date }) {
  const [reg, setReg] = useState<string | null>(null);
  const rows = [...months.filter(m => m.ym < ym), { ...getMonth(ym), estimatedNet: current.net }].slice(-6).reverse();
  const estOf = (r: MonthRecord) => r.estimatedNet ?? computeMonth(p, { ...r.input, commission: p.commission === 'no' ? 0 : r.input.commission }, dateOfYm(r.ym, p.payDay)).net;
  const pts = [...rows].reverse().map(r => ({ ym: r.ym, v: r.real?.net ?? estOf(r), real: !!r.real, cur: r.ym === ym }));
  const avg = Math.round(pts.reduce((a, x) => a + x.v, 0) / Math.max(1, pts.length));
  const past = pts.filter(x => !x.cur);
  const best = past.length ? past.reduce((a, x) => (x.v > a.v ? x : a)) : null;
  const lo = Math.min(...pts.map(x => x.v)) * 0.85, hi = Math.max(...pts.map(x => x.v));
  const hOf = (v: number) => 18 + ((v - lo) / Math.max(1, hi - lo)) * 66;
  const off = rows.find(r => r.real && Math.abs(r.real.net - estOf(r)) > 1000 && r.real.net < estOf(r));
  const toRegister = rows.find(r => r.ym < ym && !r.real)?.ym ?? ym;
  return (
    <div className="space-y-3 pb-20">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="theme-dark rounded-[28px] bg-[#111216] text-[#FFFFFF] px-[18px] py-4">
        <div className="flex justify-between gap-3">
          <div><p className="text-[12.5px] text-[#A1A6B4]">Promedio de tu pago</p><Money value={avg} className="v3-head block text-[26px] font-semibold leading-tight" /></div>
          {best && <div className="text-right"><p className="text-[11px] text-[#A1A6B4]">Mejor mes</p><p className="text-[13px] font-bold text-[#C6F432] capitalize">{ymLabel(best.ym, true).split(' ')[0]}</p></div>}
        </div>
        <div className="mt-3 h-[104px] flex items-end gap-2.5" role="img" aria-label={`Tu pago mes a mes: ${pts.map(x => `${ymLabel(x.ym)} ${formatCOP(x.v)}`).join(', ')}`}>
          {pts.map((x, i) => (
            <div key={x.ym} className="flex-1 flex flex-col items-center gap-1">
              <motion.span className="w-full rounded-[8px]" style={{ height: hOf(x.v), transformOrigin: 'bottom', background: x.cur ? `repeating-linear-gradient(45deg, ${AC2}, ${AC2} 4px, ${AC2}99 4px, ${AC2}99 8px)` : best && x.ym === best.ym ? LI : AC2 }}
                initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ type: 'spring', damping: 16, stiffness: 150, delay: 0.1 + i * 0.06 }} />
              <span className={`text-[10px] ${x.cur ? 'text-[#C6F432] font-bold' : 'text-[#A1A6B4]'}`}>{ymLabel(x.ym)}</span>
            </div>
          ))}
        </div>
        <div className="flex gap-3 mt-2 text-[10.5px] text-[#A1A6B4]">
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-[2px]" style={{ background: AC2 }} /> Te llegó o calculado</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-[2px]" style={{ background: `${AC2}99` }} /> Lo que viene</span>
        </div>
      </motion.div>
      {tiles}

      <Card className="px-4 py-1">
        {rows.map((r, i) => {
          const est = estOf(r);
          const d = r.real ? r.real.net - est : 0;
          const cur = r.ym === ym;
          const [chip, col] = cur ? ['Por llegar', AC2] : !r.real ? ['¿Cuánto llegó?', WA] : Math.abs(d) <= 1000 ? ['Igual ✓', LT] : d > 0 ? [`+${formatCOP(d)}`, LT] : [`−${formatCOP(-d)}`, WA];
          return (
            <motion.div key={r.ym} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.06 }} className="flex items-center gap-3 py-3 border-b border-black/[0.05] [html:not(.light)_&]:border-white/[0.06] last:border-0">
              <span className="w-10 h-10 rounded-[12px] bg-black/[0.04] [html:not(.light)_&]:bg-white/[0.06] flex flex-col items-center justify-center shrink-0"><b className="text-[12px] text-white leading-none">{ymLabel(r.ym)}</b><span className="text-[9px] text-slate-400">{r.ym.slice(0, 4)}</span></span>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-semibold text-white capitalize">{ymLabel(r.ym, true).split(' ')[0]}</p>
                <p className="text-[11.5px] text-slate-400 truncate">
                  {cur ? `Llega el ${payDate.getDate()} · lo comparo cuando llegue` : r.real ? (Math.abs(d) <= 1000 ? `Llegó igual a lo calculado${r.real.source === 'foto' ? ' · leído con foto' : ''}` : `Calculé ${formatCOP(est)}${r.real.source === 'foto' ? ' · leído con foto' : ''}`) : 'Calculado · aún sin registrar'}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="tabular-nums font-bold text-[14px] text-white">{formatCOP(r.real?.net ?? est)}</p>
                {!cur && !r.real
                  ? <button onClick={() => setReg(r.ym)} className="mt-1 text-[10.5px] font-bold px-2 py-0.5 rounded-full" style={{ color: col, background: `${col}22` }}>{chip}</button>
                  : <span className="inline-block mt-1 text-[10.5px] font-bold px-2 py-0.5 rounded-full" style={{ color: col, background: `${col}22` }}>{chip}</span>}
              </div>
            </motion.div>
          );
        })}
      </Card>
      {off && off.real && <Note tone="warn">En {ymLabel(off.ym, true)} te pagaron <b>{formatCOP(estOf(off) - off.real.net)} menos</b> de lo calculado. Revisa tu desprendible o pregúntale a tu empresa.</Note>}
      <div className="fixed left-4 right-4 bottom-[calc(env(safe-area-inset-bottom,0px)_+_18px)] max-w-md mx-auto z-30">
        <motion.button whileTap={{ scale: 0.97 }} onClick={() => setReg(toRegister)}
          className="w-full h-14 rounded-full bg-[#C6F432] text-[#111216] text-[15px] font-bold flex items-center justify-center gap-2 shadow-[0_12px_26px_rgba(198,244,50,0.3)]">
          <Receipt size={18} /> Registrar lo que me pagaron
        </motion.button>
      </div>
      <RegisterSheet open={!!reg} ym={reg ?? ym} onClose={() => setReg(null)} p={p} payDate={payDate} />
    </div>
  );
}

/** Registrar el pago real: con foto del desprendible (lectura en el celular) o a mano. */
function RegisterSheet({ open, ym: ymProp, onClose, p, payDate }: { open: boolean; ym: string; onClose: () => void; p: PayrollProfile; payDate: Date }) {
  const [mode, setMode] = useState<'elige' | 'leyendo' | 'revisa'>('elige');
  const [progress, setProgress] = useState({ pct: 0, stage: '' });
  const [vals, setVals] = useState<Partial<Record<SlipKey, number>>>({});
  const [net, setNet] = useState(0);
  const [source, setSource] = useState<'manual' | 'foto'>('manual');
  const [ym, setYm] = useState(ymProp);
  const [wasComm, setWasComm] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const curYm = ymOf(payDate);
  const monthOpts = [prevYm(curYm, 2), prevYm(curYm, 1), curYm];
  const rec = getMonth(ym);
  const est = computeMonth(p, { ...rec.input, commission: p.commission === 'no' ? 0 : rec.input.commission }, ym === curYm ? payDate : dateOfYm(ym, p.payDay));
  useEffect(() => { if (open) { setMode('elige'); setVals({}); setNet(0); setSource('manual'); setYm(ymProp); setWasComm(false); } }, [open, ymProp]);
  const key = (k: string) => { haptic('light'); setNet(a => pressKey(a, k)); };

  const read = async (f?: File) => {
    if (!f) return;
    setMode('leyendo'); setSource('foto');
    try {
      const { readText } = await import('../services/ocrService');
      const text = await readText(f, (pct, stage) => setProgress({ pct, stage }), 'Leyendo tu desprendible');
      const r = parsePayslip(text);
      setVals(r.values); setNet(r.values.neto ?? 0); setMode('revisa'); haptic(r.found ? 'success' : 'warn');
      if (!r.found) notify({ title: 'No pude leer los valores', message: 'Escríbelos a mano o intenta con otra foto más nítida.', type: 'warning' });
    } catch { setMode('revisa'); notify({ title: 'No se pudo leer la foto', message: 'Escribe el neto a mano.', type: 'error' }); }
  };
  const estOf: Partial<Record<SlipKey, number>> = { basico: est.lines.find(l => l.key === 'basico' || l.key === 'apoyo' || l.key === 'honorarios')?.value, comision: est.lines.find(l => l.key === 'comision')?.value, dominical: est.lines.find(l => l.key === 'dominical')?.value, auxilio: est.transport || undefined, salud: est.lines.find(l => l.key === 'salud')?.value, pension: est.lines.find(l => l.key === 'pension')?.value, neto: est.net };
  const keys = (Object.keys(SLIP_LABEL) as SlipKey[]).filter(k => vals[k] != null || (estOf[k] != null && k !== 'neto'));
  const diff = net - est.net;
  const commDiff = vals.comision != null && estOf.comision != null ? vals.comision - (estOf.comision ?? 0) : 0;
  const save = () => {
    // "Fue comisión": la diferencia se suma a la comisión calculada del mes
    const comm = vals.comision ?? (wasComm && diff > 0 ? (estOf.comision ?? 0) + diff : undefined);
    saveMonth({ ...rec, estimatedNet: rec.estimatedNet ?? est.net, input: { ...rec.input, commission: comm ?? rec.input.commission }, real: { net, concepts: { ...(comm != null ? { comision: comm } : {}) }, source, at: new Date().toISOString() } });
    haptic('success'); notify({ title: 'Guardado en tu historial', message: Math.abs(diff) <= 1000 ? '¡Cuadra con lo calculado!' : 'Marqué la diferencia para que la revises.', type: Math.abs(diff) <= 1000 ? 'success' : 'warning' });
    onClose();
  };
  return (
    <BottomSheet open={open} onClose={onClose} title="¿Cuánto te llegó?" subtitle={`Pago de ${ymLabel(ym, true)} · lo comparo con lo calculado`} icon={<Receipt size={20} />} labelId="pr-reg">
      <input ref={file} type="file" accept="image/*" capture="environment" className="sr-only" onChange={e => read(e.target.files?.[0])} />
      {mode === 'elige' && (
        <div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {monthOpts.map(o => <button key={o} type="button" onClick={() => setYm(o)} aria-pressed={ym === o} className={`shrink-0 h-9 px-3.5 rounded-full text-[12.5px] font-semibold capitalize ${ym === o ? 'bg-[#C6F432] text-[#111216]' : 'bg-white/[0.06] text-slate-200 ring-1 ring-white/10'}`}>{ymLabel(o, true).split(' ')[0]}</button>)}
          </div>
          <p className="v3-head text-center text-[38px] font-semibold text-white leading-none mt-4" aria-live="polite">{formatCOP(net)}</p>
          <div className="mt-3 rounded-[18px] bg-white/[0.05] ring-1 ring-white/10 p-3">
            <div className="flex justify-between text-[12px]"><span className="text-slate-400">Yo calculé</span><b className="text-white">{formatCOP(est.net)}</b></div>
            <div className="h-2 rounded-full bg-white/10 mt-1.5 flex overflow-hidden">
              <div className="h-full" style={{ width: `${(Math.min(net || 0, est.net) / Math.max(1, est.net, net)) * 100}%`, background: AC2 }} />
              {net > est.net && <div className="h-full" style={{ width: `${((net - est.net) / Math.max(1, net)) * 100}%`, background: LI }} />}
            </div>
            <p className="text-[12px] font-bold mt-2" style={{ color: !net ? '#9CA3AF' : Math.abs(diff) <= 1000 ? OK : diff > 0 ? LT : WA }}>
              {!net ? 'Escribe lo que te llegó y lo comparo' : Math.abs(diff) <= 1000 ? 'Te llegó igual a lo calculado ✓' : diff > 0 ? `Te llegaron ${formatCOP(diff)} más de lo calculado 🎉` : `Te llegaron ${formatCOP(-diff)} menos de lo calculado`}
            </p>
            {net > 0 && diff > 1000 && p.commission !== 'no' && <p className="text-[11px] text-slate-400">¿Fue comisión? Márcalo y la uso para calcular mejor el próximo mes.</p>}
            {net > 0 && diff < -1000 && <p className="text-[11px] text-slate-400">Puede faltar un domingo, una hora extra o un descuento. Con la foto del desprendible lo reviso concepto por concepto.</p>}
          </div>
          <div className="flex gap-2 mt-2">
            <button type="button" onClick={() => file.current?.click()} className="flex-1 h-10 rounded-full bg-white/[0.07] ring-1 ring-white/10 text-white text-[12.5px] font-semibold flex items-center justify-center gap-1.5"><Camera size={15} /> Foto del desprendible</button>
            {p.commission !== 'no' && net > 0 && diff > 1000 && <button type="button" onClick={() => setWasComm(v => !v)} aria-pressed={wasComm} className={`flex-1 h-10 rounded-full text-[12.5px] font-semibold ${wasComm ? 'bg-[#C6F432] text-[#111216]' : 'bg-white/[0.07] ring-1 ring-white/10 text-white'}`}>💬 Fue comisión</button>}
          </div>
          <div className="grid grid-cols-3 gap-1.5 mt-3">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'del'].map(k => (
              <motion.button key={k} type="button" whileTap={{ scale: 0.92 }} onClick={() => key(k)} aria-label={k === 'del' ? 'Borrar' : k} className="h-11 rounded-xl bg-white/[0.07] text-white text-[19px] font-semibold flex items-center justify-center">{k === 'del' ? <Delete size={20} /> : k}</motion.button>
            ))}
          </div>
          <motion.button type="button" whileTap={{ scale: 0.97 }} disabled={!net} onClick={save} className="mt-3 w-full h-14 rounded-full bg-[#C6F432] text-[#111216] font-bold flex items-center justify-center gap-2 disabled:opacity-40"><Check size={18} strokeWidth={2.8} /> Guardar lo que me llegó</motion.button>
        </div>
      )}

      {mode === 'leyendo' && (
        <div className="py-6 text-center">
          <div className="relative mx-auto w-40 h-52 rounded-xl bg-[#F7F5EF] overflow-hidden shadow-2xl">
            {Array.from({ length: 8 }).map((_, i) => <span key={i} className="block h-2 rounded bg-slate-300 mx-3 mt-4" style={{ width: `${55 + ((i * 17) % 35)}%` }} />)}
            <motion.span className="absolute inset-x-0 h-1" style={{ background: LI, boxShadow: `0 0 18px ${LI}` }} animate={{ top: ['5%', '95%', '5%'] }} transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }} />
          </div>
          <p className="mt-4 font-bold">{progress.stage || 'Preparando'}</p>
          <div className="h-1.5 rounded-full bg-white/10 mt-3 overflow-hidden"><motion.div className="h-full rounded-full" style={{ background: `linear-gradient(90deg, ${AC}, ${LI})` }} animate={{ width: `${progress.pct}%` }} /></div>
        </div>
      )}
      {mode === 'revisa' && (
        <div className="space-y-3">
          <div className="rounded-2xl p-4" style={{ background: Math.abs(diff) <= 1000 ? 'linear-gradient(145deg,#14532D,#166534)' : diff > 0 ? 'linear-gradient(145deg,#365314,#4D7C0F)' : 'linear-gradient(145deg,#78350F,#92400E)' }}>
            <p className="text-[13px] opacity-90">{Math.abs(diff) <= 1000 ? 'Te pagaron bien' : diff > 0 ? 'Te pagaron más de lo calculado' : 'Te pagaron menos de lo calculado'}</p>
            <p className="text-[28px] font-extrabold tabular-nums">{formatCOP(net)}</p>
            <p className="text-[12.5px] mt-1 opacity-90">{Math.abs(diff) <= 1000 ? 'Cuadra con lo calculado ✓' : `${diff > 0 ? '+' : '−'}${formatCOP(Math.abs(diff))} vs ${formatCOP(est.net)} calculado`}</p>
          </div>
          {source === 'foto' && keys.length > 0 && (
            <div className="rounded-2xl bg-white/[0.04] px-3.5 py-1">
              <div className="grid grid-cols-[1.3fr_1fr_1fr] gap-2 py-2 text-[10.5px] font-extrabold tracking-wider text-slate-400"><span>CONCEPTO</span><span className="text-right">CALCULADO</span><span className="text-right">DESPRENDIBLE</span></div>
              {keys.filter(k => k !== 'neto').map(k => {
                const e = Math.abs(estOf[k] ?? 0), v = vals[k];
                const ok = v == null || Math.abs(v - e) <= 1000;
                return (
                  <div key={k} className="grid grid-cols-[1.3fr_1fr_1fr] gap-2 py-2 border-t border-white/[0.06] text-[13px] items-center">
                    <span>{SLIP_LABEL[k]}</span><span className="text-right tabular-nums text-slate-400">{e ? formatCOP(e) : '—'}</span>
                    <span className="text-right tabular-nums font-bold" style={{ color: v == null ? '#6B7280' : ok ? OK : WA }}>{v != null ? formatCOP(v) : '—'}{v != null && ok ? ' ✓' : ''}</span>
                  </div>
                );
              })}
            </div>
          )}
          {source === 'foto' && (
            <div className="rounded-2xl p-3.5 flex gap-3 items-start" style={{ background: `${AC}18`, boxShadow: `inset 0 0 0 1px ${AC}44` }}>
              <Kai mood={Math.abs(diff) <= 1000 || diff > 0 ? 'feliz' : 'pensando'} size={40} still />
              <p className="text-[13px] leading-snug text-white">
                {commDiff > 1000 ? <>Tu comisión fue <b>{formatCOP(commDiff)} mayor</b> que el promedio.{p.commission === 'prestacional' ? ' Como es prestacional, también sube tu prima.' : ''} Ajusto la proyección del próximo mes.</>
                  : commDiff < -1000 ? <>Tu comisión fue <b>{formatCOP(-commDiff)} menor</b> que el promedio. Ajusto la proyección del próximo mes.</>
                  : Math.abs(diff) <= 1000 ? <>Todo cuadra con las reglas de 2026. ¡Bien!</>
                  : <>Hay una diferencia de <b>{formatCOP(Math.abs(diff))}</b>. Revisa los conceptos en ámbar: puede faltar un domingo, una hora extra o un descuento.</>}
              </p>
            </div>
          )}
          <button disabled={!net} onClick={save} className="w-full h-14 rounded-full font-semibold bg-[#111216] text-[#FFFFFF] flex items-center justify-center gap-2 disabled:opacity-40"><Check size={18} /> Guardar en mi historial</button>
        </div>
      )}
    </BottomSheet>
  );
}

// ── Derechos de ley (Fase 4: próximo pago de ley + línea de tiempo) ──
const MARKS_KEY = 'mf_payroll_rights';
const readMarks = (): Record<string, 'ok' | 'no'> => { try { return JSON.parse(localStorage.getItem(MARKS_KEY) || '{}'); } catch { return {}; } };
const iso = (d: Date) => d.toLocaleDateString('en-CA');
const longDate = (d: Date) => `${d.getDate()} de ${MONTHS_L[d.getMonth()]}`;
const dayDiff = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86400000);

interface Right { id: string; emoji: string; bg: string; name: string; law: string; dates: [number, number][]; what: string }
type RightState = 'ok' | 'ask' | 'no' | 'wait';

/** Calcula el estado de cada pago de ley: si ya pasó su fecha (¿te llegó?) o cuándo llega el próximo. */
function rightsRows(p: PayrollProfile, marks: Record<string, 'ok' | 'no'>) {
  const now = new Date(); const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const { smmlv } = paramsFor(now);
  const start = new Date(p.startDate + 'T00:00:00');
  const periodic: Right[] = [
    { id: 'prima', emoji: '🎁', bg: '#FFF4CC', name: 'Prima de servicios', law: 'art. 306 del Código Sustantivo del Trabajo', dates: [[5, 30], [11, 20]], what: 'pagarse' },
    { id: 'intereses', emoji: '💵', bg: '#ECF9C6', name: 'Intereses de cesantías', law: 'Ley 52 de 1975 (12 % al año)', dates: [[0, 31]], what: 'pagarse a ti' },
    { id: 'cesantias', emoji: '🏦', bg: '#DCE6FF', name: 'Cesantías', law: 'Ley 50 de 1990, art. 99', dates: [[1, 14]], what: 'consignarse en tu fondo' },
    ...(p.salary <= 2 * smmlv ? [{ id: 'dotacion', emoji: '👕', bg: '#FFE4D2', name: 'Dotación', law: 'art. 230 del Código Sustantivo del Trabajo (si ganas hasta 2 salarios mínimos)', dates: [[3, 30], [7, 31], [11, 20]] as [number, number][], what: 'entregarse' }] : []),
  ];
  const name = localStorage.getItem('miFinanzasUserName');
  return periodic.map(r => {
    const all = [-1, 0, 1].flatMap(dy => r.dates.map(([m, d]) => new Date(now.getFullYear() + dy, m, d))).filter(d => d >= start).sort((a, b) => a.getTime() - b.getTime());
    const last = [...all].reverse().find(d => d <= today0);
    const next = all.find(d => d > today0);
    const key = last ? `${r.id}-${iso(last)}` : '';
    const recent = last && (today0.getTime() - last.getTime()) / 86400000 <= 60;
    const m = key ? marks[key] : undefined;
    const state: RightState = recent ? (m === 'ok' ? 'ok' : m === 'no' ? 'no' : 'ask') : 'wait';
    const claim = last ? `Hola, quería consultar por ${r.id === 'cesantias' ? 'mis cesantías' : r.id === 'dotacion' ? 'mi dotación' : `mi ${r.name.toLowerCase()}`}, que según la ley (${r.law}) debía ${r.what} a más tardar el ${longDate(last)} de ${last.getFullYear()}. Todavía no ${r.id === 'dotacion' ? 'la he recibido' : 'me aparece'}. ¿Me ayudan a revisarlo, por favor? Gracias${name ? `, ${name}` : ''}.` : '';
    const date = state === 'wait' ? next : last;
    return { ...r, key, state, date, days: date ? dayDiff(today0, date) : 0, claim };
  });
}

function Benefits({ tiles, p, ben, bd, payDate, avgSal, avgComm }: { tiles: ReactNode; p: PayrollProfile; ben: ReturnType<typeof computeBenefits>; bd: Breakdown; payDate: Date; avgSal: number; avgComm: number }) {
  const [sim, setSim] = useState(false);
  const [marks, setMarks] = useState(readMarks);
  const [open, setOpen] = useState<string | null>(null);
  const mark = (k: string, v: 'ok' | 'no') => { const m = { ...marks, [k]: v }; setMarks(m); try { localStorage.setItem(MARKS_KEY, JSON.stringify(m)); } catch { /* sin espacio */ } haptic('light'); };
  const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); notify({ title: 'Mensaje copiado', message: 'Pégalo en el correo o chat de talento humano.', type: 'success', log: false }); } catch { /* sin portapapeles */ } };
  if (!ben.applies) {
    return (
      <div className="space-y-3">
        {tiles}
        <Card className="p-5">
          <p className="text-[17px] font-bold text-white">{p.contract === 'servicios' ? 'Tus aportes como independiente' : 'Sin prestaciones en este contrato'}</p>
          <p className="text-[13.5px] text-slate-300 mt-2 leading-snug">{p.contract === 'servicios' ? `Pagas salud, pensión y ARL sobre ${formatCOP(bd.ibc)} (40 % del contrato). Este mes: ${formatCOP(bd.deductions)}.` : p.salary >= 13 * paramsFor(payDate).smmlv ? 'El salario integral ya incluye las prestaciones (excepto vacaciones).' : 'En la etapa lectiva el aprendiz recibe apoyo de sostenimiento, sin prima ni cesantías.'}</p>
        </Card>
        {p.contract === 'servicios' && <Note tone="warn">Si cumples horario, recibes órdenes y usas herramientas de la empresa, podría ser un contrato laboral disfrazado ("contrato realidad"). La empresa debe probar que no hay subordinación.</Note>}
      </div>
    );
  }
  const rows = rightsRows(p, marks);
  const amountOf = (id: string) => (id === 'prima' ? formatCOP(ben.prima) : id === 'cesantias' ? formatCOP(ben.cesantias) : id === 'intereses' ? formatCOP(ben.intereses) : '1 entrega');
  const subOf = (id: string) => (id === 'prima' ? `${ben.primaDays} días del semestre · base ${formatCOP(ben.base)}` : id === 'cesantias' ? 'Van a tu fondo, no a tu cuenta' : id === 'intereses' ? '12 % de tus cesantías, a tu cuenta' : 'Ropa y zapatos de trabajo');
  const pending = rows.filter(r => r.state === 'ask' || r.state === 'no');
  const waiting = rows.filter(r => r.state === 'wait').sort((a, b) => a.days - b.days);
  const ordered = [...pending, ...rows.filter(r => r.state === 'ok'), ...waiting];
  const next = waiting.find(r => r.id !== 'dotacion') ?? waiting[0];
  const status = pending.length ? (pending.length === 1 ? 'Revisa 1 pago' : `Revisa ${pending.length} pagos`) : waiting.length ? `Nada vencido · ${waiting.length} por llegar` : 'Todo al día';
  const plus = ben.prima - ben.primaNoCommission;
  const BADGE = { ok: ['Al día ✓', LT], ask: ['¿Te llegó?', WA], no: ['Reclamar', BAD] } as const;
  const sun = Math.round(sundayRate(payDate) * 100);
  return (
    <div className="space-y-3">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="rounded-[28px] px-[18px] py-4 flex items-center gap-3.5 text-[#111216]" style={{ background: pending.length ? BAD : WA }}>
        <div className="flex-1 min-w-0">
          {pending.length ? (<>
            <p className="text-[12.5px] opacity-75">Ya pasó la fecha de</p>
            <p className="v3-head text-[24px] font-semibold leading-tight">{pending.map(r => r.name.replace(' de servicios', '')).join(' y ')}</p>
            <p className="text-[12.5px] font-semibold">Dime si te llegó para estar tranquilos</p>
          </>) : next ? (<>
            <p className="text-[12.5px] opacity-75">Tu próximo pago de ley</p>
            {next.id === 'dotacion' ? <p className="v3-head text-[28px] font-semibold leading-tight">Dotación</p> : <Money value={next.id === 'prima' ? ben.prima : next.id === 'cesantias' ? ben.cesantias : ben.intereses} className="v3-head block text-[30px] font-semibold leading-tight" />}
            <p className="text-[12.5px] font-semibold">{next.name.replace(' de servicios', '')} · antes del {next.date ? longDate(next.date) : ''}</p>
          </>) : <p className="v3-head text-[22px] font-semibold">Tus pagos de ley</p>}
          <span className="inline-flex mt-2 h-[26px] px-2.5 rounded-full bg-[#111216]/[0.14] text-[11.5px] font-bold items-center">{status}</span>
        </div>
        {!pending.length && next && (
          <div className="relative w-[80px] h-[80px] shrink-0" aria-label={`Faltan ${next.days} días`}>
            <svg viewBox="0 0 80 80" className="absolute inset-0 -rotate-90" aria-hidden="true"><circle cx="40" cy="40" r="34" fill="none" stroke="rgba(17,18,22,.15)" strokeWidth="7" />
              <motion.circle cx="40" cy="40" r="34" fill="none" stroke="#111216" strokeWidth="7" strokeLinecap="round" strokeDasharray={213.6} initial={{ strokeDashoffset: 213.6 }} animate={{ strokeDashoffset: 213.6 * Math.min(1, next.days / 180) }} transition={{ duration: 1 }} /></svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="v3-head text-[22px] font-semibold leading-6">{next.days}</span><span className="text-[10px] opacity-75">{next.days === 1 ? 'día' : 'días'}</span></div>
          </div>
        )}
      </motion.div>
      {tiles}

      <Card className="px-4 pt-3.5 pb-1">
        <p className="text-[14px] font-bold text-white">Lo que te deben pagar por ley</p>
        <div className="mt-3">
          {ordered.map((r, i) => {
            const lastRow = i === ordered.length - 1;
            const chip = r.state === 'wait' ? [r.days <= 15 ? `Faltan ${r.days} ${r.days === 1 ? 'día' : 'días'}` : `En ${r.days} días`, r.days <= 15 ? LT : AC] as const : BADGE[r.state];
            return (
              <div key={r.id} className="flex gap-3">
                <div className="w-11 flex flex-col items-center">
                  <span className="w-11 h-12 rounded-[14px] bg-black/[0.04] [html:not(.light)_&]:bg-white/[0.06] flex flex-col items-center justify-center shrink-0">
                    <b className="v3-head text-[17px] leading-[18px] text-white">{r.date ? r.date.getDate() : '—'}</b><span className="text-[9.5px] text-slate-400">{r.date ? MONTHS[r.date.getMonth()] : ''}</span>
                  </span>
                  {!lastRow && <span className="flex-1 w-0.5 bg-black/[0.07] [html:not(.light)_&]:bg-white/10 my-1" />}
                </div>
                <div className="flex-1 min-w-0 pt-1 pb-3.5">
                  <button type="button" onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id} className="w-full flex justify-between gap-2 text-left">
                    <span className="min-w-0">
                      <span className="block text-[13.5px] font-bold text-white">{r.emoji} {r.name}</span>
                      <span className="block text-[11px] text-slate-400">{r.state === 'wait' ? subOf(r.id) : `Debía ${r.what} el ${r.date ? longDate(r.date) : ''}`}</span>
                      <span className="inline-block mt-1.5 text-[10.5px] font-bold px-2 py-0.5 rounded-full" style={{ color: chip[1], background: `${chip[1]}22` }}>{chip[0]}</span>
                    </span>
                    <b className="text-[14px] text-white whitespace-nowrap">{amountOf(r.id)}</b>
                  </button>
                  {(open === r.id || r.state === 'ask' || r.state === 'no') && (
                    <div className="mt-2">
                      <p className="text-[11.5px] leading-[16px] text-slate-400"><b className="text-white">Qué dice la ley:</b> {r.law}.</p>
                      {r.state === 'ask' && (
                        <div className="flex gap-2 mt-2">
                          <button type="button" onClick={() => mark(r.key, 'ok')} className="h-9 px-3.5 rounded-full bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216] text-[12.5px] font-semibold">Sí, me llegó</button>
                          <button type="button" onClick={() => { mark(r.key, 'no'); setOpen(r.id); }} className="h-9 px-3.5 rounded-full bg-black/[0.05] [html:not(.light)_&]:bg-white/[0.08] text-white text-[12.5px] font-semibold">No me ha llegado</button>
                        </div>
                      )}
                      {r.state === 'no' && (
                        <>
                          <div className="mt-2 rounded-[16px] bg-black/[0.04] [html:not(.light)_&]:bg-white/[0.05] p-3 text-[12.5px] leading-[18px] text-white">{r.claim}</div>
                          <div className="flex flex-wrap gap-2 mt-2">
                            <button type="button" onClick={() => copy(r.claim)} className="h-9 px-3.5 rounded-full bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216] text-[12.5px] font-semibold flex items-center gap-1.5"><Copy size={14} /> Copiar mensaje</button>
                            <button type="button" onClick={() => mark(r.key, 'ok')} className="h-9 px-3.5 rounded-full bg-black/[0.05] [html:not(.light)_&]:bg-white/[0.08] text-white text-[12.5px] font-semibold">Ya me pagaron</button>
                          </div>
                          <p className="mt-2 text-[11.5px] leading-[16px] text-slate-400">Primero envíalo a talento humano. Si no te responden, puedes poner una queja gratis ante el Ministerio del Trabajo.</p>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
      {p.commission === 'prestacional' && plus > 0 && <Note tone="ok">Tus comisiones suben tu prima en <b>{formatCOP(plus)}</b> (sin ellas serían {formatCOP(ben.primaNoCommission)}).</Note>}

      <div className="grid grid-cols-2 gap-2.5">
        <Card className="p-3.5" delay={0.08}>
          <span className="text-[18px]" aria-hidden="true">🌴</span>
          <p className="text-[11.5px] text-slate-400 mt-1">Vacaciones</p>
          <p className="v3-head text-[18px] font-semibold text-white">{ben.vacDays.toLocaleString('es-CO', { maximumFractionDigits: 1 })} {ben.vacDays === 1 ? 'día' : 'días'}</p>
          <p className="text-[10.5px] text-slate-400">≈ {formatCOP(ben.vacaciones)} si no has salido · 15 al año</p>
        </Card>
        <button type="button" onClick={() => setSim(true)} className="rounded-[24px] bg-surface shadow-[0_6px_20px_rgba(16,24,40,0.06)] p-3.5 text-left">
          <span className="text-[18px]" aria-hidden="true">🚪</span>
          <p className="text-[11.5px] text-slate-400 mt-1">¿Y si me voy hoy?</p>
          <p className="text-[13px] font-bold flex items-center gap-0.5" style={{ color: WA }}>Simula tu liquidación <ChevronRight size={15} /></p>
        </button>
      </div>
      <Card className="px-3.5 py-3 flex items-center gap-3">
        <span className="w-10 h-10 rounded-[13px] bg-[#FFE4E4] flex items-center justify-center text-[18px] shrink-0" aria-hidden="true">☀️</span>
        <span className="flex-1 min-w-0"><span className="block text-[13.5px] font-bold text-white">Domingos, festivos y noches</span><span className="block text-[11.5px] text-slate-400">Domingo o festivo al {sun} % (Ley 2466 de 2025). La noche empieza a las 7 p. m. y tiene recargo del 35 %.</span></span>
      </Card>
      <p className="flex gap-1.5 items-start text-[11px] leading-[15px] text-slate-400 px-1"><Scale size={13} className="shrink-0 mt-px" /> Guía con la ley colombiana, calculada al {payDate.getDate()} de {MONTHS_L[payDate.getMonth()]} con días de 30 y tu promedio salarial del año ({formatCOP(avgSal)}). Para un caso difícil, consulta un abogado laboral o el Ministerio del Trabajo.</p>
      <ExitSheet open={sim} onClose={() => setSim(false)} p={p} ben={computeBenefits(p, avgSal, avgComm, new Date())} payDate={new Date()} />
    </div>
  );
}

function ExitSheet({ open, onClose, p, ben, payDate }: { open: boolean; onClose: () => void; p: PayrollProfile; ben: ReturnType<typeof computeBenefits>; payDate: Date }) {
  const [reason, setReason] = useState<ExitReason>('renuncia');
  const ind = indemnity(p, reason, payDate);
  const items = [{ t: 'Cesantías', v: ben.cesantias, c: '#38BDF8' }, { t: 'Intereses de cesantías', v: ben.intereses, c: OK }, { t: 'Prima proporcional', v: ben.prima, c: AC2 }, { t: 'Vacaciones pendientes', v: ben.vacaciones, c: '#F472B6' }, ...(ind ? [{ t: 'Indemnización (art. 64 CST)', v: ind, c: LI }] : [])];
  const total = items.reduce((a, x) => a + x.v, 0);
  const max = Math.max(1, ...items.map(x => x.v));
  return (
    <BottomSheet open={open} onClose={onClose} title="¿Y si me voy hoy?" subtitle="Simulación con tu historial" icon={<LogOut size={20} />} labelId="pr-exit">
      <div className="flex gap-1 p-1 rounded-2xl bg-white/[0.06]">
        {([['renuncia', 'Renuncio'], ['despido', 'Me despiden'], ['fin', 'Termina contrato']] as [ExitReason, string][]).map(([k, t]) => (
          <button key={k} onClick={() => setReason(k)} aria-pressed={reason === k} className={`relative flex-1 h-10 rounded-full text-[12.5px] font-semibold ${reason === k ? 'text-[#FFFFFF]' : 'text-slate-400'}`}>
            {reason === k && <motion.span layoutId="exit-tab" className="absolute inset-0 rounded-full bg-[#111216]" />}<span className="relative">{t}</span>
          </button>
        ))}
      </div>
      <div className="text-center mt-5"><p className="text-[13px] text-slate-400">Si sales hoy, te deben pagar ese mismo día</p><Money value={total} className="block text-[40px] font-extrabold" /></div>
      <div className="mt-3 space-y-3">
        {items.map((x, i) => (
          <div key={x.t}><div className="flex justify-between text-[13.5px]"><span>{x.t}</span><span className="tabular-nums font-extrabold">{formatCOP(x.v)}</span></div>
            <div className="h-1.5 rounded-full bg-white/[0.07] mt-1.5"><motion.div className="h-full rounded-full" style={{ background: x.c }} initial={{ width: 0 }} animate={{ width: `${(x.v / max) * 100}%` }} transition={{ delay: 0.1 + i * 0.08, duration: 0.6 }} /></div></div>
        ))}
        {!ind && <p className="text-[12.5px] text-slate-400">Indemnización: $0 · {reason === 'renuncia' ? 'por renuncia voluntaria' : reason === 'fin' ? 'el contrato terminó en su fecha' : p.contract === 'fijo' && !p.endDate ? 'pon la fecha de fin del contrato en ✏️' : 'no aplica a tu contrato'}</p>}
      </div>
      <div className="mt-4"><Note tone="bad">Si no te pagan ese día, la empresa te debe <b>1 día de salario por cada día</b> de retraso, hasta 24 meses (art. 65 CST).</Note></div>
      {reason === 'despido' && <div className="mt-2"><Note tone="warn">Si estás en embarazo, incapacidad, tratamiento médico o a menos de 3 años de pensionarte, no te pueden despedir sin autorización del Ministerio del Trabajo.</Note></div>}
    </BottomSheet>
  );
}



// ── Pestaña: Simular (V3 ronda 2) ────────────────────────────────────
/** "¿Y si este mes…?": sumas domingos, horas extra o de noche y ves al instante cuánto te llegaría. */
function Simulate({ tiles, p, input, rec, payDate, base }: { tiles: ReactNode; p: PayrollProfile; input: MonthInput; rec: MonthRecord; payDate: Date; base: Breakdown }) {
  const [n, setN] = useState([0, 0, 0, 0]);
  const hoursPerDay = 7; // jornada de 42 h repartida en 6 días
  const withN = (v: number[]): MonthInput => ({ ...input, sundayHours: input.sundayHours + v[0] * hoursPerDay, extraDayHours: input.extraDayHours + v[1], nightHours: input.nightHours + v[2], extraNightHours: input.extraNightHours + v[3] });
  const sim = withN(n);
  const bd = computeMonth(p, sim, payDate);
  const diff = bd.net - base.net;
  const pct = Math.round(sundayRate(payDate) * 100);
  const rows: { emoji: string; bg: string; label: string; sub: string; max: number; unit: [string, string] }[] = [
    { emoji: '☀️', bg: '#FFF4CC', label: 'Domingos o festivos', sub: `${hoursPerDay} h con recargo del ${pct} %`, max: 5, unit: ['domingo', 'domingos'] },
    { emoji: '⏱️', bg: '#DCE6FF', label: 'Horas extra de día', sub: 'Cada hora vale 25 % más', max: 48, unit: ['h extra', 'h extra'] },
    { emoji: '🌙', bg: '#EDE7FF', label: 'Horas de noche', sub: 'Recargo del 35 %, de 7 p. m. a 6 a. m.', max: 200, unit: ['h de noche', 'h de noche'] },
    { emoji: '🌃', bg: '#FFE4E4', label: 'Extra de noche', sub: 'Cada hora vale 75 % más', max: 48, unit: ['h extra de noche', 'h extra de noche'] },
  ];
  // Lo que suma cada contador por sí solo (neto)
  const addOf = (i: number) => (n[i] ? computeMonth(p, withN(n.map((v, k) => (k === i ? v : 0))), payDate).net - base.net : 0);
  const step = (i: number, d: number) => { haptic('light'); setN(a => a.map((v, k) => (k === i ? Math.max(0, Math.min(rows[k].max, v + d)) : v))); };
  const preset = (i: number, d: number) => step(i, d);
  const what = n.map((v, i) => (v ? `${v} ${rows[i].unit[v === 1 ? 0 : 1]}` : '')).filter(Boolean);
  const whatTxt = what.length > 1 ? `${what.slice(0, -1).join(', ')} y ${what[what.length - 1]}` : what[0] ?? '';
  const maxNet = Math.max(1, bd.net, base.net);
  const use = () => { saveMonth({ ...rec, input: sim }); haptic('success'); setN([0, 0, 0, 0]); notify({ title: 'Listo, lo sumé a tu mes', message: `Tu pago de ${MONTHS_L[payDate.getMonth()]} quedó con esos extras.`, type: 'success' }); };
  return (
    <div className="space-y-3 pb-20">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-[28px] bg-[#2F6BFF] text-[#FFFFFF] px-[18px] py-4">
        <span aria-hidden="true" className="absolute -right-10 -top-10 w-[150px] h-[150px] rounded-full bg-[#FFFFFF]/10" />
        <p className="relative text-[12.5px] text-[#FFFFFF]/85">¿Y si este mes…? Te llegaría</p>
        <Money value={bd.net} className="relative v3-head block text-[32px] font-semibold tracking-tight leading-tight" />
        <p className="relative text-[11px] text-[#FFFFFF]/85 mt-2.5">Tu pago normal · {formatCOP(base.net)}</p>
        <div className="relative h-2.5 rounded-full bg-[#FFFFFF]/25 mt-1 overflow-hidden"><div className="h-full rounded-full bg-[#FFFFFF]/75" style={{ width: `${(base.net / maxNet) * 100}%` }} /></div>
        <p className="relative text-[11px] text-[#FFFFFF]/85 mt-1.5">Con lo que agregaste</p>
        <div className="relative h-2.5 rounded-full bg-[#FFFFFF]/25 mt-1 overflow-hidden flex">
          <div className="h-full bg-[#FFFFFF]/75" style={{ width: `${(Math.min(base.net, bd.net) / maxNet) * 100}%` }} />
          <motion.div className="h-full bg-[#C6F432]" animate={{ width: `${(Math.max(0, diff) / maxNet) * 100}%` }} />
        </div>
        <span className={`relative inline-flex mt-2.5 h-[26px] px-2.5 rounded-full text-[12px] font-bold items-center text-[#111216] ${diff >= 0 ? 'bg-[#C6F432]' : 'bg-[#FFFFFF]'}`}>
          {diff === 0 ? 'Agrega algo abajo y mira cuánto suma' : `${diff > 0 ? '+' : '−'}${formatCOP(Math.abs(diff))} por ${whatTxt}`}
        </span>
      </motion.div>
      {tiles}
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4">
        {([['☀️ Un domingo', 0, 1], ['⏱️ 2 h extra', 1, 2], ['🌙 Semana de noche', 2, 42]] as [string, number, number][]).map(([l, i, d]) => (
          <button key={l} type="button" onClick={() => preset(i, d)} className="shrink-0 h-9 px-3.5 rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] text-[12.5px] font-semibold text-white">{l}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {rows.map((r, i) => (
          <Card key={r.label} className={`p-3 ${n[i] ? 'ring-[1.5px] ring-[#2F6BFF]' : ''}`} delay={0.04 * i}>
              <div className="flex items-center gap-2"><span className="w-[34px] h-[34px] rounded-[11px] flex items-center justify-center text-[16px] shrink-0" style={{ background: r.bg }} aria-hidden="true">{r.emoji}</span><span className="text-[12.5px] font-bold leading-[15px] text-white">{r.label}</span></div>
              <p className="text-[10.5px] text-slate-400 leading-[13px] mt-1.5 h-[26px]">{r.sub}</p>
              <div className="flex items-center justify-between mt-1.5">
                <button type="button" onClick={() => step(i, -1)} aria-label={`Quitar uno de ${r.label}`} className="w-[34px] h-[34px] rounded-full bg-black/[0.05] [html:not(.light)_&]:bg-white/[0.08] text-white text-lg font-semibold">−</button>
                <span className="v3-head text-[21px] font-semibold text-white tabular-nums" aria-live="polite">{n[i]}</span>
                <button type="button" onClick={() => step(i, 1)} aria-label={`Sumar uno a ${r.label}`} className="w-[34px] h-[34px] rounded-full bg-[#2F6BFF] text-[#FFFFFF] text-lg font-semibold">+</button>
              </div>
              <p className={`text-center text-[11px] font-bold mt-1.5 ${n[i] ? '' : 'text-slate-400'}`} style={n[i] ? { color: LT } : undefined}>{n[i] ? `+${formatCOP(addOf(i))}` : 'Nada aún'}</p>
          </Card>
        ))}
      </div>
      {(n[1] + n[3]) > 12 && <Note tone="warn">La ley permite máximo 2 horas extra al día y 12 a la semana (Ley 2466 de 2025).</Note>}
      <div className="fixed left-4 right-4 bottom-[calc(env(safe-area-inset-bottom,0px)_+_18px)] max-w-md mx-auto z-30 flex gap-2">
        <button type="button" onClick={() => setN([0, 0, 0, 0])} className="h-14 px-5 rounded-full bg-surface shadow-[0_8px_20px_rgba(16,24,40,0.12)] text-white font-semibold">Limpiar</button>
        <motion.button type="button" whileTap={{ scale: 0.97 }} disabled={!n.some(Boolean)} onClick={use}
          className="flex-1 h-14 rounded-full bg-[#C6F432] text-[#111216] text-[15px] font-bold flex items-center justify-center gap-2 shadow-[0_12px_26px_rgba(198,244,50,0.3)] disabled:opacity-50 disabled:shadow-none">
          <Check size={18} strokeWidth={2.8} /> Sumar a {MONTHS_L[payDate.getMonth()]}
        </motion.button>
      </div>
    </div>
  );
}

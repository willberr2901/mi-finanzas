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
import { Briefcase, Camera, Check, ChevronRight, Info, Pencil, Receipt, Sparkles, AlertTriangle, TrendingUp, LogOut, PlusCircle, Calculator, Copy, Scale } from 'lucide-react';
import ModuleHeader from '../components/ui/ModuleHeader';
import BottomSheet from '../components/ui/BottomSheet';
import MoneyInput from '../components/ui/MoneyInput';
import Kai from '../components/assistant/Kai';
import { formatCOP } from '../utils/format';
import { haptic } from '../utils/haptics';
import { notify } from '../services/notificationService';
import {
  computeMonth, computeBenefits, indemnity, projectCommission, paramsFor, paramsInfo, sundayRate, days360,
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
  const [v, setV] = useState(0);
  const from = useRef(0);
  useEffect(() => {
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

  const tabs: { id: Tab; label: string }[] = [
    { id: 'proximo', label: 'Próximo' },
    ...(hasComm ? [{ id: 'comisiones' as Tab, label: 'Comisiones' }] : []),
    ...(p.contract !== 'servicios' ? [{ id: 'simular' as Tab, label: 'Simular' }] : []),
    { id: 'mes', label: 'Mes a mes' },
    { id: 'prestaciones', label: p.contract === 'servicios' ? 'Aportes' : 'Derechos' },
  ];
  return (
    <div className="px-4">
      <div role="tablist" aria-label="Secciones de Mi nómina" className="relative flex gap-1 p-1 rounded-full bg-surface mt-1 shadow-[0_2px_8px_rgba(16,24,40,0.05)] overflow-x-auto [scrollbar-width:none]">
        {tabs.map(t => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => { setTab(t.id); haptic('light'); }}
            className={`relative flex-1 shrink-0 px-3 h-10 rounded-full text-[12.5px] font-semibold whitespace-nowrap transition-colors ${tab === t.id ? 'text-[#FFFFFF]' : 'text-slate-400'}`}>
            {tab === t.id && <motion.span layoutId="payroll-tab" className="absolute inset-0 rounded-full bg-[#111216]" transition={{ type: 'spring', damping: 26, stiffness: 320 }} />}
            <span className="relative">{t.label}</span>
          </button>
        ))}
      </div>
      {paramsInfo(payDate).pending && (
        <div className="mt-3"><Note tone="warn">
          Todavía no salen los valores oficiales de {payDate.getFullYear()} (salario mínimo, auxilio de transporte y UVT). Mientras tanto calculo con los de {paramsInfo(payDate).usingYear}, así que tu pago real puede cambiar un poco. Apenas salgan, la app se actualiza.
        </Note></div>
      )}
      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}>
          {tab === 'proximo' && <NextPay proj={hasComm && !typed ? proj : null} p={p} bd={bd} low={low} high={high} payDate={payDate} rec={rec} input={input} projected={hasComm && !typed} lastNet={(() => { const pr = months.find(m => m.ym === prevYm(ym)); return pr?.real?.net ?? pr?.estimatedNet; })()} />}
          {tab === 'comisiones' && <Commissions p={p} ym={ym} months={months} proj={proj} ben={ben} />}
          {tab === 'simular' && <Simulate p={p} input={input} rec={rec} payDate={payDate} base={bd} />}
          {tab === 'mes' && <MonthByMonth p={p} ym={ym} months={months} current={bd} payDate={payDate} />}
          {tab === 'prestaciones' && p.contract !== 'servicios' && <Rights p={p} payDate={payDate} ben={ben} />}
          {tab === 'prestaciones' && <Benefits p={p} ben={ben} bd={bd} payDate={payDate} avgSal={avgSal} avgComm={avgComm} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ── Pestaña: Próximo pago ────────────────────────────────────────────
function NextPay({ proj, p, bd: bdBase, low, high, payDate, rec, input, projected, lastNet }: { proj: { avg: number; min: number; max: number } | null; p: PayrollProfile; bd: Breakdown; low: number; high: number; payDate: Date; rec: MonthRecord; input: MonthInput; projected: boolean; lastNet?: number }) {
  const [adjust, setAdjust] = useState(false);
  // V3 ronda 2: "¿Cuánto vendes este mes?" — 5 puntos de comisión que cambian el pago al instante (no se guarda).
  const stops = proj && proj.max > proj.min ? [proj.min, Math.round((proj.min + proj.avg) / 2), proj.avg, Math.round((proj.avg + proj.max) / 2), proj.max] : null;
  const [stop, setStop] = useState(2);
  const bd = stops && stop !== 2 ? computeMonth(p, { ...input, commission: stops[stop] }, payDate) : bdBase;
  const days = Math.max(0, Math.ceil((payDate.getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000));
  const cycleDays = p.payFreq === 'quincenal' ? 15 : 30;
  const devs = bd.lines.filter(l => l.kind === 'dev');
  const deds = bd.lines.filter(l => l.kind === 'ded');
  const span = Math.max(1, high - low);
  const pos = high > low ? ((bd.net - low) / span) * 100 : 50;
  useEffect(() => { if (rec.estimatedNet !== bdBase.net && !rec.real) saveMonth({ ...rec, estimatedNet: bdBase.net }); }, [bdBase.net]); // guarda lo estimado del mes
  return (
    <div className="space-y-3 mt-4">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="theme-dark rounded-[28px] bg-[#111216] text-[#FFFFFF] px-[18px] py-4 flex items-center gap-3.5">
        <div className="flex-1 min-w-0">
          <p className="text-[12.5px] text-[#A1A6B4]">Te llega el {payDate.getDate()} de {MONTHS_L[payDate.getMonth()]}</p>
          <Money value={bd.net} className="v3-head block text-[32px] font-semibold tracking-tight leading-tight" />
          <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
            {lastNet != null && lastNet > 0 && (
              <span className={`inline-flex items-center gap-1 h-[26px] px-2.5 rounded-full text-[12px] font-bold ${bd.net >= lastNet ? 'bg-[#C6F432] text-[#111216]' : 'bg-[#FF5A5F] text-[#FFFFFF]'}`}>
                <TrendingUp size={12} /> {bd.net >= lastNet ? '+' : '−'}{formatCOP(Math.abs(bd.net - lastNet))} vs mes anterior
              </span>
            )}
            <span className="text-[11.5px] text-[#A1A6B4]">neto {projected ? 'estimado' : 'calculado'} · {p.role}</span>
          </div>
        </div>
        <div className="relative w-[82px] h-[82px] shrink-0" aria-label={`Faltan ${days} días`}>
          <svg viewBox="0 0 82 82" className="absolute inset-0 -rotate-90" aria-hidden="true"><circle cx="41" cy="41" r="35" fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="8" />
            <motion.circle cx="41" cy="41" r="35" fill="none" stroke="#C6F432" strokeWidth="8" strokeLinecap="round" strokeDasharray={220} initial={{ strokeDashoffset: 220 }} animate={{ strokeDashoffset: 220 * Math.min(1, days / cycleDays) }} transition={{ duration: 1 }} /></svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="v3-head text-[22px] font-semibold leading-6">{days}</span><span className="text-[10.5px] text-[#A1A6B4]">{days === 1 ? 'día' : 'días'}</span></div>
        </div>
      </motion.div>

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
        <div className="flex items-center justify-between"><p className="text-[11px] font-extrabold tracking-[.12em] text-slate-400 uppercase">De dónde sale</p>
          <button onClick={() => setAdjust(true)} className="text-[12.5px] font-bold flex items-center gap-1" style={{ color: LT }}><Pencil size={13} /> Ajustar mes</button></div>
        <div className="flex h-3 rounded-full overflow-hidden gap-0.5 mt-3">
          {devs.map((l, i) => <motion.span key={l.key} style={{ flex: l.value, background: LINE_COLOR[l.key] ?? AC, transformOrigin: 'left' }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.25 + i * 0.08, duration: 0.6 }} />)}
        </div>
        <ul className="mt-2">
          {[...devs, ...deds].map((l, i) => (
            <motion.li key={l.key} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.05 }} className="flex items-center gap-2.5 py-2 border-b border-white/[0.05] last:border-0">
              <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ background: l.kind === 'ded' ? BAD : LINE_COLOR[l.key] ?? AC }} />
              <span className="flex-1 min-w-0"><span className="block text-[13.5px]">{l.label}{l.key === 'comision' && projected ? ' (proyectada)' : ''}</span><span className="block text-[11px] text-slate-500 truncate">{l.rule}</span></span>
              <span className="tabular-nums font-bold text-[14px]" style={l.kind === 'ded' ? { color: BAD } : undefined}>{l.value < 0 ? '−' : ''}{formatCOP(Math.abs(l.value))}</span>
            </motion.li>
          ))}
        </ul>
        <div className="flex justify-between items-center pt-3 mt-1 border-t border-white/10"><span className="font-extrabold">Neto</span><Money value={bd.net} className="font-extrabold text-[17px]" /></div>
      </Card>

      {p.contract !== 'servicios' && bd.employer > 0 && (
        <Card className="p-4 flex items-center gap-3" delay={0.15}>
          <span className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: `${AC2}22`, color: AC2 }}><Briefcase size={18} /></span>
          <span className="flex-1"><span className="block text-[13.5px] font-bold">Tu empresa además paga</span><span className="block text-[11.5px] text-slate-400">Pensión 12 % · ARL · caja 4 % (aprox.)</span></span>
          <span className="tabular-nums font-extrabold">{formatCOP(bd.employer)}</span>
        </Card>
      )}
      {projected && <Note>La comisión es el promedio de tus últimos 3 meses. Cuando te paguen, regístralo en <b>Mes a mes</b> y la proyección mejora sola.</Note>}
      {bd.hourValue > 0 && <p className="text-[11.5px] text-slate-500 px-1">Valor de tu hora: {formatCOP(bd.hourValue)} (salario ÷ {Math.round(p.salary / bd.hourValue)} h, jornada de 42 h desde el 15 de julio de 2026).</p>}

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
function MonthByMonth({ p, ym, months, current, payDate }: { p: PayrollProfile; ym: string; months: MonthRecord[]; current: Breakdown; payDate: Date }) {
  const [reg, setReg] = useState<string | null>(null);
  const rows = [...months.filter(m => m.ym < ym), { ...getMonth(ym), estimatedNet: current.net }].slice(-6).reverse();
  const estOf = (r: MonthRecord) => r.estimatedNet ?? computeMonth(p, { ...r.input, commission: p.commission === 'no' ? 0 : r.input.commission }, dateOfYm(r.ym, p.payDay)).net;
  const pts = [...rows].reverse().map(r => ({ ym: r.ym, v: r.real?.net ?? estOf(r), real: !!r.real }));
  const lo = Math.min(...pts.map(x => x.v)) * 0.95, hi = Math.max(...pts.map(x => x.v)) * 1.03;
  const W = 320, Hh = 110;
  const xy = pts.map((x, i) => [pts.length === 1 ? W / 2 : 14 + (i * (W - 28)) / (pts.length - 1), Hh - ((x.v - lo) / Math.max(1, hi - lo)) * (Hh - 16) - 6]);
  const path = xy.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' ');
  const off = rows.find(r => r.real && Math.abs(r.real.net - estOf(r)) > 1000 && r.real.net < estOf(r));
  return (
    <div className="space-y-3 mt-4">
      <Card className="p-4">
        <div className="flex justify-between"><p className="text-[13.5px] font-bold">Lo que te pagan</p><p className="text-[12px] text-slate-400">neto mensual</p></div>
        <svg viewBox={`0 0 ${W} ${Hh + 4}`} className="w-full mt-2" role="img" aria-label="Evolución de tu pago neto">
          <defs><linearGradient id="prg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={AC} stopOpacity=".45" /><stop offset="1" stopColor={AC} stopOpacity="0" /></linearGradient></defs>
          {pts.length > 1 && <motion.path d={`${path} L${xy[xy.length - 1][0]},${Hh + 4} L${xy[0][0]},${Hh + 4}Z`} fill="url(#prg)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} />}
          {pts.length > 1 && <motion.path d={path} fill="none" stroke={AC} strokeWidth="3" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease: [0.2, 0.8, 0.2, 1] }} />}
          {xy.map((q, i) => <motion.circle key={i} cx={q[0]} cy={q[1]} r={i === xy.length - 1 ? 6 : 4.5} fill={i === xy.length - 1 ? LI : pts[i].real ? AC : '#5B5FA8'} stroke="#FFFFFF" strokeWidth="2.5" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.4 + i * 0.1 }} />)}
        </svg>
        <div className="flex justify-between text-[11px] text-slate-400 px-1">{pts.map((x, i) => <span key={x.ym} className={i === pts.length - 1 ? 'font-bold' : ''} style={i === pts.length - 1 ? { color: LI } : undefined}>{ymLabel(x.ym)}</span>)}</div>
      </Card>

      <Card className="px-4 py-1">
        {rows.map((r, i) => {
          const est = estOf(r);
          const d = r.real ? r.real.net - est : 0;
          const tone = !r.real ? AC2 : Math.abs(d) <= 1000 ? OK : d > 0 ? LI : WA;
          return (
            <motion.div key={r.ym} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.06 }} className="flex items-center gap-3 py-3 border-b border-white/[0.06] last:border-0">
              <div className="flex-1 min-w-0">
                <p className="text-[14.5px] font-bold capitalize">{ymLabel(r.ym, true)}</p>
                <p className="text-[12px]" style={{ color: r.real && Math.abs(d) > 1000 && d < 0 ? WA : '#6B7280' }}>
                  {r.real ? `Recibiste ${formatCOP(r.real.net)}${r.real.source === 'foto' ? ' · leído con foto' : ''}` : r.ym === ym ? 'Se compara cuando llegue' : 'Sin registrar'}
                </p>
              </div>
              <div className="text-right">
                <p className="tabular-nums font-extrabold text-[14.5px]">{formatCOP(est)}</p>
                {r.real ? <span className="inline-block mt-1 text-[10.5px] font-extrabold px-2 py-0.5 rounded-full" style={{ color: tone, background: `${tone}1f` }}>{Math.abs(d) <= 1000 ? '✓ CUADRA' : `${d > 0 ? '+' : '−'}${formatCOP(Math.abs(d))}`}</span>
                  : <button onClick={() => setReg(r.ym)} className="mt-1 text-[11.5px] font-extrabold px-2.5 py-1 rounded-full" style={{ color: '#0A0E1F', background: r.ym === ym ? AC2 : LI }}>{r.ym === ym ? 'PROYECTADO' : 'Registrar'}</button>}
              </div>
            </motion.div>
          );
        })}
      </Card>
      {off && off.real && <Note tone="warn">En {ymLabel(off.ym, true)} te pagaron <b>{formatCOP(estOf(off) - off.real.net)} menos</b> de lo calculado. Revisa tu desprendible o pregúntale a tu empresa.</Note>}
      <motion.button whileTap={{ scale: 0.97 }} onClick={() => setReg(prevYm(ym) && months.find(m => m.ym === prevYm(ym))?.real ? ym : prevYm(ym))}
        className="w-full h-14 rounded-2xl font-extrabold text-white flex items-center justify-center gap-2" style={{ background: `linear-gradient(90deg, ${AC}, ${AC2})`, boxShadow: '0 12px 28px rgba(124,124,255,.35)' }}>
        <Receipt size={18} /> Registrar lo que me pagaron
      </motion.button>
      <RegisterSheet open={!!reg} ym={reg ?? ym} onClose={() => setReg(null)} p={p} payDate={payDate} />
    </div>
  );
}

/** Registrar el pago real: con foto del desprendible (lectura en el celular) o a mano. */
function RegisterSheet({ open, ym, onClose, p, payDate }: { open: boolean; ym: string; onClose: () => void; p: PayrollProfile; payDate: Date }) {
  const [mode, setMode] = useState<'elige' | 'leyendo' | 'revisa'>('elige');
  const [progress, setProgress] = useState({ pct: 0, stage: '' });
  const [vals, setVals] = useState<Partial<Record<SlipKey, number>>>({});
  const [net, setNet] = useState(0);
  const [source, setSource] = useState<'manual' | 'foto'>('manual');
  const file = useRef<HTMLInputElement>(null);
  const rec = getMonth(ym);
  const est = computeMonth(p, { ...rec.input, commission: p.commission === 'no' ? 0 : rec.input.commission }, ym === ymOf(payDate) ? payDate : dateOfYm(ym, p.payDay));
  useEffect(() => { if (open) { setMode('elige'); setVals({}); setNet(0); setSource('manual'); } }, [open]);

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
    saveMonth({ ...rec, estimatedNet: rec.estimatedNet ?? est.net, input: { ...rec.input, commission: vals.comision ?? rec.input.commission }, real: { net, concepts: { ...(vals.comision != null ? { comision: vals.comision } : {}) }, source, at: new Date().toISOString() } });
    haptic('success'); notify({ title: 'Guardado en tu historial', message: Math.abs(diff) <= 1000 ? '¡Cuadra con lo calculado!' : 'Marqué la diferencia para que la revises.', type: Math.abs(diff) <= 1000 ? 'success' : 'warning' });
    onClose();
  };
  return (
    <BottomSheet open={open} onClose={onClose} title={`Pago de ${ymLabel(ym, true)}`} subtitle="Se compara con lo calculado" icon={<Receipt size={20} />} labelId="pr-reg">
      <input ref={file} type="file" accept="image/*" capture="environment" className="sr-only" onChange={e => read(e.target.files?.[0])} />
      {mode === 'elige' && (
        <div className="space-y-3">
          <button onClick={() => file.current?.click()} className="w-full rounded-2xl p-4 flex items-center gap-3 text-left ring-1 ring-[#7C7CFF66]" style={{ background: `${AC}1c` }}>
            <span className="w-12 h-12 rounded-2xl flex items-center justify-center text-white" style={{ background: `linear-gradient(135deg, ${AC}, ${AC2})` }}><Camera size={22} /></span>
            <span className="flex-1"><span className="block font-extrabold">Leer mi desprendible con foto</span><span className="block text-[12px] text-slate-400">Kai lo lee en tu celular · la foto no se guarda</span></span>
            <Sparkles size={18} style={{ color: LT }} />
          </button>
          <p className="text-center text-[12px] text-slate-500">o escribe lo que te llegó</p>
          <MoneyInput value={net} onChange={setNet} prefix ariaLabel="Neto que te pagaron" className="w-full h-14 px-4 rounded-2xl bg-surface border border-black/[0.06] [html:not(.light)_&]:border-white/10 text-white text-xl font-bold outline-none focus:border-[#7C7CFF]" />
          <button disabled={!net} onClick={() => setMode('revisa')} className="w-full h-13 py-3.5 rounded-2xl font-extrabold bg-white/[0.08] disabled:opacity-40">Comparar</button>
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

// ── Pestaña: Prestaciones ────────────────────────────────────────────
function Benefits({ p, ben, bd, payDate, avgSal, avgComm }: { p: PayrollProfile; ben: ReturnType<typeof computeBenefits>; bd: Breakdown; payDate: Date; avgSal: number; avgComm: number }) {
  const [sim, setSim] = useState(false);
  if (!ben.applies) {
    return (
      <div className="space-y-3 mt-4">
        <Card className="p-5">
          <p className="text-[17px] font-extrabold">{p.contract === 'servicios' ? 'Tus aportes como independiente' : 'Sin prestaciones en este contrato'}</p>
          <p className="text-[13.5px] text-slate-300 mt-2 leading-snug">{p.contract === 'servicios' ? `Pagas salud, pensión y ARL sobre ${formatCOP(bd.ibc)} (40 % del contrato). Este mes: ${formatCOP(bd.deductions)}.` : p.salary >= 13 * paramsFor(payDate).smmlv ? 'El salario integral ya incluye las prestaciones (excepto vacaciones).' : 'En la etapa lectiva el aprendiz recibe apoyo de sostenimiento, sin prima ni cesantías.'}</p>
        </Card>
        {p.contract === 'servicios' && <Note tone="warn">Si cumples horario, recibes órdenes y usas herramientas de la empresa, podría ser un contrato laboral disfrazado ("contrato realidad"). La empresa debe probar que no hay subordinación.</Note>}
      </div>
    );
  }
  const plus = ben.prima - ben.primaNoCommission;
  return (
    <div className="space-y-3 mt-4">
      <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-[24px] p-5" style={{ background: '#2F6BFF', boxShadow: '0 18px 40px rgba(109,40,217,.35)' }}>
        <motion.span aria-hidden="true" className="absolute -right-10 -top-10 w-40 h-40 rounded-full border-[22px] border-white/10" animate={{ rotate: 360 }} transition={{ duration: 30, repeat: Infinity, ease: 'linear' }} />
        <div className="relative flex justify-between items-center"><p className="text-[13px] text-violet-200">Prima de {ben.primaDue.split(' ').pop()}</p><span className="text-[11.5px] font-extrabold px-2.5 py-1 rounded-full text-[#2A1800]" style={{ background: WA }}>antes del {ben.primaDue}</span></div>
        <Money value={ben.prima} className="relative block text-[36px] font-extrabold mt-1" />
        <p className="relative text-[12.5px] text-violet-200">{ben.primaDays} días del semestre · base {formatCOP(ben.base)}{p.commission === 'prestacional' ? ' (promedio con comisiones)' : ''}</p>
        {p.commission === 'prestacional' && plus > 0 && (
          <div className="relative grid grid-cols-2 gap-2 mt-4">
            <div className="rounded-xl p-2.5 bg-black/20"><p className="text-[11px] text-violet-300">Sin comisiones</p><p className="tabular-nums font-extrabold">{formatCOP(ben.primaNoCommission)}</p></div>
            <div className="rounded-xl p-2.5" style={{ background: `${LI}2e` }}><p className="text-[11px]" style={{ color: LT }}>Tus comisiones suman</p><p className="tabular-nums font-extrabold" style={{ color: LT }}>+{formatCOP(plus)}</p></div>
          </div>
        )}
      </motion.section>
      <div className="grid grid-cols-2 gap-2.5">
        {[
          { t: 'Cesantías', v: formatCOP(ben.cesantias), s: 'Al fondo antes del 14 feb', c: '#38BDF8' },
          { t: 'Intereses 12 %', v: formatCOP(ben.intereses), s: 'A ti antes del 31 ene', c: OK },
          { t: 'Vacaciones', v: `${ben.vacDays.toLocaleString('es-CO')} días`, s: `≈ ${formatCOP(ben.vacaciones)} si no has salido a vacaciones`, c: '#F472B6' },
          { t: 'Aportes', v: formatCOP(bd.deductions - (bd.lines.find(l => l.key === 'otros')?.value ? -bd.lines.find(l => l.key === 'otros')!.value : 0)), s: 'Salud y pensión este mes', c: AC2 },
        ].map((x, i) => (
          <Card key={x.t} className="p-3.5" delay={0.08 + i * 0.06}>
            <span className="block w-2 h-2 rounded-full" style={{ background: x.c, boxShadow: `0 0 10px ${x.c}` }} />
            <p className="text-[12px] text-slate-400 mt-2">{x.t}</p><p className="tabular-nums text-[17px] font-extrabold">{x.v}</p><p className="text-[11px] text-slate-500 mt-0.5">{x.s}</p>
          </Card>
        ))}
      </div>
      <button onClick={() => setSim(true)} className="w-full rounded-[24px] p-4 flex items-center gap-3 text-left bg-surface shadow-[0_6px_20px_rgba(16,24,40,0.06)]">
        <span className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ background: `${BAD}22`, color: BAD }}><LogOut size={19} /></span>
        <span className="flex-1"><span className="block font-bold">¿Y si me voy hoy?</span><span className="block text-[12px] text-slate-400">Simula tu liquidación</span></span><ChevronRight size={18} />
      </button>
      <p className="text-[11.5px] text-slate-500 px-1">Prima, cesantías e intereses calculados al {payDate.getDate()} de {MONTHS_L[payDate.getMonth()]}. Cálculos con días de 30 (año de 360) y tu promedio salarial del año: {formatCOP(avgSal)}. Valores aproximados; tu empresa puede tener pactos distintos.</p>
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
function Simulate({ p, input, rec, payDate, base }: { p: PayrollProfile; input: MonthInput; rec: MonthRecord; payDate: Date; base: Breakdown }) {
  const [n, setN] = useState([0, 0, 0, 0]);
  const hoursPerDay = 7; // jornada de 42 h repartida en 6 días
  const sim: MonthInput = { ...input, sundayHours: input.sundayHours + n[0] * hoursPerDay, extraDayHours: input.extraDayHours + n[1], nightHours: input.nightHours + n[2], extraNightHours: input.extraNightHours + n[3] };
  const bd = computeMonth(p, sim, payDate);
  const diff = bd.net - base.net;
  const pct = Math.round(sundayRate(payDate) * 100);
  const rows: { emoji: string; bg: string; label: string; sub: string; max: number }[] = [
    { emoji: '☀️', bg: '#FFF4CC', label: 'Domingos o festivos', sub: `Cada día suma ${hoursPerDay} h con recargo del ${pct} %`, max: 5 },
    { emoji: '⏱️', bg: '#DCE6FF', label: 'Horas extra de día', sub: 'Cada hora vale 25 % más', max: 48 },
    { emoji: '🌙', bg: '#EDE7FF', label: 'Horas de noche', sub: 'Recargo del 35 % (7 p. m. a 6 a. m.)', max: 200 },
    { emoji: '🌃', bg: '#FFE4E4', label: 'Horas extra de noche', sub: 'Cada hora vale 75 % más', max: 48 },
  ];
  const step = (i: number, d: number) => { haptic('light'); setN(a => a.map((v, k) => (k === i ? Math.max(0, Math.min(rows[k].max, v + d)) : v))); };
  const use = () => { saveMonth({ ...rec, input: sim }); haptic('success'); setN([0, 0, 0, 0]); notify({ title: 'Listo, lo sumé a tu mes', message: `Tu pago de ${MONTHS_L[payDate.getMonth()]} quedó con esos extras.`, type: 'success' }); };
  return (
    <div className="space-y-3 mt-4">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-[28px] bg-[#2F6BFF] text-[#FFFFFF] px-[18px] py-4">
        <span aria-hidden="true" className="absolute -right-10 -top-10 w-[150px] h-[150px] rounded-full bg-[#FFFFFF]/10" />
        <p className="text-[13px] text-[#FFFFFF]/85">¿Y si este mes…? Te llegaría</p>
        <Money value={bd.net} className="v3-head block text-[34px] font-semibold tracking-tight leading-tight" />
        <span className={`inline-flex mt-1.5 h-[26px] px-2.5 rounded-full text-[12px] font-bold items-center text-[#111216] ${diff >= 0 ? 'bg-[#C6F432]' : 'bg-[#FFFFFF]'}`}>
          {diff === 0 ? 'Sin extras: tu pago normal' : `${diff > 0 ? '+' : '−'}${formatCOP(Math.abs(diff))} por lo que agregaste`}
        </span>
      </motion.div>
      {rows.map((r, i) => (
        <Card key={r.label} className="h-[76px] px-3.5 flex items-center gap-3" delay={0.04 * i}>
          <span className="w-[42px] h-[42px] rounded-[14px] flex items-center justify-center text-[19px] shrink-0" style={{ background: r.bg }} aria-hidden="true">{r.emoji}</span>
          <span className="flex-1 min-w-0"><span className="block text-[14px] font-bold text-white">{r.label}</span><span className="block text-[11.5px] text-slate-400 leading-tight">{r.sub}</span></span>
          <button type="button" onClick={() => step(i, -1)} aria-label={`Quitar uno de ${r.label}`} className="w-[38px] h-[38px] rounded-full bg-black/[0.05] [html:not(.light)_&]:bg-white/[0.08] text-white text-xl font-semibold">−</button>
          <span className="v3-head w-7 text-center text-[19px] font-semibold text-white tabular-nums" aria-live="polite">{n[i]}</span>
          <button type="button" onClick={() => step(i, 1)} aria-label={`Sumar uno a ${r.label}`} className="w-[38px] h-[38px] rounded-full bg-[#111216] text-[#C6F432] text-xl font-semibold">+</button>
        </Card>
      ))}
      {(n[1] + n[3]) > 12 && <Note tone="warn">La ley permite máximo 2 horas extra al día y 12 a la semana (Ley 2466 de 2025).</Note>}
      <div className="flex gap-2 pt-1">
        <button type="button" onClick={() => setN([0, 0, 0, 0])} className="h-[54px] px-5 rounded-full bg-surface text-white font-semibold">Limpiar</button>
        <button type="button" disabled={!n.some(Boolean)} onClick={use} className="flex-1 h-[54px] rounded-full bg-[#111216] text-[#FFFFFF] font-semibold disabled:opacity-40">Usar en mi pago de {MONTHS_L[payDate.getMonth()]}</button>
      </div>
    </div>
  );
}

// ── Derechos de ley (V3 ronda 2) ─────────────────────────────────────
const MARKS_KEY = 'mf_payroll_rights';
const readMarks = (): Record<string, 'ok' | 'no'> => { try { return JSON.parse(localStorage.getItem(MARKS_KEY) || '{}'); } catch { return {}; } };
const iso = (d: Date) => d.toLocaleDateString('en-CA');
const longDate = (d: Date) => `${d.getDate()} de ${MONTHS_L[d.getMonth()]}`;

interface Right { id: string; emoji: string; bg: string; name: string; law: string; dates: [number, number][]; what: string }

/** Tus pagos de ley: cuándo llegan, si ya llegaron y qué hacer si no. Es una guía, no asesoría legal. */
function Rights({ p, payDate, ben }: { p: PayrollProfile; payDate: Date; ben: ReturnType<typeof computeBenefits> }) {
  const [marks, setMarks] = useState(readMarks);
  const [open, setOpen] = useState<string | null>(null);
  const now = new Date(); const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const { smmlv } = paramsFor(now);
  const start = new Date(p.startDate + 'T00:00:00');
  const mark = (k: string, v: 'ok' | 'no') => { const m = { ...marks, [k]: v }; setMarks(m); try { localStorage.setItem(MARKS_KEY, JSON.stringify(m)); } catch { /* sin espacio */ } haptic('light'); };
  if (!ben.applies) return <div className="mt-4"><Note>Con tu tipo de contrato no aplican prima, cesantías ni vacaciones. Abajo ves lo que sí te corresponde.</Note></div>;

  const periodic: Right[] = [
    { id: 'prima', emoji: '🎁', bg: '#FFF4CC', name: 'Prima de servicios', law: 'art. 306 del Código Sustantivo del Trabajo', dates: [[5, 30], [11, 20]], what: 'pagarse' },
    { id: 'intereses', emoji: '💵', bg: '#ECF9C6', name: 'Intereses de cesantías', law: 'Ley 52 de 1975 (12 % al año)', dates: [[0, 31]], what: 'pagarse a ti' },
    { id: 'cesantias', emoji: '🏦', bg: '#DCE6FF', name: 'Cesantías', law: 'Ley 50 de 1990, art. 99', dates: [[1, 14]], what: 'consignarse en tu fondo' },
    ...(p.salary <= 2 * smmlv ? [{ id: 'dotacion', emoji: '👕', bg: '#FFE4D2', name: 'Dotación', law: 'art. 230 del Código Sustantivo del Trabajo (si ganas hasta 2 salarios mínimos)', dates: [[3, 30], [7, 31], [11, 20]] as [number, number][], what: 'entregarse' }] : []),
  ];
  const rows = periodic.map(r => {
    const all = [-1, 0, 1].flatMap(dy => r.dates.map(([m, d]) => new Date(now.getFullYear() + dy, m, d))).filter(d => d >= start).sort((a, b) => a.getTime() - b.getTime());
    const last = [...all].reverse().find(d => d <= today0);
    const next = all.find(d => d > today0);
    const key = last ? `${r.id}-${iso(last)}` : '';
    const recent = last && (today0.getTime() - last.getTime()) / 86400000 <= 60;
    const m = key ? marks[key] : undefined;
    const state: 'ok' | 'ask' | 'no' | 'wait' = recent ? (m === 'ok' ? 'ok' : m === 'no' ? 'no' : 'ask') : 'wait';
    const when = state === 'wait' ? (next ? `Próxima: antes del ${longDate(next)}` : '') : `Debía ${r.what} el ${longDate(last!)}`;
    const name = localStorage.getItem('miFinanzasUserName');
    const claim = last ? `Hola, quería consultar por ${r.id === 'cesantias' ? 'mis cesantías' : r.id === 'dotacion' ? 'mi dotación' : `mi ${r.name.toLowerCase()}`}, que según la ley (${r.law}) debía ${r.what} a más tardar el ${longDate(last)} de ${last.getFullYear()}. Todavía no ${r.id === 'dotacion' ? 'la he recibido' : 'me aparece'}. ¿Me ayudan a revisarlo, por favor? Gracias${name ? `, ${name}` : ''}.` : '';
    return { ...r, key, state, when, claim };
  });
  const okCount = rows.filter(r => r.state === 'ok' || r.state === 'wait').length;
  const vacDays = Math.floor((days360(start, today0) / 360) * 15);
  const sun = Math.round(sundayRate(payDate) * 100);
  const BADGE = { ok: ['Al día', 'bg-[#ECF9C6] text-[#3F5A00]'], wait: ['Pendiente', 'bg-[#DCE6FF] text-[#1E40AF]'], ask: ['¿Te llegó?', 'bg-[#FFF4CC] text-[#92400E]'], no: ['Reclamar', 'bg-[#FFE4D2] text-[#C2410C]'] } as const;
  const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); notify({ title: 'Mensaje copiado', message: 'Pégalo en el correo o chat de talento humano.', type: 'success', log: false }); } catch { /* sin portapapeles */ } };

  return (
    <div className="space-y-2.5 mt-4">
      <div className="theme-dark rounded-[26px] bg-[#111216] text-[#FFFFFF] px-4 py-3.5 flex items-center gap-3.5">
        <span className="w-[58px] h-[58px] rounded-full flex items-center justify-center shrink-0" style={{ background: `conic-gradient(#C6F432 0 ${(okCount / rows.length) * 100}%, #FF8A3D ${(okCount / rows.length) * 100}% 100%)` }}>
          <span className="w-[44px] h-[44px] rounded-full bg-[#111216] v3-head text-[15px] font-semibold flex items-center justify-center">{okCount}/{rows.length}</span>
        </span>
        <span><span className="v3-head block text-[17px] font-semibold">Tus pagos de ley</span><span className="block text-[12.5px] text-[#A1A6B4]">{okCount === rows.length ? 'Todo al día' : `Revisa ${rows.length - okCount}: toca para ver qué hacer`}</span></span>
      </div>
      {rows.map(r => (
        <Card key={r.id} className="overflow-hidden">
          <button type="button" onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id} className="w-full min-h-[60px] px-3.5 py-2 flex items-center gap-3 text-left">
            <span className="w-10 h-10 rounded-[13px] flex items-center justify-center text-[18px] shrink-0" style={{ background: r.bg }} aria-hidden="true">{r.emoji}</span>
            <span className="flex-1 min-w-0"><span className="block text-[14px] font-bold text-white">{r.name}</span><span className="block text-[11.5px] text-slate-400">{r.when}</span></span>
            <span className={`h-[26px] px-2.5 rounded-full text-[11.5px] font-bold flex items-center shrink-0 ${BADGE[r.state][1]}`}>{BADGE[r.state][0]}</span>
          </button>
          {(open === r.id || r.state === 'ask') && (
            <div className="px-3.5 pb-3.5 pl-[66px]">
              <p className="text-[12.5px] leading-[18px] text-slate-400"><b className="text-white">Qué dice la ley:</b> {r.law}.</p>
              {r.state === 'ask' && (
                <div className="flex gap-2 mt-2.5">
                  <button type="button" onClick={() => mark(r.key, 'ok')} className="h-9 px-3.5 rounded-full bg-[#111216] text-[#FFFFFF] text-[12.5px] font-semibold">Sí, me llegó</button>
                  <button type="button" onClick={() => { mark(r.key, 'no'); setOpen(r.id); }} className="h-9 px-3.5 rounded-full bg-black/[0.05] [html:not(.light)_&]:bg-white/[0.08] text-white text-[12.5px] font-semibold">No me ha llegado</button>
                </div>
              )}
              {r.state === 'no' && (
                <>
                  <div className="mt-2.5 rounded-[16px] bg-black/[0.04] [html:not(.light)_&]:bg-white/[0.05] p-3 text-[12.5px] leading-[18px] text-white">{r.claim}</div>
                  <div className="flex flex-wrap gap-2 mt-2">
                    <button type="button" onClick={() => copy(r.claim)} className="h-9 px-3.5 rounded-full bg-[#111216] text-[#FFFFFF] text-[12.5px] font-semibold flex items-center gap-1.5"><Copy size={14} /> Copiar mensaje</button>
                    <button type="button" onClick={() => mark(r.key, 'ok')} className="h-9 px-3.5 rounded-full bg-black/[0.05] [html:not(.light)_&]:bg-white/[0.08] text-white text-[12.5px] font-semibold">Ya me pagaron</button>
                  </div>
                  <p className="mt-2 text-[11.5px] leading-[16px] text-slate-400">Primero envíalo a talento humano. Si no te responden, puedes poner una queja gratis ante el Ministerio del Trabajo.</p>
                </>
              )}
            </div>
          )}
        </Card>
      ))}
      <Card className="px-3.5 py-3 flex items-center gap-3">
        <span className="w-10 h-10 rounded-[13px] bg-[#EDE7FF] flex items-center justify-center text-[18px] shrink-0" aria-hidden="true">🌴</span>
        <span className="flex-1 min-w-0"><span className="block text-[14px] font-bold text-white">Vacaciones</span><span className="block text-[11.5px] text-slate-400">15 días hábiles por año (art. 186). Desde que entraste llevas unos {vacDays}, sin restar las que ya tomaste.</span></span>
      </Card>
      <Card className="px-3.5 py-3 flex items-center gap-3">
        <span className="w-10 h-10 rounded-[13px] bg-[#FFE4E4] flex items-center justify-center text-[18px] shrink-0" aria-hidden="true">☀️</span>
        <span className="flex-1 min-w-0"><span className="block text-[14px] font-bold text-white">Domingos, festivos y noches</span><span className="block text-[11.5px] text-slate-400">Domingo o festivo al {sun} % (Ley 2466 de 2025). La noche empieza a las 7 p. m. y tiene recargo del 35 %.</span></span>
      </Card>
      <p className="flex gap-1.5 items-start text-[11px] leading-[15px] text-slate-400 px-1 pt-1"><Scale size={13} className="shrink-0 mt-px" /> Es una guía con la ley colombiana. Para un caso difícil, consulta un abogado laboral o el Ministerio del Trabajo.</p>
    </div>
  );
}

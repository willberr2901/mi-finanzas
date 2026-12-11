/**
 * ════════════════════════════════════════════════════════════════════
 * 🧮 MOTOR DE NÓMINA · COLOMBIA (valores por año)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: Calcula el pago de un trabajador según su contrato y las reglas
 *           vigentes en la fecha (cada valor tiene fecha de vigencia).
 * Dónde se ve: Mi nómina (próximo pago, prestaciones, liquidación).
 * Fuentes: Decretos 1469/1470 de 2025 (SMMLV y auxilio), Res. DIAN 000238/2025 (UVT),
 *          Ley 2466 de 2025 (dominical 80/90/100 %, nocturno desde 7 p. m.),
 *          Ley 2101 de 2021 (42 h desde 15-jul-2026), CST arts. 64, 65, 127, 128, 186, 249, 306,
 *          Ley 1393 de 2010 (regla del 40 %), art. 383 E.T. (retención).
 * Año nuevo: agrega sus valores oficiales en PARAMS_BY_YEAR; mientras no estén,
 *             la app usa los del último año y Mi nómina muestra un aviso.
 * Si lo cambias: actualiza también src/__tests__/nomina.test.ts.
 * ════════════════════════════════════════════════════════════════════
 */

export type Contract = 'indefinido' | 'fijo' | 'obra' | 'aprendiz' | 'servicios';
export type CommissionKind = 'no' | 'prestacional' | 'no_prestacional';

export interface PayrollProfile {
  contract: Contract;
  salary: number;            // básico mensual (o valor mensual del contrato si es prestación de servicios)
  role: string;              // cargo (texto libre o plantilla)
  commission: CommissionKind;
  commissionPct?: number;    // % sobre ventas (opcional, para la calculadora)
  payFreq: 'mensual' | 'quincenal';
  payDay: number;            // día del mes en que llega el pago (o el último de la quincena)
  startDate: string;         // ingreso a la empresa (aaaa-mm-dd)
  endDate?: string;          // fin del contrato a término fijo
  apprenticeStage?: 'lectiva' | 'productiva';
}

/** Novedades de un mes (lo que varía). */
export interface MonthInput {
  commission: number;        // comisión del mes
  sundayHours: number;       // horas en domingo o festivo
  nightHours: number;        // horas con recargo nocturno (7 p. m. – 6 a. m.)
  extraDayHours: number;     // horas extra diurnas
  extraNightHours: number;   // horas extra nocturnas
  bonusNoSalarial: number;   // bonos no salariales pactados por escrito (art. 128 CST)
  otherDeductions: number;   // libranzas, cooperativa, embargos…
}
export const EMPTY_INPUT: MonthInput = { commission: 0, sundayHours: 0, nightHours: 0, extraDayHours: 0, extraNightHours: 0, bonusNoSalarial: 0, otherDeductions: 0 };

export interface Line { key: string; label: string; value: number; rule: string; kind: 'dev' | 'ded' | 'info' }
export interface Breakdown {
  lines: Line[];
  gross: number;      // total devengado
  salarial: number;   // devengado que es salario (base de prestaciones)
  ibc: number;        // base de aportes
  deductions: number;
  net: number;
  hourValue: number;
  transport: number;
  employer: number;   // lo que además paga la empresa (aprox.)
}

// ── Parámetros con fecha de vigencia ─────────────────────────────────
export interface PayrollParams { smmlv: number; transport: number; uvt: number }
export const PARAMS_2026: PayrollParams = { smmlv: 1750905, transport: 249095, uvt: 52374 };

/**
 * Valores oficiales por año. Cuando salga el decreto de un año nuevo, agrega
 * aquí su línea (salario mínimo, auxilio de transporte y UVT de la DIAN) con su fuente.
 * Nunca pongas valores de propuestas o proyectos: solo los que ya son oficiales.
 */
export const PARAMS_BY_YEAR: Record<number, PayrollParams> = {
  2026: PARAMS_2026,  // Decretos 1469/1470 de 2025 · Res. DIAN 000238 de 2025
};
const KNOWN_YEARS = Object.keys(PARAMS_BY_YEAR).map(Number).sort((a, b) => a - b);
export const LATEST_PARAMS_YEAR = KNOWN_YEARS[KNOWN_YEARS.length - 1];

export interface ParamsInfo {
  params: PayrollParams;
  year: number;        // año de la fecha pedida
  usingYear: number;   // año cuyos valores se usan
  pending: boolean;    // true si es un año nuevo y todavía no tenemos sus valores oficiales
}

/** Qué valores aplican en la fecha `d` y si son los oficiales de ese año. */
export function paramsInfo(d: Date): ParamsInfo {
  const year = d.getFullYear();
  if (PARAMS_BY_YEAR[year]) return { params: PARAMS_BY_YEAR[year], year, usingYear: year, pending: false };
  // Año anterior al primero que conocemos: se usa el primero (como antes).
  if (year < KNOWN_YEARS[0]) return { params: PARAMS_BY_YEAR[KNOWN_YEARS[0]], year, usingYear: KNOWN_YEARS[0], pending: false };
  // Año nuevo sin decreto todavía: se usa el último año conocido y se avisa.
  return { params: PARAMS_BY_YEAR[LATEST_PARAMS_YEAR], year, usingYear: LATEST_PARAMS_YEAR, pending: true };
}
export const paramsFor = (d: Date): PayrollParams => paramsInfo(d).params;

/** Horas al mes para el valor hora: (horas semanales ÷ 6) × 30. */
export function hoursDivisor(d: Date): number {
  const t = d.getTime();
  if (t >= Date.UTC(2026, 6, 15)) return 210;   // 42 h (Ley 2101)
  if (t >= Date.UTC(2025, 6, 15)) return 220;   // 44 h
  return 230;                                   // 46 h
}
/** Recargo dominical y festivo (Ley 2466, art. 14). */
export function sundayRate(d: Date): number {
  const t = d.getTime();
  if (t >= Date.UTC(2027, 6, 1)) return 1.0;
  if (t >= Date.UTC(2026, 6, 1)) return 0.9;
  if (t >= Date.UTC(2025, 6, 1)) return 0.8;
  return 0.75;
}
export const NIGHT_RATE = 0.35, EXTRA_DAY = 1.25, EXTRA_NIGHT = 1.75;

/** Fondo de Solidaridad Pensional según IBC en salarios mínimos. */
export function fspRate(ibc: number, smmlv: number): number {
  const n = ibc / smmlv;
  if (n < 4) return 0;
  if (n < 16) return 0.01;
  if (n < 17) return 0.012;
  if (n < 18) return 0.014;
  if (n < 19) return 0.016;
  if (n < 20) return 0.018;
  return 0.02;
}

/** Retención en la fuente, procedimiento 1 (art. 383 E.T.), simplificada: renta exenta 25 % con tope de 790 UVT al año. */
export function withholding(baseAfterSS: number, uvt: number): number {
  const exempt = Math.min(baseAfterSS * 0.25, (790 / 12) * uvt);
  const b = (baseAfterSS - exempt) / uvt;
  let u = 0;
  if (b <= 95) u = 0;
  else if (b <= 150) u = (b - 95) * 0.19;
  else if (b <= 360) u = (b - 150) * 0.28 + 10;
  else if (b <= 640) u = (b - 360) * 0.33 + 69;
  else if (b <= 945) u = (b - 640) * 0.35 + 162;
  else if (b <= 2300) u = (b - 945) * 0.37 + 268;
  else u = (b - 2300) * 0.39 + 770;
  return Math.round((u * uvt) / 1000) * 1000;
}

const r = Math.round;

/** Calcula el pago de un mes. `d` es la fecha del pago (define qué reglas aplican). */
export function computeMonth(p: PayrollProfile, m: MonthInput, d: Date): Breakdown {
  const { smmlv, transport: AUX, uvt } = paramsFor(d);
  const lines: Line[] = [];
  const dev = (key: string, label: string, value: number, rule: string) => { if (value) lines.push({ key, label, value: r(value), rule, kind: 'dev' }); };
  const ded = (key: string, label: string, value: number, rule: string) => { if (value) lines.push({ key, label, value: -r(value), rule, kind: 'ded' }); };

  // Prestación de servicios: no es salario; la persona paga su seguridad social sobre el 40 %.
  if (p.contract === 'servicios') {
    const total = p.salary + m.commission;
    dev('honorarios', 'Honorarios del contrato', p.salary, 'Valor pactado');
    dev('comision', 'Comisión', m.commission, 'Según ventas');
    const ibc = Math.min(Math.max(total * 0.4, smmlv), 25 * smmlv);
    ded('salud', 'Salud (pagas tú) 12,5 %', ibc * 0.125, 'IBC = 40 % del contrato');
    ded('pension', 'Pensión (pagas tú) 16 %', ibc * 0.16, 'IBC = 40 % del contrato');
    ded('arl', 'ARL riesgo I 0,522 %', ibc * 0.00522, 'Independiente');
    ded('otros', 'Otros descuentos', m.otherDeductions, 'Libranzas u otros');
    const deductions = -lines.filter(l => l.kind === 'ded').reduce((a, l) => a + l.value, 0);
    return { lines, gross: r(total), salarial: 0, ibc: r(ibc), deductions, net: r(total - deductions), hourValue: 0, transport: 0, employer: 0 };
  }

  // Aprendiz SENA (Ley 2466, art. 21): apoyo de sostenimiento.
  if (p.contract === 'aprendiz') {
    const productive = p.apprenticeStage !== 'lectiva';
    const apoyo = smmlv * (productive ? 1 : 0.75);
    dev('apoyo', `Apoyo de sostenimiento ${productive ? '100' : '75'} %`, apoyo, productive ? 'Etapa productiva' : 'Etapa lectiva');
    if (productive) dev('auxilio', 'Auxilio de transporte', AUX, 'Gana hasta 2 SMMLV');
    if (productive) { ded('salud', 'Salud 4 %', apoyo * 0.04, 'Seguridad social plena en etapa productiva'); ded('pension', 'Pensión 4 %', apoyo * 0.04, 'Etapa productiva'); }
    ded('otros', 'Otros descuentos', m.otherDeductions, 'Libranzas u otros');
    const gross = lines.filter(l => l.kind === 'dev').reduce((a, l) => a + l.value, 0);
    const deductions = -lines.filter(l => l.kind === 'ded').reduce((a, l) => a + l.value, 0);
    return { lines, gross, salarial: r(apoyo), ibc: r(apoyo), deductions, net: gross - deductions, hourValue: 0, transport: productive ? AUX : 0, employer: r(apoyo * (productive ? 0.205 : 0.085)) };
  }

  // Contrato laboral
  const integral = p.salary >= 13 * smmlv;
  const H = p.salary / hoursDivisor(d);
  const sr = sundayRate(d);
  dev('basico', integral ? 'Salario integral' : 'Salario básico', p.salary, 'Pactado en el contrato');
  const commSalarial = p.commission === 'no_prestacional' ? 0 : m.commission;
  const commNo = p.commission === 'no_prestacional' ? m.commission : 0;
  dev('comision', 'Comisiones', commSalarial, 'Son salario (art. 127 CST)');
  dev('dominical', `Domingos y festivos ${Math.round(sr * 100)} %`, m.sundayHours * H * sr, `${m.sundayHours} h × hora × ${Math.round(sr * 100)} %`);
  dev('nocturno', 'Recargo nocturno 35 %', m.nightHours * H * NIGHT_RATE, `${m.nightHours} h desde las 7 p. m.`);
  dev('extra_d', 'Horas extra diurnas 25 %', m.extraDayHours * H * EXTRA_DAY, `${m.extraDayHours} h × 125 %`);
  dev('extra_n', 'Horas extra nocturnas 75 %', m.extraNightHours * H * EXTRA_NIGHT, `${m.extraNightHours} h × 175 %`);
  const salarial = lines.filter(l => l.kind === 'dev').reduce((a, l) => a + l.value, 0);
  dev('no_salarial', 'Bonos no salariales', m.bonusNoSalarial + commNo, 'Pactados (art. 128 CST)');
  const noSal = r(m.bonusNoSalarial + commNo);
  const transport = !integral && salarial <= 2 * smmlv ? AUX : 0;
  dev('auxilio', 'Auxilio de transporte', transport, 'Gana hasta 2 SMMLV');

  // Base de aportes: salario (+ exceso de lo no salarial sobre el 40 %), mínimo 1 y máximo 25 SMMLV.
  const excess = Math.max(0, noSal - 0.4 * (salarial + noSal));
  let ibc = (integral ? salarial * 0.7 : salarial) + excess;
  ibc = Math.min(Math.max(ibc, smmlv), 25 * smmlv);
  ded('salud', 'Salud 4 %', ibc * 0.04, 'Sobre la base de aportes');
  ded('pension', 'Pensión 4 %', ibc * 0.04, 'Sobre la base de aportes');
  const fsp = fspRate(ibc, smmlv);
  ded('fsp', `Fondo de solidaridad ${(fsp * 100).toLocaleString('es-CO')} %`, ibc * fsp, 'Si ganas 4 SMMLV o más');
  const ss = r(ibc * 0.04) * 2 + r(ibc * fsp);
  ded('retencion', 'Retención en la fuente', withholding(salarial + noSal - ss, uvt), 'Art. 383 E.T. (procedimiento 1)');
  ded('otros', 'Otros descuentos', m.otherDeductions, 'Libranzas, cooperativa, embargos');

  const gross = lines.filter(l => l.kind === 'dev').reduce((a, l) => a + l.value, 0);
  const deductions = -lines.filter(l => l.kind === 'ded').reduce((a, l) => a + l.value, 0);
  // Empresa: pensión 12 %, ARL I 0,522 %, caja 4 % (+ salud 8,5 %, SENA 2 % e ICBF 3 % si gana 10 SMMLV o más)
  const employer = r(ibc * (0.12 + 0.00522 + 0.04 + (salarial >= 10 * smmlv ? 0.135 : 0)));
  return { lines, gross, salarial: r(salarial), ibc: r(ibc), deductions, net: gross - deductions, hourValue: r(H), transport, employer };
}

// ── Fechas en días de 30 (año comercial de 360 días, como se liquida en Colombia) ──
export function days360(from: Date, to: Date): number {
  const d1 = Math.min(from.getDate(), 30), d2 = Math.min(to.getDate(), 30);
  return Math.max(0, (to.getFullYear() - from.getFullYear()) * 360 + (to.getMonth() - from.getMonth()) * 30 + (d2 - d1) + 1);
}
const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const later = (a: Date, b: Date) => (a > b ? a : b);

export interface Benefits {
  primaDays: number; prima: number; primaNoCommission: number; primaDue: string;
  cesDays: number; cesantias: number; intereses: number;
  vacDays: number; vacaciones: number;
  base: number;      // promedio salarial mensual usado (con auxilio)
  applies: boolean;  // prestación de servicios, integral y aprendiz lectiva no generan prestaciones
}

/**
 * Prestaciones acumuladas a la fecha `d`.
 * `avgSalarial` = promedio mensual de lo salarial (básico + comisiones prestacionales + recargos);
 * `avgCommission` = parte de ese promedio que son comisiones (para mostrar cuánto suman).
 */
export function computeBenefits(p: PayrollProfile, avgSalarial: number, avgCommission: number, d: Date): Benefits {
  const { smmlv, transport: AUX } = paramsFor(d);
  const integral = p.salary >= 13 * smmlv;
  const applies = !(p.contract === 'servicios' || integral || (p.contract === 'aprendiz' && p.apprenticeStage === 'lectiva'));
  const start = parse(p.startDate);
  const semStart = new Date(d.getFullYear(), d.getMonth() < 6 ? 0 : 6, 1);
  const yearStart = new Date(d.getFullYear(), 0, 1);
  const primaDays = Math.min(180, days360(later(start, semStart), d));
  const cesDays = Math.min(360, days360(later(start, yearStart), d));
  const aux = avgSalarial <= 2 * smmlv ? AUX : 0;
  const base = avgSalarial + aux;
  const baseNoComm = avgSalarial - (p.commission === 'prestacional' ? avgCommission : 0) + aux;
  const prima = applies ? r((base * primaDays) / 360) : 0;
  const primaNoCommission = applies ? r((baseNoComm * primaDays) / 360) : 0;
  const cesantias = applies ? r((base * cesDays) / 360) : 0;
  const intereses = applies ? r((cesantias * cesDays * 0.12) / 360) : 0;
  const vacDays = Math.round(((days360(start, d) * 15) / 360) * 100) / 100;
  const vacaciones = applies ? r((avgSalarial * days360(start, d)) / 720) : 0;  // sin descontar vacaciones ya disfrutadas
  const primaDue = d.getMonth() < 6 ? '30 de junio' : '20 de diciembre';
  return { primaDays, prima, primaNoCommission, primaDue, cesDays, cesantias, intereses, vacDays, vacaciones, base: r(base), applies };
}

export type ExitReason = 'renuncia' | 'despido' | 'fin';
/** Indemnización por despido sin justa causa (art. 64 CST). */
export function indemnity(p: PayrollProfile, reason: ExitReason, d: Date): number {
  if (reason !== 'despido' || p.contract === 'servicios' || p.contract === 'aprendiz') return 0;
  const { smmlv } = paramsFor(d);
  const daily = p.salary / 30;
  if (p.contract === 'fijo') {
    if (!p.endDate) return 0;
    return r(daily * days360(d, parse(p.endDate)));
  }
  if (p.contract === 'obra') return r(daily * 15);
  const years = days360(parse(p.startDate), d) / 360;
  const [first, extra] = p.salary < 10 * smmlv ? [30, 20] : [20, 15];
  return r(daily * (first + Math.max(0, years - 1) * extra));
}

/** Comisión proyectada: promedio de los últimos 3 meses con dato (y su rango). */
export function projectCommission(history: number[]): { avg: number; min: number; max: number } {
  const last = history.filter(v => v > 0).slice(-3);
  if (!last.length) return { avg: 0, min: 0, max: 0 };
  return { avg: r(last.reduce((a, v) => a + v, 0) / last.length), min: Math.min(...last), max: Math.max(...last) };
}

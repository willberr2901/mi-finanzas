import { describe, it, expect } from 'vitest';
import { computeMonth, computeBenefits, hoursDivisor, sundayRate, fspRate, withholding, days360, indemnity, projectCommission, EMPTY_INPUT, paramsInfo, PARAMS_BY_YEAR, LATEST_PARAMS_YEAR, type PayrollProfile } from '../services/payroll/payrollRules';

const base: PayrollProfile = { contract: 'indefinido', salary: 1900000, role: 'Asesor comercial', commission: 'prestacional', payFreq: 'mensual', payDay: 30, startDate: '2025-03-01' };
const dic = new Date(2026, 11, 30);

describe('Reglas con fecha de vigencia', () => {
  it('divisor de horas: 220 antes del 15 jul 2026 y 210 después', () => {
    expect(hoursDivisor(new Date(Date.UTC(2026, 6, 14)))).toBe(220);
    expect(hoursDivisor(new Date(Date.UTC(2026, 6, 15)))).toBe(210);
  });
  it('recargo dominical 80 → 90 → 100 %', () => {
    expect(sundayRate(new Date(Date.UTC(2026, 5, 30)))).toBe(0.8);
    expect(sundayRate(new Date(Date.UTC(2026, 6, 1)))).toBe(0.9);
    expect(sundayRate(new Date(Date.UTC(2027, 6, 1)))).toBe(1);
  });
});

describe('Pago del mes (contrato laboral)', () => {
  it('asesor con comisión prestacional y 2 domingos', () => {
    const b = computeMonth(base, { ...EMPTY_INPUT, commission: 1113333, sundayHours: 16 }, dic);
    expect(b.hourValue).toBe(9048);
    expect(b.salarial).toBe(1900000 + 1113333 + 130286);
    expect(b.transport).toBe(249095);
    expect(b.net).toBe(3141224);
  });
  it('sin auxilio si lo salarial pasa de 2 SMMLV', () => {
    const b = computeMonth({ ...base, salary: 3600000 }, EMPTY_INPUT, dic);
    expect(b.transport).toBe(0);
  });
  it('comisión no prestacional: no suma a la base mientras no pase del 40 %', () => {
    const b = computeMonth({ ...base, commission: 'no_prestacional' }, { ...EMPTY_INPUT, commission: 500000 }, dic);
    expect(b.ibc).toBe(1900000);
  });
  it('fondo de solidaridad desde 4 SMMLV', () => {
    expect(fspRate(1750905 * 3.9, 1750905)).toBe(0);
    expect(fspRate(1750905 * 4, 1750905)).toBe(0.01);
    expect(fspRate(1750905 * 21, 1750905)).toBe(0.02);
  });
  it('sin retención por debajo de 95 UVT y con retención en salarios altos', () => {
    expect(withholding(4000000, 52374)).toBe(0);
    expect(withholding(10000000 * 0.92, 52374)).toBeGreaterThan(0);
  });
  it('prestación de servicios: aportes propios sobre el 40 %', () => {
    const b = computeMonth({ ...base, contract: 'servicios', salary: 4000000 }, EMPTY_INPUT, dic);
    expect(b.ibc).toBe(1750905); // 40 % = 1,6 M → sube al mínimo
    expect(b.transport).toBe(0);
  });
  it('aprendiz en etapa lectiva recibe 75 % del mínimo', () => {
    const b = computeMonth({ ...base, contract: 'aprendiz', apprenticeStage: 'lectiva' }, EMPTY_INPUT, dic);
    expect(b.net).toBe(Math.round(1750905 * 0.75));
  });
});

describe('Prestaciones y liquidación', () => {
  it('días de 360', () => {
    expect(days360(new Date(2026, 0, 1), new Date(2026, 11, 30))).toBe(360);
    expect(days360(new Date(2026, 6, 1), new Date(2026, 11, 1))).toBe(151);
  });
  it('prima: las comisiones prestacionales suben la prima', () => {
    const b = computeBenefits(base, 3000000, 1000000, new Date(2026, 11, 30));
    expect(b.primaDays).toBe(180);
    expect(b.prima).toBe(Math.round((3000000 + 249095) / 2)); // con auxilio: el promedio no pasa de 2 SMMLV
    expect(b.prima - b.primaNoCommission).toBe(500000);
  });
  it('indemnización indefinido < 10 SMMLV: 30 días + 20 por año adicional', () => {
    const p = { ...base, startDate: '2024-01-01' };
    expect(indemnity(p, 'despido', new Date(2026, 11, 30))).toBe(Math.round((1900000 / 30) * (30 + 2 * 20)));
    expect(indemnity(p, 'renuncia', new Date(2026, 11, 30))).toBe(0);
  });
  it('proyección de comisión = promedio de los últimos 3 meses', () => {
    expect(projectCommission([620000, 840000, 980000, 1120000, 1240000])).toEqual({ avg: 1113333, min: 980000, max: 1240000 });
  });
});

import { parsePayslip } from '../services/payroll/payslipParser';
describe('Lectura de desprendible', () => {
  it('reconoce conceptos típicos', () => {
    const t = `COMPROBANTE DE NOMINA NOV 2026\nSalario básico   $1.900.000\nComisiones   1.240.000\nDominicales y festivos  130.286\nAux. transporte 249.095\nSalud 4%  -130.811\nPensión 4%  -130.811\nNETO A PAGAR  $3.257.759`;
    const r = parsePayslip(t);
    expect(r.values.basico).toBe(1900000);
    expect(r.values.comision).toBe(1240000);
    expect(r.values.auxilio).toBe(249095);
    expect(r.values.pension).toBe(130811);
    expect(r.values.neto).toBe(3257759);
  });
});

describe('Valores por año (salario mínimo, auxilio, UVT)', () => {
  it('2026 usa los valores oficiales de 2026', () => {
    const i = paramsInfo(new Date(2026, 11, 30));
    expect(i.pending).toBe(false);
    expect(i.params.smmlv).toBe(1750905);
    expect(i.usingYear).toBe(2026);
  });
  it('un año sin decreto usa el último conocido y queda marcado como pendiente', () => {
    const i = paramsInfo(new Date(LATEST_PARAMS_YEAR + 1, 0, 30));
    expect(i.pending).toBe(true);
    expect(i.usingYear).toBe(LATEST_PARAMS_YEAR);
    expect(i.params).toEqual(PARAMS_BY_YEAR[LATEST_PARAMS_YEAR]);
  });
  it('un año anterior al primero conocido no se marca como pendiente', () => {
    expect(paramsInfo(new Date(2025, 5, 30)).pending).toBe(false);
  });
  it('cada año conocido tiene valores completos y crecientes', () => {
    const years = Object.keys(PARAMS_BY_YEAR).map(Number).sort();
    for (const y of years) {
      const v = PARAMS_BY_YEAR[y];
      expect(v.smmlv).toBeGreaterThan(0); expect(v.transport).toBeGreaterThan(0); expect(v.uvt).toBeGreaterThan(0);
    }
    for (let k = 1; k < years.length; k++) expect(PARAMS_BY_YEAR[years[k]].smmlv).toBeGreaterThanOrEqual(PARAMS_BY_YEAR[years[k - 1]].smmlv);
  });
});

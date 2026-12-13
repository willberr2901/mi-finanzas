/**
 * ✅ CONTEO DE USO EN REPORTES: productos y gastos por periodo, sin mezclar con las visitas.
 */
import { describe, expect, test } from 'vitest';
import { usageCounts, fmtAvg } from '../services/usageReport';
import type { StatsReport } from '../services/statsService';

const days = Array.from({ length: 30 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
const row = (day: string, kind: string, n: number) => ({ day, kind, mode: 'app', n });
const base = (daily: StatsReport['daily'], totals: StatsReport['totals']): StatsReport => ({ today: '2026-12-30', totals, byPlatform: [], byRef: [], daily, households: 1 });

describe('Conteo de productos y gastos', () => {
  test('sin conteos: no hay datos y todo en cero', () => {
    const u = usageCounts(base([row('2026-12-30', 'active', 3)], { active: 3 }), days, 30);
    expect(u.hasData).toBe(false); expect(u.items).toBe(0); expect(u.items7).toHaveLength(7);
  });
  test('7 días suma solo la última semana; Todo usa los totales', () => {
    const daily = [row('2026-12-01', 'items', 50), row('2026-12-28', 'items', 6), row('2026-12-30', 'items', 4), row('2026-12-30', 'gastos', 2), row('2026-12-29', 'active', 2), row('2026-12-30', 'active', 3)];
    const d = base(daily, { items: 70, gastos: 2, active: 5 });
    const w = usageCounts(d, days, 7);
    expect(w.items).toBe(10); expect(w.gastos).toBe(2);
    expect(w.items7).toEqual([0, 0, 0, 0, 6, 0, 4]);
    expect(w.itemsPerActive).toBe(2); expect(w.gastosPerActive).toBeCloseTo(0.4);
    expect(usageCounts(d, days, 30).items).toBe(60);
    expect(usageCounts(d, days, 0).items).toBe(70);
  });
  test('promedios con coma', () => {
    expect(fmtAvg(7.96)).toBe('8'); expect(fmtAvg(0.4)).toBe('0,4'); expect(fmtAvg(3)).toBe('3'); expect(fmtAvg(12.6)).toBe('13');
  });
});

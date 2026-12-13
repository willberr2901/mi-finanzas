/**
 * ════════════════════════════════════════════════════════════════════
 * 🧮 CONTEO DE USO PARA REPORTES (solo administradora)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: con el reporte del servidor saca cuántos productos se
 *           agregaron al mercado y cuántos gastos se anotaron en el
 *           periodo elegido (7 d, 30 d o Todo), el promedio al día,
 *           las barritas de los últimos 7 días y el promedio por persona activa.
 * Solo cuenta cuántas veces: nunca qué ni cuánto dinero.
 * ════════════════════════════════════════════════════════════════════
 */
import type { StatsReport } from './statsService';

export interface UsageCounts {
  hasData: boolean;
  items: number; gastos: number;
  itemsPerDay: number; gastosPerDay: number;
  items7: number[]; gastos7: number[];       // últimos 7 días, el último es hoy
  itemsPerActive: number; gastosPerActive: number;
}

const sumKind = (data: StatsReport, kind: string, days: Set<string>) =>
  data.daily.filter(r => r.kind === kind && days.has(r.day)).reduce((s, r) => s + r.n, 0);

/** days: los días de la gráfica (ISO, del más viejo a hoy). period: 7, 30 o 0 (Todo). */
export const usageCounts = (data: StatsReport, days: string[], period: 7 | 30 | 0): UsageCounts => {
  const win = period ? days.slice(-period) : days;
  const set = new Set(win);
  const t = data.totals as Record<string, number | undefined>;
  const items = period ? sumKind(data, 'items', set) : (t.items ?? 0);
  const gastos = period ? sumKind(data, 'gastos', set) : (t.gastos ?? 0);
  const active = period ? sumKind(data, 'active', set) : (t.active ?? 0);
  const last7 = days.slice(-7);
  const per = (kind: string) => last7.map(d => data.daily.filter(r => r.kind === kind && r.day === d).reduce((s, r) => s + r.n, 0));
  const n = Math.max(1, win.length);
  return {
    hasData: (t.items ?? 0) + (t.gastos ?? 0) > 0,
    items, gastos,
    itemsPerDay: items / n, gastosPerDay: gastos / n,
    items7: per('items'), gastos7: per('gastos'),
    itemsPerActive: active ? items / active : 0, gastosPerActive: active ? gastos / active : 0,
  };
};

/** 7,96 → "8"; 0,4 → "0,4" (con coma, como en Colombia). */
export const fmtAvg = (x: number) => (x >= 10 || Number.isInteger(x) ? String(Math.round(x)) : x.toFixed(1).replace('.', ',').replace(',0', ''));

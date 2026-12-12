/** "hace un momento", "hace 5 min", "hace 2 h", "ayer", "hace 3 días". */
export function timeAgo(at: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return 'hace un momento';
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ayer' : `hace ${d} días`;
}

/** Gasto acumulado día a día desde el inicio del ciclo hasta hoy (para la gráfica de Inicio). */
export function cumulativeSpend(tx: { date: string; type: string; amount: number }[], start: Date, days: number): number[] {
  const out = Array.from({ length: Math.max(1, days) }, () => 0);
  const t0 = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
  for (const t of tx) {
    if (t.type !== 'expense') continue;
    const [y, m, d] = t.date.slice(0, 10).split('-').map(Number);
    const i = Math.round((new Date(y, m - 1, d).getTime() - t0) / 86400000);
    if (i >= 0 && i < out.length) out[i] += t.amount;
  }
  for (let i = 1; i < out.length; i++) out[i] += out[i - 1];
  return out;
}

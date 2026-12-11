/**
 * ════════════════════════════════════════════════════════════════════
 * 📊 TU SEMANA EN BARRAS (diseño tecnológico V2)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: botón Gastos / Ingresos, el total del ciclo en grande y una
 *   tarjeta 3D con barras de los últimos 7 días. La barra elegida brilla
 *   y muestra su valor en una pildorita blanca. Tocar otra barra la elige.
 * Dónde se ve: Finanzas → Movimientos (arriba).
 * Los cálculos (weekSeries) tienen pruebas en src/__tests__/v2.test.ts.
 * ════════════════════════════════════════════════════════════════════
 */
import { useState } from 'react';
import { motion } from 'framer-motion';
import { formatCOP } from '../../utils/format';
import { haptic } from '../../utils/haptics';

type Kind = 'expense' | 'income';
interface Tx { date: string; type: string; amount: number }
const DAY = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Total por día de los últimos 7 días (el último es hoy). */
export function weekSeries(tx: Tx[], kind: Kind, today = new Date()): { key: string; label: string; total: number }[] {
  const out: { key: string; label: string; total: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    out.push({ key: key(d), label: i === 0 ? 'Hoy' : DAY[d.getDay()], total: 0 });
  }
  const idx = new Map(out.map((o, i) => [o.key, i]));
  for (const t of tx) {
    if (t.type !== kind) continue;
    const i = idx.get(t.date.slice(0, 10));
    if (i !== undefined) out[i].total += t.amount;
  }
  return out;
}

const short = (n: number) => n >= 1e6 ? `$${(n / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 1 })}M` : n >= 1e3 ? `$${Math.round(n / 1e3)} mil` : formatCOP(n);

export default function WeekBars({ all, cycleTx, cycleLabel }: { all: Tx[]; cycleTx: Tx[]; cycleLabel: string }) {
  const [kind, setKind] = useState<Kind>('expense');
  const days = weekSeries(all, kind);
  const [sel, setSel] = useState(6);
  const max = Math.max(1, ...days.map(d => d.total));
  const total = cycleTx.filter(t => t.type === kind).reduce((a, t) => a + t.amount, 0);
  const week = days.reduce((a, d) => a + d.total, 0);
  const color = kind === 'expense' ? ['#7FE8FF', '#2E7BFF'] : ['#E4FF8A', '#5FCB3A'];

  return (
    <section aria-label="Tu semana" className="space-y-3">
      <div role="tablist" aria-label="Ver gastos o ingresos" className="theme-dark mx-auto w-fit p-1 rounded-full bg-white/[0.05] ring-1 ring-[#7FE3FF]/20 flex">
        {(['expense', 'income'] as const).map(k => (
          <button key={k} role="tab" aria-selected={kind === k} onClick={() => { haptic('light'); setKind(k); }}
            className={`h-9 px-5 rounded-full text-[13px] font-bold transition-all ${kind === k ? 'bg-gradient-to-b from-[#F4F9FF] to-[#C9DBF5] text-[#0B1430] shadow-[0_3px_0_#7A93C2]' : 'text-[#A9BCE2]'}`}>
            {k === 'expense' ? 'Gastos' : 'Ingresos'}
          </button>
        ))}
      </div>
      <div className="text-center">
        <p className="text-[12px] text-[#9FB4DC]">{kind === 'expense' ? 'Gastaste' : 'Te entró'} en {cycleLabel}</p>
        <p className="text-[32px] leading-tight font-extrabold tracking-tight text-[#EAF3FF] font-['Space_Grotesk',Inter,sans-serif]">{formatCOP(total)}</p>
      </div>
      <div className="theme-dark card3d rounded-[24px] px-3.5 pt-3.5 pb-3">
        <div className="flex items-center justify-between text-[12px]">
          <span className="font-bold text-[#EAF3FF]">Últimos 7 días</span>
          <span className="text-[#9FB4DC]">Semana: <b className="text-[#EAF3FF]">{formatCOP(week)}</b></span>
        </div>
        <div className="relative mt-3 h-[150px] flex items-end gap-2">
          {days.map((d, i) => {
            const on = i === sel;
            const h = d.total ? Math.max(8, (d.total / max) * 112) : 4;
            return (
              <button key={d.key} onClick={() => { haptic('light'); setSel(i); }} aria-pressed={on}
                aria-label={`${d.label === 'Hoy' ? 'Hoy' : d.key}: ${formatCOP(d.total)}`}
                className="relative flex-1 h-full flex flex-col items-center justify-end gap-1.5">
                {on && (
                  <motion.span layoutId="v2-week-tip" className="absolute z-10 whitespace-nowrap rounded-full bg-white text-[#0B1430] text-[11px] font-extrabold px-2 py-0.5 shadow-[0_4px_12px_rgba(0,0,0,.4)]"
                    style={{ bottom: h + 26 }} transition={{ type: 'spring', damping: 24, stiffness: 300 }}>{short(d.total)}</motion.span>
                )}
                <motion.span className="w-full max-w-[30px] rounded-[9px]" initial={{ height: 4 }} animate={{ height: h }} transition={{ duration: 0.7, delay: i * 0.04, ease: [0.2, 0.8, 0.2, 1] }}
                  style={on
                    ? { background: `linear-gradient(180deg, ${color[0]}, ${color[1]})`, boxShadow: `0 0 18px ${color[0]}99, inset 0 1px 0 rgba(255,255,255,.5)` }
                    : { background: 'rgba(127,227,255,.16)' }} />
                <span className={`text-[11px] font-bold ${on ? 'text-[#EAF3FF]' : 'text-[#7F93BF]'}`}>{d.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

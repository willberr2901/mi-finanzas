/**
 * ════════════════════════════════════════════════════════════════════
 * 🍩 DONA DE CATEGORÍAS CON ÍCONOS (v1.22)
 * ────────────────────────────────────────────────────────────────────
 * En qué se te fue la plata en el ciclo: cada categoría con su color y su ícono
 * pegado al anillo, el total en el centro. Tocar una categoría la resalta.
 * Dónde se ve: Finanzas → Movimientos (arriba) y Análisis del mes.
 * ════════════════════════════════════════════════════════════════════
 */
import { useState } from 'react';
import { motion } from 'framer-motion';
import { formatCOP } from '../../utils/format';

export const CATEGORY_LOOK: Record<string, [string, string]> = {
  Arriendo: ['🏠', '#F472B6'], Mercado: ['🛒', '#60A5FA'], Servicios: ['💡', '#FBBF24'], Deudas: ['💳', '#F43F5E'],
  Transporte: ['🚌', '#34D399'], Salud: ['💊', '#2DD4BF'], Hogar: ['🛋️', '#A78BFA'], 'Educación': ['📚', '#818CF8'],
  'Alimentación': ['🍔', '#FB923C'], Entretenimiento: ['🎬', '#E879F9'], Otros: ['✨', '#94A3B8'], Ahorro: ['🐷', '#C6F432'], Inversiones: ['📈', '#4ADE80'],
};
const lookOf = (c: string): [string, string] => CATEGORY_LOOK[c] ?? ['•', '#94A3B8'];
const short = (n: number) => n >= 1e6 ? `$${(n / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 1 })}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}mil` : formatCOP(n);

export default function CategoryDonut({ expenses, title = 'En qué se te va la plata' }: { expenses: { category: string; amount: number }[]; title?: string }) {
  const [sel, setSel] = useState<string | null>(null);
  const by = new Map<string, number>();
  for (const e of expenses) by.set(e.category, (by.get(e.category) ?? 0) + e.amount);
  const parts = [...by.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const total = parts.reduce((a, [, v]) => a + v, 0);
  if (!total) return null;
  const S = 220, R = 82, C = 2 * Math.PI * R, GAP = parts.length > 1 ? 4 : 0;
  let acc = 0;
  const arcs = parts.map(([cat, v]) => { const f = v / total; const a = { cat, v, f, start: acc }; acc += f; return a; });
  const cur = sel ? arcs.find(a => a.cat === sel) : null;
  return (
    <section className="card3d rounded-[26px] p-4" aria-label={title}>
      <h2 className="text-white font-extrabold text-[15px]">🍩 {title}</h2>
      <div className="relative mx-auto mt-1" style={{ width: S, height: S }}>
        <svg width={S} height={S} className="-rotate-90" role="img" aria-label={parts.map(([c, v]) => `${c} ${Math.round((v / total) * 100)}%`).join(', ')}>
          <circle cx={S / 2} cy={S / 2} r={R} fill="none" stroke="rgba(255,255,255,.06)" strokeWidth="22" />
          {arcs.map((a, i) => (
            <motion.circle key={a.cat} cx={S / 2} cy={S / 2} r={R} fill="none" stroke={lookOf(a.cat)[1]} strokeWidth={sel === a.cat ? 28 : 22}
              strokeDasharray={`${Math.max(0.5, a.f * C - GAP)} ${C}`} strokeDashoffset={-a.start * C}
              initial={{ opacity: 0 }} animate={{ opacity: sel && sel !== a.cat ? 0.35 : 1 }} transition={{ delay: i * 0.06 }} />
          ))}
        </svg>
        {arcs.filter(a => a.f >= 0.04).map(a => {
          const ang = 2 * Math.PI * (a.start + a.f / 2) - Math.PI / 2, rr = R + 26;
          const [emoji, col] = lookOf(a.cat);
          return (
            <motion.button key={a.cat} onClick={() => setSel(s => (s === a.cat ? null : a.cat))} aria-label={`${a.cat}: ${formatCOP(a.v)}`} aria-pressed={sel === a.cat}
              initial={{ scale: 0 }} animate={{ scale: sel === a.cat ? 1.18 : 1 }} transition={{ type: 'spring', damping: 12 }}
              className="absolute w-9 h-9 -ml-[18px] -mt-[18px] rounded-full bg-surface shadow-[0_2px_8px_rgba(16,24,40,0.12)] flex items-center justify-center text-[17px]"
              style={{ left: S / 2 + rr * Math.cos(ang), top: S / 2 + rr * Math.sin(ang), border: `2.5px solid ${col}` }}>{emoji}</motion.button>
          );
        })}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-[11px] text-slate-400 font-bold">{cur ? cur.cat : 'Gastado'}</span>
          <span className="text-white text-[24px] font-extrabold leading-tight">{short(cur ? cur.v : total)}</span>
          {cur && <span className="text-[12px] font-extrabold" style={{ color: lookOf(cur.cat)[1] }}>{Math.round(cur.f * 100)}%</span>}
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5 justify-center mt-1">
        {arcs.slice(0, 6).map(a => (
          <button key={a.cat} onClick={() => setSel(s => (s === a.cat ? null : a.cat))} className="text-[11px] font-bold px-2 py-1 rounded-full flex items-center gap-1" style={{ background: `${lookOf(a.cat)[1]}22`, color: lookOf(a.cat)[1] }}>
            {lookOf(a.cat)[0]} {Math.round(a.f * 100)}%
          </button>
        ))}
      </div>
    </section>
  );
}

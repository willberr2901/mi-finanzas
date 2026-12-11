/**
 * ════════════════════════════════════════════════════════════════════
 * ⭕ CÍRCULOS EN VIVO (diseño tecnológico V2)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: 3 anillos que brillan, uno dentro de otro, con "Te queda"
 *   en el centro. Por fuera: lima = gastado · cian = días del mes ·
 *   violeta = ahorro (o deudas). Si se pasa del 100 % el de afuera se pone coral.
 *   Se mueven solos cuando cambian los datos (aquí o desde otro celular del hogar).
 * Dónde se ve: Inicio (tarjeta grande).
 * ════════════════════════════════════════════════════════════════════
 */
import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

export const RING_COLORS = ['#C6F432', '#3FD0FF', '#A47BFF'];
const CORAL = '#FF7A8A';

export default function LiveRings({ rings, size = 168, children }: { rings: { label: string; pct: number }[]; size?: number; children?: ReactNode }) {
  const R = [70, 56, 42];
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 168 168" className="w-full h-full -rotate-90" role="img" aria-label={rings.map(r => `${r.label} ${Math.round(r.pct)}%`).join(', ')}>
        <defs>
          <filter id="v2ringglow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.6" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
        </defs>
        {rings.slice(0, 3).map((r, i) => {
          const c = 2 * Math.PI * R[i];
          const color = i === 0 && r.pct > 100 ? CORAL : RING_COLORS[i];
          return (
            <g key={r.label}>
              <circle cx="84" cy="84" r={R[i]} fill="none" stroke={color} strokeOpacity="0.13" strokeWidth="10" />
              <motion.circle cx="84" cy="84" r={R[i]} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={c} filter="url(#v2ringglow)"
                initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - Math.min(100, Math.max(0, r.pct)) / 100) }}
                transition={{ duration: 1.4, delay: 0.15 + i * 0.12, ease: [0.2, 0.8, 0.2, 1] }} />
            </g>
          );
        })}
      </svg>
      {children && <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-9">{children}</div>}
    </div>
  );
}

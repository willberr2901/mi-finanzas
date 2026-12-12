/**
 * ════════════════════════════════════════════════════════════════════
 * 💧 KAI GOTITA (diseño V3, elegido por Gato el 11-dic-2026)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: dibuja a Kai como una gotita verde lima con ojos grandes,
 *   cachetes y una hojita arriba. Tiene caras según el ánimo:
 *   normal · feliz · pensando · calma · celebra · hablando · preocupado.
 * Se mueve solo: flota, parpadea y, si habla, la boca se abre y cierra.
 * En Navidad cambia la hojita por un gorro (si `outfit` no es false).
 * Si el celular tiene "reducir movimiento" o `still`, se queda quieto.
 * Diseño aprobado: lienzo "Mi Finanzas · Rediseño" → página V3 · Ronda 2 → H.
 * ════════════════════════════════════════════════════════════════════
 */
import { useId } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useSeason } from '../../services/season';

export type GotitaMood = 'normal' | 'feliz' | 'pensando' | 'calma' | 'celebra' | 'hablando' | 'preocupado';

const INK = '#111216';

function Mouth({ mood, moving }: { mood: GotitaMood; moving: boolean }) {
  if (mood === 'hablando') return (
    <ellipse cx="60" cy="83" rx="6" ry="5" fill={INK}>
      {moving && <animate attributeName="ry" values="2;5.5;2" dur="0.45s" repeatCount="indefinite" />}
    </ellipse>
  );
  if (mood === 'celebra') return <path d="M49 78 Q60 95 71 78 Z" fill={INK} />;
  if (mood === 'feliz') return <path d="M49 79 Q60 92 71 79" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />;
  if (mood === 'pensando') return <path d="M54 84 h12" stroke={INK} strokeWidth="4" strokeLinecap="round" />;
  if (mood === 'preocupado') return <path d="M52 87 Q60 80 68 87" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />;
  if (mood === 'calma') return <path d="M53 81 Q60 87 67 81" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />;
  return <path d="M51 80 Q60 89 69 80" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />;
}

function Eyes({ mood, blink }: { mood: GotitaMood; blink: boolean }) {
  if (mood === 'calma' || mood === 'celebra') return (
    <g fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round">
      <path d="M39 64 Q46 57 53 64" /><path d="M67 64 Q74 57 81 64" />
    </g>
  );
  const dy = mood === 'pensando' ? -3 : 0;
  const ry = (
    blink ? <animate attributeName="ry" values="9;9;1;9" keyTimes="0;0.92;0.96;1" dur="4.5s" repeatCount="indefinite" /> : null
  );
  return (
    <g>
      <ellipse cx="46" cy={64 + dy} rx="6.5" ry="9" fill={INK}>{ry}</ellipse>
      <ellipse cx="74" cy={64 + dy} rx="6.5" ry="9" fill={INK}>{ry}</ellipse>
      <circle cx={mood === 'pensando' ? 49 : 48} cy={60 + dy - (mood === 'pensando' ? 2 : 0)} r="2.4" fill="#FFFFFF" />
      <circle cx={mood === 'pensando' ? 77 : 76} cy={60 + dy - (mood === 'pensando' ? 2 : 0)} r="2.4" fill="#FFFFFF" />
      {mood === 'preocupado' && (
        <g stroke={INK} strokeWidth="3.5" strokeLinecap="round"><path d="M38 48 L52 53" /><path d="M82 48 L68 53" /></g>
      )}
    </g>
  );
}

export default function KaiGotita({ mood = 'normal', size = 120, title, still = false, outfit = true, className = '' }: {
  mood?: GotitaMood; size?: number; title?: string; still?: boolean; outfit?: boolean; className?: string;
}) {
  const id = useId().replace(/:/g, '');
  const reduce = useReducedMotion();
  const season = useSeason();
  const xmas = outfit && season?.id === 'navidad';
  const moving = !still && !reduce;
  const svg = (
    <svg width={size} height={size} viewBox="0 0 120 120" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} style={{ display: 'block', overflow: 'visible' }}>
      <defs>
        <radialGradient id={`gg${id}`} cx="38%" cy="30%" r="80%">
          <stop offset="0" stopColor="#E4FF7A" /><stop offset="0.6" stopColor="#C6F432" /><stop offset="1" stopColor="#9CCB12" />
        </radialGradient>
      </defs>
      <ellipse cx="60" cy="113" rx="30" ry="4" fill={INK} opacity="0.12" />
      {mood === 'celebra' && (
        <g>
          <circle cx="16" cy="34" r="3" fill="#2F6BFF" /><circle cx="104" cy="30" r="3" fill="#FF5A5F" />
          <rect x="98" y="58" width="6" height="6" rx="1.5" fill="#8B6CFF" transform="rotate(20 101 61)" />
          <rect x="12" y="62" width="6" height="6" rx="1.5" fill="#FF8A3D" transform="rotate(-20 15 65)" />
        </g>
      )}
      {!xmas && (
        <g>
          <path d="M60 22c3-9 11-13 19-11-2 8-9 13-19 11z" fill="#22C55E" />
          <path d="M60 22c-2-7-8-10-14-9 1 6 7 10 14 9z" fill="#4ADE80" />
        </g>
      )}
      <path d="M60 20C88 20 106 42 106 68c0 26-20 42-46 42S14 94 14 68C14 42 32 20 60 20z" fill={`url(#gg${id})`} />
      <ellipse cx="44" cy="44" rx="9" ry="5" fill="#FFFFFF" opacity="0.55" transform="rotate(-25 44 44)" />
      {xmas && (
        <g>
          <path d="M30 34 Q58 2 92 30 Q66 24 30 34 Z" fill="#E11D48" />
          <path d="M88 28 Q104 24 104 40" fill="none" stroke="#E11D48" strokeWidth="7" strokeLinecap="round" />
          <circle cx="104" cy="43" r="6" fill="#FFFFFF" />
          <path d="M26 36 Q60 22 96 32" fill="none" stroke="#FFFFFF" strokeWidth="8" strokeLinecap="round" />
        </g>
      )}
      <Eyes mood={mood} blink={moving} />
      <circle cx="35" cy="78" r="5" fill="#FF8A8A" opacity={mood === 'preocupado' ? 0.25 : 0.55} />
      <circle cx="85" cy="78" r="5" fill="#FF8A8A" opacity={mood === 'preocupado' ? 0.25 : 0.55} />
      <Mouth mood={mood} moving={moving} />
    </svg>
  );
  if (!moving) return <span className={`inline-block ${className}`}>{svg}</span>;
  return (
    <motion.span className={`inline-block ${className}`} animate={{ y: [0, -size * 0.04, 0] }} transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}>
      {svg}
    </motion.span>
  );
}

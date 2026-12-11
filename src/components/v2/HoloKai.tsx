/**
 * ════════════════════════════════════════════════════════════════════
 * 🤖 KAI HOLOGRAMA (diseño tecnológico V2)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: dibuja a Kai como un holograma azul: flota sobre su proyector,
 *   una línea de luz le recorre la cabeza, parpadea y brillan partículas.
 *   Si `talking` está activo, la boca se vuelve 5 barritas que se mueven
 *   (como cuando habla en voz alta).
 * Si el celular tiene "reducir movimiento", Kai se queda quieto.
 * Las animaciones están en index.css (sección V2 · Kai holograma).
 * Diseño aprobado: lienzo "Mi Finanzas · Rediseño" → página v2.
 * ════════════════════════════════════════════════════════════════════
 */
import { useId } from 'react';
import { KAI_MESH, KAI_DOTS } from './kaiMesh';

const BAR_DELAYS = [0, 0.15, 0.3, 0.1, 0.25];

export default function HoloKai({ size = 72, talking = false, title }: { size?: number; talking?: boolean; title?: string }) {
  const id = useId().replace(/:/g, '');
  const h = Math.round(size * 132 / 120);
  return (
    <svg width={size} height={h} viewBox="0 0 120 132" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}
      style={{ overflow: 'visible', display: 'block' }}>
      <defs>
        <clipPath id={`kh${id}`}><rect x="12" y="22" width="96" height="76" rx="30" /></clipPath>
        <radialGradient id={`kg${id}`} cx="50%" cy="40%" r="65%"><stop offset="0%" stopColor="#3FD0FF" stopOpacity="0.38" /><stop offset="100%" stopColor="#2E7BFF" stopOpacity="0.06" /></radialGradient>
        <linearGradient id={`ks${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7FE3FF" stopOpacity="0" /><stop offset="50%" stopColor="#D2F7FF" stopOpacity="0.95" /><stop offset="100%" stopColor="#7FE3FF" stopOpacity="0" /></linearGradient>
        <radialGradient id={`kb${id}`} cx="50%" cy="50%" r="50%"><stop offset="0%" stopColor="#3FD0FF" stopOpacity="0.6" /><stop offset="100%" stopColor="#3FD0FF" stopOpacity="0" /></radialGradient>
        <linearGradient id={`kc${id}`} x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stopColor="#3FD0FF" stopOpacity="0.28" /><stop offset="100%" stopColor="#3FD0FF" stopOpacity="0" /></linearGradient>
      </defs>
      <polygon points="34,124 86,124 70,96 50,96" fill={`url(#kc${id})`} />
      <ellipse className="v2-halo" cx="60" cy="124" rx="42" ry="7" fill={`url(#kb${id})`} />
      <g className="v2-float">
        <path d="M60 22V10" stroke="#6FE3FF" strokeWidth="1.6" />
        <circle className="v2-tw" cx="60" cy="7" r="4" fill="#C6F432" />
        <rect x="3" y="48" width="9" height="24" rx="4.5" fill="#0A2A55" stroke="#6FE3FF" strokeWidth="1.4" />
        <rect x="108" y="48" width="9" height="24" rx="4.5" fill="#0A2A55" stroke="#6FE3FF" strokeWidth="1.4" />
        <rect x="12" y="22" width="96" height="76" rx="30" fill={`url(#kg${id})`} />
        <g clipPath={`url(#kh${id})`}>
          <path d={KAI_MESH} fill="none" stroke="#5FD8FF" strokeOpacity="0.55" strokeWidth="0.6" />
          <g fill="#BFF3FF">{KAI_DOTS.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.2" />)}</g>
          <rect className="v2-scan" x="12" y="22" width="96" height="12" fill={`url(#ks${id})`} />
        </g>
        <rect x="12" y="22" width="96" height="76" rx="30" fill="none" stroke="#7FE3FF" strokeWidth="1.8" />
        <rect x="26" y="42" width="68" height="40" rx="18" fill="#030B22" fillOpacity="0.9" stroke="#3FD0FF" strokeWidth="1.2" />
        <circle className="v2-eye" cx="46" cy="58" r="6" fill="#C6F432" />
        <circle className="v2-eye" cx="74" cy="58" r="6" fill="#C6F432" />
        {talking
          ? <g fill="#C6F432">{BAR_DELAYS.map((d, i) => <rect key={i} className="v2-bar" x={48 + i * 5.5} y="66" width="3" height="11" rx="1.5" style={{ animationDelay: `${d}s` }} />)}</g>
          : <path d="M51 71 Q60 78 69 71" fill="none" stroke="#C6F432" strokeWidth="2.2" strokeLinecap="round" />}
      </g>
      <g fill="#7FE3FF">
        <circle className="v2-tw" cx="4" cy="20" r="1.6" style={{ animationDelay: '0.3s' }} />
        <circle className="v2-tw" cx="114" cy="14" r="1.3" style={{ animationDelay: '1.1s' }} />
        <circle className="v2-tw" cx="118" cy="96" r="1.6" style={{ animationDelay: '0.7s' }} />
        <circle className="v2-tw" cx="2" cy="104" r="1.2" style={{ animationDelay: '1.6s' }} />
      </g>
    </svg>
  );
}

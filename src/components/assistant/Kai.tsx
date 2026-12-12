/**
 * ════════════════════════════════════════════════════════════════════
 * 🤖 KAI, EL ASISTENTE
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: desde la V3 ronda 2, Kai es la "Gotita" verde (KaiGotita.tsx).
 *   Este archivo mantiene el mismo nombre y las mismas opciones de antes
 *   (mood, size, still, title, outfit) para que todas las pantallas que
 *   ya usaban a Kai lo muestren nuevo sin cambiar nada más.
 * El robot anterior quedó en el historial de git por si se necesita.
 * ════════════════════════════════════════════════════════════════════
 */
import KaiGotita, { type GotitaMood } from './KaiGotita';
import type { KaiColor } from '../../services/kaiPrefs';

export type KaiMood = 'normal' | 'feliz' | 'pensando' | 'calma' | 'celebra' | 'hablando' | 'preocupado';

interface KaiProps { mood?: KaiMood; size?: number; className?: string; title?: string; still?: boolean; color?: KaiColor; /** false = sin disfraz de temporada */ outfit?: boolean }

export default function Kai({ mood = 'normal', size = 160, className = '', title = 'Kai, tu asistente', still = false, outfit = true }: KaiProps) {
  return <KaiGotita mood={mood as GotitaMood} size={size} className={className} title={title} still={still || size < 50} outfit={outfit} />;
}

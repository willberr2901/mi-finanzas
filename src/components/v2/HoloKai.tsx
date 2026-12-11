/**
 * ════════════════════════════════════════════════════════════════════
 * 🤖 KAI EN PANTALLAS V2/V3 (Inicio, Hogar, /kai)
 * ────────────────────────────────────────────────────────────────────
 * Desde la V3 ronda 2 dibuja a Kai Gotita (KaiGotita.tsx). Si `talking`
 * está activo, Kai pone cara de "hablando" y mueve la boca.
 * Se dejó el mismo nombre para no cambiar las pantallas que lo usan.
 * ════════════════════════════════════════════════════════════════════
 */
import KaiGotita from '../assistant/KaiGotita';

export default function HoloKai({ size = 72, talking = false, title }: { size?: number; talking?: boolean; title?: string }) {
  return <KaiGotita size={size} mood={talking ? 'hablando' : 'feliz'} title={title} />;
}

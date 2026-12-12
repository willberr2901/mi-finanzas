/**
 * ════════════════════════════════════════════════════════════════════
 * 🔔 DISEÑO DE LOS AVISOS QUE APARECEN ARRIBA (toasts)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: dibuja cada aviso como una cápsula negra pequeña: ícono de color,
 *   título, una línea y botón opcional (Ver, Reintentar, Deshacer).
 * Dónde se ve: en toda la app, cuando algo se guarda, falla o pasa en el hogar.
 * Si lo cambias: cambia el look de TODOS los avisos. Los colores por tipo están en STYLE.
 * Quién lo usa: notificationService.ts → notify().
 * ════════════════════════════════════════════════════════════════════
 */
import { Check, X, Bell, Sparkles, Users, type LucideIcon } from 'lucide-react';

export type ToastKind = 'success' | 'error' | 'warning' | 'info' | 'hogar';

const STYLE: Record<ToastKind, { icon: LucideIcon; bg: string; fg: string }> = {
  success: { icon: Check, bg: '#C6F432', fg: '#111216' },
  error: { icon: X, bg: '#FF5A5F', fg: '#FFFFFF' },
  warning: { icon: Bell, bg: '#FF8A3D', fg: '#111216' },
  info: { icon: Sparkles, bg: '#2F6BFF', fg: '#FFFFFF' },
  hogar: { icon: Users, bg: '#8B6CFF', fg: '#FFFFFF' },
};

/** Cápsula negra pequeña (Fase 5): ícono de color, título y una línea. Si se juntaron varios, el número va en el ícono. */
export default function ToastCard({ kind, title, message, action, closeToast, count = 1 }: {
  kind: ToastKind; title: string; message?: string;
  action?: { label: string; onClick: () => void };
  closeToast?: () => void;
  count?: number;
}) {
  const S = STYLE[kind];
  const Icon = S.icon;
  return (
    <div className="flex items-center gap-2.5 w-full min-w-0" role={kind === 'error' ? 'alert' : 'status'}>
      <span className="relative w-[42px] h-[42px] shrink-0 rounded-full flex items-center justify-center" style={{ background: S.bg, color: S.fg }}>
        <Icon size={20} strokeWidth={2.6} />
        {count > 1 && <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FFFFFF] text-[#111216] text-[10.5px] font-extrabold flex items-center justify-center">{count}</span>}
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-[#FFFFFF] text-[14px] font-bold leading-[18px] truncate">{title}</p>
        {message && <p className="text-[#B8BCC8] text-[11.5px] leading-[15px] truncate">{message}</p>}
      </div>
      {action && (
        <button onClick={e => { e.stopPropagation(); action.onClick(); closeToast?.(); }}
          className="h-[34px] px-3.5 shrink-0 rounded-full bg-[#C6F432] text-[#111216] text-[12.5px] font-bold active:scale-95">
          {action.label}
        </button>
      )}
    </div>
  );
}

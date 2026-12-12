/**
 * ════════════════════════════════════════════════════════════════════
 * ⚖️ PANTALLA PRIVACIDAD
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: arriba, en cuatro puntos, cómo cuidamos tus datos; abajo, la
 *   política y los términos completos (no se quitó nada del texto).
 * Dónde se ve: Menú → Privacidad.
 * Si lo cambias: El texto largo está en components/legal/LegalContent.tsx.
 *   Si cambias cómo se guardan los datos, actualiza también los puntos.
 * ════════════════════════════════════════════════════════════════════
 */
import { ShieldCheck } from 'lucide-react';
import ModuleHeader from '../components/ui/ModuleHeader';
import LegalContent from '../components/legal/LegalContent';

const POINTS: [string, string, string][] = [
  ['📱', 'Todo queda en tu celular', 'Tus gastos, pagos, préstamos y metas se guardan aquí, no en un servidor.'],
  ['🔒', 'El hogar viaja cifrado', 'Lo que compartes con tu hogar va cerrado: el servidor no puede leerlo.'],
  ['📷', 'Las fotos no salen del celular', 'Las facturas que escaneas se leen aquí mismo y la foto no se envía.'],
  ['🗑️', 'Tú decides', 'Descarga un respaldo o borra todo cuando quieras, desde Ajustes.'],
];
const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

export default function LegalPage() {
  return (
    <div className="pb-28">
      <ModuleHeader module="legal" />
      <section className="theme-dark rounded-[28px] bg-[#000] border border-[#262A35] p-4 flex items-center gap-3.5">
        <span className="w-14 h-14 rounded-[20px] bg-[#C6F432] text-[#111216] flex items-center justify-center shrink-0"><ShieldCheck size={28} strokeWidth={2.2} /></span>
        <span className="min-w-0"><span className="block v3-head text-[18px] font-semibold text-[#FFFFFF] leading-tight">Tus finanzas no salen de tu celular</span><span className="block text-[12.5px] text-[#B8BCC8] mt-0.5">Sin cuentas de usuario y sin pedirte datos de tu banco</span></span>
      </section>
      <div className="mt-3 rounded-[24px] bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] p-1.5">
        {POINTS.map(([e, t, d]) => (
          <div key={t} className="flex items-start gap-3 p-2.5">
            <span className="w-10 h-10 rounded-[14px] bg-black/[0.04] [html:not(.light)_&]:bg-white/[0.06] flex items-center justify-center text-[19px] shrink-0" aria-hidden="true">{e}</span>
            <span className="min-w-0"><b className="block text-[14px] text-white">{t}</b><span className="block text-[12.5px] text-slate-400 leading-snug">{d}</span></span>
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button onClick={() => go('terminos')} className="h-12 rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] text-[13px] font-semibold text-white">📄 Términos</button>
        <button onClick={() => go('politica')} className="h-12 rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] text-[13px] font-semibold text-white">🔐 Política de privacidad</button>
      </div>
      <div className="mt-4 bg-surface border border-white/5 rounded-3xl p-5">
        <LegalContent />
      </div>
    </div>
  );
}

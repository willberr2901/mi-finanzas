/**
 * ════════════════════════════════════════════════════════════════════
 * 💬 KAI TE GUÍA (diseño tecnológico V2)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: Kai holograma con una burbuja que dice el consejo del momento
 *   ("Hoy puedes gastar…", "El arriendo vence…").
 *   • "Escuchar": Kai lo dice en voz alta y su boca se mueve. "Callar" lo para.
 *   • "Otro": pasa al siguiente consejo.
 *   • Si el consejo tiene acción, la burbuja trae un botón para hacerla.
 *   • Tocar a Kai abre el asistente de presupuesto.
 * Dónde se ve: Inicio, arriba.
 * La voz está en services/voice/kaiVoice.ts.
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useState } from 'react';
import { Volume2, VolumeX, ChevronRight } from 'lucide-react';
import HoloKai from './HoloKai';
import { canSpeak, speak, stopSpeaking } from '../../services/voice/kaiVoice';
import { haptic } from '../../utils/haptics';
import type { KaiTip } from '../assistant/FloatingKai';

export default function KaiGuide({ tips, onKai, badge }: { tips: KaiTip[]; onKai?: () => void; badge?: string }) {
  const [i, setI] = useState(0);
  const [talking, setTalking] = useState(false);
  const voice = canSpeak();
  const tip = tips.length ? tips[i % tips.length] : null;

  useEffect(() => () => stopSpeaking(), []);

  const listen = () => {
    if (!tip) return;
    haptic('light');
    if (talking) { stopSpeaking(); setTalking(false); return; }
    setTalking(true);
    speak(tip.text, () => setTalking(false));
  };
  const next = () => { haptic('light'); stopSpeaking(); setTalking(false); setI(x => x + 1); };

  return (
    <div className="flex items-end gap-2.5 mb-4">
      <button onClick={onKai} aria-label="Kai, tu asistente. Toca para armar o ajustar tu presupuesto" className="relative shrink-0 -mb-1">
        <HoloKai size={74} talking={talking} />
        {badge && <span aria-hidden="true" className="absolute -top-1 -left-1 min-w-[22px] h-[22px] px-1 rounded-full bg-[#0B1430] ring-2 ring-[#3FD0FF]/60 text-[11px] font-extrabold text-white flex items-center justify-center">{badge}</span>}
      </button>
      {tip && (
        <div className="theme-dark flex-1 min-w-0 card3d rounded-[20px_20px_20px_6px] px-3.5 pt-3 pb-2.5">
          <p key={i} className="v2-in text-[13.5px] leading-snug font-semibold text-[#EAF3FF]" aria-live="polite">{tip.text}</p>
          <div className="flex items-center gap-1.5 mt-2">
            {voice && (
              <button onClick={listen} aria-pressed={talking} className={`h-8 px-3 rounded-full text-[12px] font-bold flex items-center gap-1.5 transition-colors ${talking ? 'bg-[#3FD0FF] text-[#071236]' : 'bg-[#3FD0FF]/15 text-[#7FE8FF] ring-1 ring-[#3FD0FF]/40'}`}>
                {talking ? <VolumeX size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}{talking ? 'Callar' : 'Escuchar'}
              </button>
            )}
            {tip.action && (
              <button onClick={() => { haptic('light'); stopSpeaking(); setTalking(false); tip.action?.(); }} className="h-8 px-3 rounded-full bg-[#C6F432] text-[#071236] text-[12px] font-extrabold">Hazlo</button>
            )}
            {tips.length > 1 && (
              <button onClick={next} className="ml-auto h-8 pl-3 pr-2 rounded-full text-[12px] font-bold text-[#A9BCE2] flex items-center active:bg-white/[0.06]">Otro<ChevronRight size={15} aria-hidden="true" /></button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

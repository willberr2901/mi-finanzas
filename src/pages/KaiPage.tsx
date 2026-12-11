/**
 * ════════════════════════════════════════════════════════════════════
 * 🤖 KAI EN PANTALLA COMPLETA (diseño V3 "Claro y fluido")
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: Kai holograma grande sobre fondo azul noche. Te dice el consejo
 *   del momento y, con el botón lima, lo lee en voz alta (la boca se mueve).
 *   Preguntas rápidas que responde con tus datos (todo en el celular):
 *   • ¿Cuánto puedo gastar hoy?  • ¿Qué vence esta semana?
 *   • ¿Cómo voy este mes?        • Anota un gasto (abre el dictado).
 * Dónde se ve: Inicio → Kai (franja azul) o /kai.
 * La voz está en services/voice/kaiVoice.ts.
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Volume2, VolumeX } from 'lucide-react';
import HoloKai from '../components/v2/HoloKai';
import { canSpeak, speak, stopSpeaking } from '../services/voice/kaiVoice';
import { useMonthData } from '../services/useMonthData';
import { formatCOP } from '../utils/format';
import { haptic } from '../utils/haptics';

export default function KaiPage() {
  const navigate = useNavigate();
  const d = useMonthData();
  const [text, setText] = useState('');
  const [talking, setTalking] = useState(false);
  const voice = canSpeak();
  const name = localStorage.getItem('miFinanzasUserName');

  useEffect(() => () => stopSpeaking(), []);

  const today = () => d.base > 0
    ? `${name ? `${name}, hoy` : 'Hoy'} puedes gastar ${formatCOP(d.perDayAllowed)} sin salirte de tu plan.`
    : 'Todavía no sé cuánto te entra. Dime tu sueldo en el asistente y te digo cuánto puedes gastar cada día.';
  const week = () => {
    const soon = d.upcoming.filter(b => b.daysLeft >= 0 && b.daysLeft <= 7);
    if (!soon.length) return 'Esta semana no te vence ningún pago. ¡Tranquilo!';
    return `Esta semana vence${soon.length > 1 ? 'n' : ''}: ${soon.slice(0, 3).map(b => `${b.bill.name}, ${formatCOP(b.bill.amount)}, ${b.daysLeft === 0 ? 'hoy' : b.daysLeft === 1 ? 'mañana' : `en ${b.daysLeft} días`}`).join('; ')}.`;
  };
  const month = () => d.base > 0
    ? (d.left >= 0 ? `Vas bien: llevas ${formatCOP(d.s.expense)} gastados y te quedan ${formatCOP(d.left)} para ${d.daysLeft + 1} días.` : `Este mes vamos justos: te pasaste ${formatCOP(-d.left)}. No te preocupes, lo ajustamos juntos.`)
    : `Este mes llevas ${formatCOP(d.s.expense)} en gastos.`;

  const shown = text || (d.loaded ? today() : 'Un momento, reviso tus cuentas…');
  const say = (t: string) => {
    haptic('light'); stopSpeaking(); setText(t);
    if (voice) { setTalking(true); speak(t, () => setTalking(false)); }
  };
  const toggle = () => {
    haptic('light');
    if (talking) { stopSpeaking(); setTalking(false); return; }
    setTalking(true); speak(shown, () => setTalking(false));
  };

  const asks: { label: string; run: () => void }[] = [
    { label: '¿Cuánto puedo gastar hoy?', run: () => say(today()) },
    { label: '¿Qué vence esta semana?', run: () => say(week()) },
    { label: '¿Cómo voy este mes?', run: () => say(month()) },
    { label: 'Anota un gasto', run: () => { stopSpeaking(); navigate('/'); setTimeout(() => window.dispatchEvent(new CustomEvent('mf:quick-add', { detail: 'voice' })), 250); } },
  ];

  return (
    <div className="theme-dark fixed inset-0 z-[60] overflow-y-auto bg-[#030816] text-[#EAF3FF]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_45%_at_50%_34%,rgba(46,123,255,0.35)_0%,rgba(3,8,22,0)_70%),radial-gradient(40%_30%_at_50%_100%,rgba(63,208,255,0.12),transparent_70%)]" />
      <div className="relative max-w-md mx-auto min-h-full px-5 pt-[max(16px,env(safe-area-inset-top))] pb-[max(28px,env(safe-area-inset-bottom))] flex flex-col">
        <div className="flex items-center justify-between h-12">
          <button onClick={() => { stopSpeaking(); navigate(-1); }} aria-label="Cerrar Kai" className="w-11 h-11 rounded-full bg-white/[0.08] flex items-center justify-center"><X size={20} /></button>
          <span className="v3-head text-[18px] font-semibold">Kai</span>
          <span className="h-8 px-3 rounded-full bg-[#3FD0FF]/15 text-[#7FE8FF] text-[12px] font-semibold flex items-center">{voice ? 'Voz en español' : 'Sin voz en este celular'}</span>
        </div>

        <div className="mt-6 flex justify-center [filter:drop-shadow(0_0_22px_rgba(63,208,255,0.55))]"><HoloKai size={200} talking={talking} title="Kai" /></div>
        <p className="mt-3 text-center text-[13px] text-[#7FE8FF] h-5" aria-live="polite">{talking ? 'Kai está hablando…' : voice ? 'Toca el botón para escucharlo' : 'Toca una pregunta'}</p>

        <div className="mt-3 min-h-[92px] rounded-[24px] bg-[#12224E]/70 ring-1 ring-[#7FE3FF]/25 px-[18px] py-4 text-[16px] leading-relaxed text-center v2-in" key={shown}>{shown}</div>

        <div className="mt-4 flex flex-wrap gap-2 justify-center">
          {asks.map(a => <button key={a.label} onClick={a.run} className="h-[38px] px-3.5 rounded-full ring-1 ring-[#7FE3FF]/30 bg-white/[0.05] text-[13px] active:bg-white/10">{a.label}</button>)}
        </div>

        <div className="flex-1 min-h-6" />
        {voice && (
          <div className="flex flex-col items-center gap-2.5">
            <div className="relative w-[84px] h-[84px]">
              {!talking && <span aria-hidden="true" className="absolute inset-0 rounded-full ring-2 ring-[#C6F432] animate-ping-slow" />}
              <button onClick={toggle} aria-pressed={talking} aria-label={talking ? 'Callar' : 'Escuchar'} className="absolute inset-0 rounded-full bg-[#C6F432] text-[#111216] flex items-center justify-center shadow-[0_10px_30px_rgba(198,244,50,0.4)] active:scale-95 transition-transform">
                {talking ? <VolumeX size={32} /> : <Volume2 size={32} />}
              </button>
            </div>
            <span className="text-[13px] text-[#A9BCE2]">{talking ? 'Callar' : 'Escuchar'}</span>
          </div>
        )}
      </div>
    </div>
  );
}

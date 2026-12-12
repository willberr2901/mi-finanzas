/**
 * ════════════════════════════════════════════════════════════════════
 * 🔊 KAI HABLA EN VOZ ALTA
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: lee en voz alta los consejos de Kai con la voz que ya trae
 *   el celular (español de Colombia si existe). No se envía nada a internet
 *   desde la app: lo hace el mismo navegador.
 * Dónde se ve: Inicio → botón "Escuchar" junto a Kai.
 * Si el celular no tiene voz: canSpeak() da false y el botón no aparece.
 * ════════════════════════════════════════════════════════════════════
 */

/** Quita emojis y símbolos para que la voz no los lea raro. */
export const speakable = (text: string) =>
  text.replace(/[\p{Extended_Pictographic}‍️]/gu, '').replace(/\s+/g, ' ').trim();

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

/** Lee el texto. onEnd se llama al terminar (o si falla). */
export function speak(text: string, onEnd: () => void) {
  if (!canSpeak()) { onEnd(); return; }
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(speakable(text));
    const voices = synth.getVoices();
    const voice = voices.find(v => v.lang === 'es-CO') ?? voices.find(v => v.lang?.startsWith('es-4') || v.lang === 'es-US' || v.lang === 'es-MX') ?? voices.find(v => v.lang?.startsWith('es'));
    if (voice) u.voice = voice;
    u.lang = voice?.lang ?? 'es-CO';
    u.rate = 1;
    u.onend = onEnd;
    u.onerror = onEnd;
    synth.speak(u);
  } catch { onEnd(); }
}

export function stopSpeaking() {
  try { if (canSpeak()) window.speechSynthesis.cancel(); } catch { /* nada */ }
}

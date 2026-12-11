/**
 * ════════════════════════════════════════════════════════════════════
 * 🏷️ VERSIÓN DE LA APP Y NOVEDADES
 * ────────────────────────────────────────────────────────────────────
 * Dónde se ve: aviso "Hay una actualización" y ventana de Novedades; Ajustes → Acerca de.
 * Al publicar una versión nueva: sube APP_VERSION y cambia la lista de novedades.
 * ════════════════════════════════════════════════════════════════════
 */
export const APP_VERSION = '1.29.0';

/**
 * Actualización silenciosa (regla de Gato: no acumular versiones):
 *   • Arreglo pequeño (un buscador, un texto, un error): NO subas APP_VERSION y deja SILENT_UPDATE = true.
 *     La app se actualiza sola la próxima vez que se abre, sin ventanas ni notificación.
 *   • Función nueva grande: sube APP_VERSION, escribe las novedades y pon SILENT_UPDATE = false.
 */
export const SILENT_UPDATE = false;

export const RELEASE_NOTES: string[] = [
  '💼 Mi nómina nueva: 4 mosaicos de colores (Mi pago, Simular, Mes a mes y Derechos)',
  '⚫ Tu pago con los días que faltan y si es más o menos que el mes pasado',
  '➕ Simular con atajos ("Un domingo", "2 h extra") y cuánto suma cada cosa',
  '📊 Mes a mes con barras, tu promedio y tu mejor mes',
  '⚖️ Derechos: tu próximo pago de ley y las fechas en orden, sin el "4/4 Todo al día" que confundía',
  '🧾 Registrar lo que te pagaron con teclado grande y comparación al momento',
  '🤝 Préstamos, 📅 Pagos y 💰 Finanzas nuevos (de versiones anteriores)',
]

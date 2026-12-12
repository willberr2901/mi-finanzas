/**
 * ════════════════════════════════════════════════════════════════════
 * 🏷️ VERSIÓN DE LA APP Y NOVEDADES
 * ────────────────────────────────────────────────────────────────────
 * Dónde se ve: aviso "Hay una actualización" y ventana de Novedades; Ajustes → Acerca de.
 * Al publicar una versión nueva: sube APP_VERSION y cambia la lista de novedades.
 * ════════════════════════════════════════════════════════════════════
 */
export const APP_VERSION = '1.30.0';

/**
 * Actualización silenciosa (regla de Gato: no acumular versiones):
 *   • Arreglo pequeño (un buscador, un texto, un error): NO subas APP_VERSION y deja SILENT_UPDATE = true.
 *     La app se actualiza sola la próxima vez que se abre, sin ventanas ni notificación.
 *   • Función nueva grande: sube APP_VERSION, escribe las novedades y pon SILENT_UPDATE = false.
 */
export const SILENT_UPDATE = false;

export const RELEASE_NOTES: string[] = [
  '✨ Todo se renovó: Inicio, apertura y Novedades con presentación nueva',
  '🏠 Inicio con tus módulos en mosaicos de colores y botones rápidos',
  '💳 Mis tarjetas: tu tarjeta grande con tu nombre, cuánto debes y en qué la usaste',
  '✍️ Registrar: fecha (hoy, ayer u otra), categorías con emoji y "Pagado con" tu tarjeta y cuotas',
  '📊 Análisis por mes con flechas, barras por semana o por mes y comparación con el mes pasado',
  '🛒 Mercado con 4 mosaicos, 🧾 Escáner y Facturas nuevos, ⏰ Recordatorios con la semana arriba',
  '🏡 Hogar en vivo, Compartir, 💬 Kai, 🔐 Privacidad y ⚙️ Ajustes (con todas sus opciones) con estilo nuevo',
  '🔧 Arreglo: Pagos ya no falla al abrir desde un enlace',
]

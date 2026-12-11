/**
 * ════════════════════════════════════════════════════════════════════
 * 🏷️ VERSIÓN DE LA APP Y NOVEDADES
 * ────────────────────────────────────────────────────────────────────
 * Dónde se ve: aviso "Hay una actualización" y ventana de Novedades; Ajustes → Acerca de.
 * Al publicar una versión nueva: sube APP_VERSION y cambia la lista de novedades.
 * ════════════════════════════════════════════════════════════════════
 */
export const APP_VERSION = '1.24.0';

/**
 * Actualización silenciosa (regla de Gato: no acumular versiones):
 *   • Arreglo pequeño (un buscador, un texto, un error): NO subas APP_VERSION y deja SILENT_UPDATE = true.
 *     La app se actualiza sola la próxima vez que se abre, sin ventanas ni notificación.
 *   • Función nueva grande: sube APP_VERSION, escribe las novedades y pon SILENT_UPDATE = false.
 */
export const SILENT_UPDATE = false;

export const RELEASE_NOTES: string[] = [
  '💧 Kai nuevo: la Gotita, con chat que responde con tus datos',
  '👋 Apertura nueva: Kai te saluda con tu día',
  '🎬 Novedades en mini video',
  '💼 Nómina interactiva: simula y revisa tus derechos',
  '⏰ Recordatorios por día',
  '🔔 Avisos que resuelves con un toque',
  '↩️ Flecha para volver en todas las pantallas',
  '🛒 Mercado con el último precio y dónde lo compraste',
];

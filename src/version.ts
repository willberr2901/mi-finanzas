/**
 * ════════════════════════════════════════════════════════════════════
 * 🏷️ VERSIÓN DE LA APP Y NOVEDADES
 * ────────────────────────────────────────────────────────────────────
 * Dónde se ve: aviso "Hay una actualización" y ventana de Novedades; Ajustes → Acerca de.
 * Al publicar una versión nueva: sube APP_VERSION y cambia la lista de novedades.
 * ════════════════════════════════════════════════════════════════════
 */
export const APP_VERSION = '1.26.0';

/**
 * Actualización silenciosa (regla de Gato: no acumular versiones):
 *   • Arreglo pequeño (un buscador, un texto, un error): NO subas APP_VERSION y deja SILENT_UPDATE = true.
 *     La app se actualiza sola la próxima vez que se abre, sin ventanas ni notificación.
 *   • Función nueva grande: sube APP_VERSION, escribe las novedades y pon SILENT_UPDATE = false.
 */
export const SILENT_UPDATE = false;

export const RELEASE_NOTES: string[] = [
  '💰 Finanzas nueva: 4 mosaicos (Movimientos, Metas, Reportes y Análisis)',
  '📅 Cambia de mes con las flechas; si el mes nuevo está vacío ves el anterior',
  '⚫ Tarjeta negra como la del Inicio y botones Gasto, Ingreso, Dictar y Escanear',
  '🎯 Metas que se deslizan, con su anillo y el botón Abonar',
  '📄 Reportes con vista previa, PDF, Excel y resumen por WhatsApp',
  '📊 Análisis dentro de Finanzas',
]

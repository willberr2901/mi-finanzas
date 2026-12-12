/**
 * ════════════════════════════════════════════════════════════════════
 * 🏷️ VERSIÓN DE LA APP Y NOVEDADES
 * ────────────────────────────────────────────────────────────────────
 * Dónde se ve: aviso "Hay una actualización" y ventana de Novedades; Ajustes → Acerca de.
 * Al publicar una versión nueva: sube APP_VERSION y cambia la lista de novedades.
 * ════════════════════════════════════════════════════════════════════
 */
export const APP_VERSION = '1.30.3';

/**
 * Actualización silenciosa (regla de Gato: no acumular versiones):
 *   • Arreglo pequeño (un buscador, un texto, un error): NO subas APP_VERSION y deja SILENT_UPDATE = true.
 *     La app se actualiza sola la próxima vez que se abre, sin ventanas ni notificación.
 *   • Función nueva grande: sube APP_VERSION, escribe las novedades y pon SILENT_UPDATE = false.
 */
export const SILENT_UPDATE = false;

export const RELEASE_NOTES: string[] = [
  '📊 Reportes más dinámico (solo administradora): gráfica que se toca, embudo, ranking de enlaces y opiniones con caritas',
  '🔔 Avisos nuevos: una cápsula pequeña arriba que ya no tapa la pantalla',
  '➕ Si pasan varias cosas iguales seguidas, sale un solo aviso ("2 pagos registrados")',
  '↩️ Al anotar un gasto puedes tocar "Deshacer"',
  '🎨 La campana con resumen de Kai, pestañas de colores y franjas por tipo',
  '🐷 Alcancía nueva con el cerdito de colores',
  '🔧 Arreglo: el ícono de calendario ya no sale como "July 17"',
]

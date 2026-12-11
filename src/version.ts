/**
 * ════════════════════════════════════════════════════════════════════
 * 🏷️ VERSIÓN DE LA APP Y NOVEDADES
 * ────────────────────────────────────────────────────────────────────
 * Dónde se ve: aviso "Hay una actualización" y ventana de Novedades; Ajustes → Acerca de.
 * Al publicar una versión nueva: sube APP_VERSION y cambia la lista de novedades.
 * ════════════════════════════════════════════════════════════════════
 */
export const APP_VERSION = '1.25.0';

/**
 * Actualización silenciosa (regla de Gato: no acumular versiones):
 *   • Arreglo pequeño (un buscador, un texto, un error): NO subas APP_VERSION y deja SILENT_UPDATE = true.
 *     La app se actualiza sola la próxima vez que se abre, sin ventanas ni notificación.
 *   • Función nueva grande: sube APP_VERSION, escribe las novedades y pon SILENT_UPDATE = false.
 */
export const SILENT_UPDATE = false;

export const RELEASE_NOTES: string[] = [
  '🧭 Cada módulo con su forma nueva',
  '💰 Finanzas: buscador, filtros y tus movimientos por día',
  '📊 Análisis: barras por semana, mes y año, y presupuestos en barras',
  '🛒 Mercado: cuánto costaría y el precio anterior al escribir',
  '📅 Pagos: tarjeta negra, próximos pagos y opciones con un toque',
  '🤝 Préstamos, 🎯 Metas, 🏡 Hogar y ⚙️ Ajustes rediseñados',
  '🔗 Comparte pagos, préstamos, metas y recordatorios con tu hogar',
]

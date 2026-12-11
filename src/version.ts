/**
 * ════════════════════════════════════════════════════════════════════
 * 🏷️ VERSIÓN DE LA APP Y NOVEDADES
 * ────────────────────────────────────────────────────────────────────
 * Dónde se ve: aviso "Hay una actualización" y ventana de Novedades; Ajustes → Acerca de.
 * Al publicar una versión nueva: sube APP_VERSION y cambia la lista de novedades.
 * ════════════════════════════════════════════════════════════════════
 */
export const APP_VERSION = '1.28.0';

/**
 * Actualización silenciosa (regla de Gato: no acumular versiones):
 *   • Arreglo pequeño (un buscador, un texto, un error): NO subas APP_VERSION y deja SILENT_UPDATE = true.
 *     La app se actualiza sola la próxima vez que se abre, sin ventanas ni notificación.
 *   • Función nueva grande: sube APP_VERSION, escribe las novedades y pon SILENT_UPDATE = false.
 */
export const SILENT_UPDATE = false;

export const RELEASE_NOTES: string[] = [
  '🤝 Préstamos nuevo: Te deben y Debes lado a lado, con una barra que los compara',
  '⭕ Tus personas en círculos: verde si te deben, naranja si les debes',
  '🃏 Una tarjeta por persona con lo que lleva pagado y su último movimiento',
  '📝 Nuevo préstamo en 2 pasos: quién y cuánto, luego para qué y para cuándo',
  '📅 Fechas rápidas: Hoy, Ayer, En 1 semana, Quincena o Fin de mes',
  '📅 Pagos y 💰 Finanzas nuevos (de versiones anteriores)',
]

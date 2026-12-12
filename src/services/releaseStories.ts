/**
 * ════════════════════════════════════════════════════════════════════
 * 🎬 HISTORIA DE NOVEDADES (la ventana grande con "video" de cada novedad)
 * ────────────────────────────────────────────────────────────────────
 * Cada versión grande puede traer una historia: una pantalla por novedad con
 * su animación (components/pwa/FeatureDemos.tsx), título, texto corto y un botón
 * "Probarlo" que lleva directo a la función.
 * Si la versión no tiene historia, se muestra la lista de RELEASE_NOTES (src/version.ts).
 * Se puede volver a ver desde el menú ☰ → "Novedades".
 * ════════════════════════════════════════════════════════════════════
 */
import type { DemoId } from '../components/pwa/FeatureDemos';

export interface StorySlide { demo: DemoId; tag: string; title: string; text: string; cta?: { label: string; to: string } }

export const RELEASE_STORY: StorySlide[] = [
  { demo: 'v3market', tag: '✨ TODO SE RENOVÓ', title: 'Tu app se ve nueva de punta a punta', text: 'Inicio con mosaicos, tus tarjetas con tu nombre y en qué las usaste, Registrar con fecha y tarjeta, y Mercado, Escáner, Facturas, Recordatorios, Hogar, Kai, Privacidad y Ajustes con estilo nuevo. Tus datos siguen intactos.', cta: { label: 'Ver mis tarjetas', to: '/tarjetas' } },
  { demo: 'v3payroll', tag: '💼 MI NÓMINA NUEVA', title: 'Mi nómina cambió por completo', text: 'Cuatro mosaicos: Mi pago, Simular, Mes a mes y Derechos. Ves tu próximo pago de ley con los días que faltan y registras lo que te pagaron con un teclado grande.', cta: { label: 'Abrir Mi nómina', to: '/nomina' } },
  { demo: 'v3back', tag: '🤝 PRÉSTAMOS NUEVO', title: 'Préstamos cambió por completo', text: 'Ves de un vistazo cuánto te deben y cuánto debes, tus personas en círculos y una tarjeta por cada una. Anotar un préstamo ahora va en 2 pasos.', cta: { label: 'Abrir Préstamos', to: '/prestamos' } },
  { demo: 'notif', tag: '🗓️ PAGOS NUEVO', title: 'Pagos cambió por completo', text: 'Lo que te falta pagar y el próximo pago arriba, tu mes día por día, y mosaicos para tarjetas, créditos y cuentas claras. Agregar un pago ahora va en 2 pasos.', cta: { label: 'Abrir Pagos', to: '/pagos' } },
  { demo: 'v3market', tag: '💰 FINANZAS NUEVA', title: 'Finanzas cambió por completo', text: 'Cuatro mosaicos: Movimientos, Metas, Reportes y Análisis. Cambia de mes con las flechas y anota con los botones de la tarjeta, como en el Inicio.', cta: { label: 'Abrir Finanzas', to: '/finanzas' } },
  { demo: 'v3market', tag: '🧭 TODO SE VE NUEVO', title: 'Cada módulo con su forma nueva', text: 'Finanzas con buscador y tus movimientos por día, Análisis con barras, Pagos con tus próximos pagos, y Mercado, Préstamos, Metas, Hogar y Ajustes rediseñados. Tus datos siguen intactos.', cta: { label: 'Ver Finanzas', to: '/finanzas' } },
  { demo: 'v3back', tag: '🔗 HOGAR', title: 'Comparte más con tu hogar', text: 'Elige si la otra persona ve tus pagos fijos, préstamos, metas y recordatorios. Viene apagado y nada se mezcla.', cta: { label: 'Compartir con mi hogar', to: '/hogar-compartir' } },
  { demo: 'v3gotita', tag: '💧 KAI NUEVO', title: 'Kai ahora es una gotita', text: 'Cambia de cara según cómo vas: feliz, hablando, preocupado o celebrando contigo.', cta: { label: 'Hablar con Kai', to: '/kai' } },
  { demo: 'v3kaichat', tag: '💬 HABLA CON KAI', title: 'Pregúntale lo que quieras de tu plata', text: '"¿Qué deudas tengo?", "¿qué falta del mercado?", "¿cuándo me pagan?". Te responde con tus datos y botones para actuar.', cta: { label: 'Preguntarle a Kai', to: '/kai' } },
  { demo: 'v3plus', tag: '➕ ANOTA RÁPIDO', title: 'Toca el + y escribe', text: 'Un teclado grande para el valor. Kai adivina la categoría mientras escribes.', cta: { label: 'Probarlo', to: '#mas' } },
  { demo: 'v3payroll', tag: '💼 MI NÓMINA', title: 'Juega con tu pago y conoce tus derechos', text: 'Mueve tu comisión, simula domingos u horas extra y revisa si te llegaron la prima, las cesantías y la dotación.', cta: { label: 'Abrir Mi nómina', to: '/nomina' } },
  { demo: 'v3market', tag: '🛒 MERCADO', title: 'Te recuerda cuánto pagaste', text: 'Al escribir un producto ves el último precio, dónde lo compraste y si subió. Arriba, cuánto costaría todo el mercado.', cta: { label: 'Abrir mercado', to: '/mercado' } },
  { demo: 'notif', tag: '⏰ RECORDATORIOS', title: 'Lo que te toca cada día', text: 'Pagos, préstamos y tus propios recordatorios por día. Los de hoy salen en Avisos y los pones en el calendario del celular.', cta: { label: 'Ver recordatorios', to: '/recordatorios' } },
  { demo: 'v3back', tag: '↩️ SIEMPRE PUEDES VOLVER', title: 'Una flecha para regresar', text: 'Cada pantalla tiene su flecha ← arriba y cada ventana su X. Tus datos siguen intactos.' },
];

export const PREVIOUS_STORY_1_23: StorySlide[] = [
  { demo: 'payroll', tag: '💼 NUEVO · MI NÓMINA', title: '¿Cuánto te van a pagar?', text: 'Dile tu contrato, salario y si ganas comisiones. Calculo tu próximo pago con las reglas de 2026 (domingos al 90 %, horas de 42) y tu rango según tus comisiones.', cta: { label: 'Calcular mi pago', to: '/nomina' } },
  { demo: 'payroll', tag: '📸 LEE TU DESPRENDIBLE', title: '¿Te pagaron bien?', text: 'Toma foto a tu desprendible: lo leo en tu celular, lo comparo concepto por concepto y te aviso si falta algo. Queda guardado mes a mes.', cta: { label: 'Ver Mi nómina', to: '/nomina' } },
  { demo: 'payroll', tag: '🎁 PRIMA Y LIQUIDACIÓN', title: 'Tu prima, con comisiones', text: 'Mira tu prima, cesantías y vacaciones, cuánto suman tus comisiones, y simula tu liquidación si te vas hoy.', cta: { label: 'Ver mis prestaciones', to: '/nomina' } },
];

export const PREVIOUS_STORY_1_22: StorySlide[] = [
  { demo: 'cards', tag: '💳 TARJETAS DE COLOR', title: 'Tus tarjetas, a tu color', text: 'Ponle color, el día de corte y los últimos 4 números. Cuando llegue el extracto anotas el total y el mínimo: ya no se traen valores de meses pasados.', cta: { label: 'Ver mis tarjetas', to: '/pagos' } },
  { demo: 'donut', tag: '🍩 FINANZAS', title: '¿En qué se va la plata?', text: 'Una dona con íconos te muestra cada categoría del mes. Tócala para ver cuánto y qué porcentaje. Y tus metas ahora llevan foto.', cta: { label: 'Ver Finanzas', to: '/finanzas' } },
  { demo: 'debts', tag: '🗓️ CALENDARIO', title: 'Íconos en tus pagos', text: 'En el calendario de Pagos cada día muestra el ícono de lo que vence (💳 🏠 💡) con un punto de color según cómo va.', cta: { label: 'Ver calendario', to: '/pagos' } },
];

export const PREVIOUS_STORY_1_21: StorySlide[] = [
  { demo: 'wheel', tag: '🎡 BOTÓN + NUEVO', title: 'La rueda de Kai', text: 'Toca el + y elige en la rueda: gasto, ingreso, mercado, pago fijo o del banco. Toca a Kai en el centro y dile lo que gastaste.', cta: { label: 'Probar la rueda', to: '#mas' } },
  { demo: 'loans', tag: '🤝 PRÉSTAMOS', title: 'Verde abona, rojo suma', text: '¿Te abonaron o prestaste más? Regístralo con fecha y hora: el saldo se calcula solo y puedes enviar el estado de cuenta por WhatsApp.', cta: { label: 'Ver préstamos', to: '/prestamos' } },
  { demo: 'xmas', tag: '🎄 NAVIDAD', title: 'Llega Kai Noel', text: 'Del 1 de diciembre al 6 de enero toda la app se viste de Navidad: nieve, gorritos y la plantilla “Cena de Navidad” en Mercado.', cta: { label: 'Ver plantilla', to: '/mercado?plantilla=navidad' } },
  { demo: 'kai', tag: '🤖 KAI REACCIONA', title: 'Kai siente tu plata', text: 'En Inicio, Kai celebra el día de pago, se preocupa si te pasas, duerme de noche y te muestra tu racha 🔥 de días anotando.', cta: { label: 'Ver mi Inicio', to: '/' } },
  { demo: 'shield', tag: '🛡️ MÁS SEGURA', title: 'Te avisa si alguien intentó entrar', text: 'Si alguien pone mal tu PIN, al abrir te contamos cuántas veces y a qué hora. Y con PIN activo, tus saldos se ocultan al cambiar de app.', cta: { label: 'Activar PIN', to: '/ajustes' } },
  { demo: 'stars', tag: '😍 CALIFÍCANOS', title: 'Desliza y Kai cambia de cara', text: 'Calificar ahora es deslizar: Kai se pone triste o feliz contigo. Puedes marcar lo que te gusta o dictar tu comentario.', cta: { label: 'Calificar', to: '#calificar' } },
  { demo: 'support', tag: '☕ APÓYANOS', title: 'Más fácil apoyar', text: 'Eliges el valor, la llave se copia sola y abres tu banco con un toque. La app sigue gratis: es voluntario.', cta: { label: 'Apoyar', to: '#apoyar' } },
];

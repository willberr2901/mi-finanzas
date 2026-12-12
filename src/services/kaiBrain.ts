/**
 * ════════════════════════════════════════════════════════════════════
 * 🧠 CEREBRO DE KAI (chat, V3 ronda 2)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: entiende preguntas comunes ("¿qué deudas tengo?", "¿cuánto
 *   puedo gastar hoy?", "¿qué falta del mercado?", "¿cuándo me pagan?"…)
 *   y responde con TUS datos, con una lista y botones para actuar.
 * Todo pasa en el celular: no se envía nada a ningún servidor.
 * Preguntas fuera de la app (clima, noticias…) todavía no: Kai lo dice.
 * Dónde se ve: pages/KaiPage.tsx (/kai).
 * Pruebas: src/__tests__/kaiBrain.test.ts
 * ════════════════════════════════════════════════════════════════════
 */
import { formatCOP } from '../utils/format';

export type Intent = 'deudas' | 'hoy' | 'semana' | 'mes' | 'mercado' | 'meDeben' | 'nomina' | 'metas' | 'hola' | 'gracias' | 'desconocido';

export interface KaiRow { emoji: string; name: string; sub: string; amount: string; tone?: 'bad' | 'ok' }
export interface KaiAction { label: string; to?: string; event?: 'gasto' | 'ingreso' | 'voz' }
export interface KaiAnswer { intent: Intent; text: string; rows?: KaiRow[]; tip?: string; actions?: KaiAction[]; mood: 'feliz' | 'hablando' | 'preocupado' | 'celebra' | 'pensando' }

export interface BrainBill { name: string; kind: 'fijo' | 'tarjeta' | 'deuda'; amount: number; daysLeft: number; paid: boolean; minimum?: number; total?: number; installments?: [number, number] }
export interface BrainData {
  name?: string | null;
  base: number; perDayAllowed: number; left: number; daysLeft: number; expense: number;
  bills: BrainBill[];
  loans: { person: string; dir: 'debo' | 'meDeben'; left: number; due?: string }[];
  market: { pending: { name: string; qty: number; price: number | null }[]; estimate: number; unknown: number; budget: number };
  goals: { name: string; current: number; target: number }[];
  payroll: { payDate: Date; net?: number } | null;
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[¿?¡!.,]/g, ' ');

const WORDS: [Intent, string[]][] = [
  ['meDeben', ['me deben', 'me debe', 'cobrar', 'quien me']],
  ['deudas', ['deuda', 'debo', 'tarjeta', 'credito', 'cuota', 'prestamo']],
  ['semana', ['vence', 'semana', 'pagar esta', 'pagos', 'facturas']],
  ['hoy', ['gastar hoy', 'puedo gastar', 'cuanto gasto', 'hoy']],
  ['mes', ['como voy', 'mes', 'resumen', 'balance']],
  ['mercado', ['mercado', 'lista', 'falta', 'comprar', 'super']],
  ['nomina', ['pagan', 'nomina', 'sueldo', 'salario', 'quincena', 'prima']],
  ['metas', ['meta', 'ahorro', 'ahorrar', 'alcancia']],
  ['gracias', ['gracias', 'listo', 'chao']],
  ['hola', ['hola', 'buenas', 'que puedes', 'ayuda', 'que sabes']],
];

/** Adivina qué quiere saber la persona a partir de lo que escribió o dijo. */
export function matchIntent(text: string): Intent {
  const t = ` ${norm(text)} `;
  for (const [intent, words] of WORDS) if (words.some(w => t.includes(` ${w}`) || t.includes(w))) return intent;
  return 'desconocido';
}

const when = (d: number) => (d < 0 ? `venció hace ${-d} día${d === -1 ? '' : 's'}` : d === 0 ? 'vence hoy' : d === 1 ? 'vence mañana' : `vence en ${d} días`);

export function answer(intent: Intent, d: BrainData): KaiAnswer {
  const hi = d.name ? `${d.name}, ` : '';
  switch (intent) {
    case 'deudas': {
      const debts = d.bills.filter(b => b.kind !== 'fijo');
      const owed = d.loans.filter(l => l.dir === 'debo' && l.left > 0);
      if (!debts.length && !owed.length) return { intent, mood: 'celebra', text: `${hi}no tienes deudas anotadas. ¡Muy bien!`, actions: [{ label: 'Agregar una deuda', to: '/pagos' }] };
      const rows: KaiRow[] = [
        ...debts.map(b => ({
          emoji: b.kind === 'tarjeta' ? '💳' : '🏦', name: b.name,
          sub: b.paid ? 'Pagada este mes ✓' : b.kind === 'tarjeta' && b.minimum ? `${when(b.daysLeft)} · mínimo ${formatCOP(b.minimum)}` : b.installments ? `Cuota ${b.installments[0]} de ${b.installments[1]} · ${when(b.daysLeft)}` : when(b.daysLeft),
          amount: formatCOP(b.total ?? b.amount), tone: (!b.paid && b.daysLeft <= 3 ? 'bad' : undefined) as KaiRow['tone'],
        })),
        ...owed.map(l => ({ emoji: '🤝', name: l.person, sub: 'Préstamo personal', amount: formatCOP(l.left) })),
      ];
      const next = debts.filter(b => !b.paid).sort((a, b) => a.daysLeft - b.daysLeft)[0];
      const n = rows.length;
      return {
        intent, mood: next && next.daysLeft <= 3 ? 'preocupado' : 'hablando',
        text: `Tienes ${n} deuda${n === 1 ? '' : 's'}${next ? `. La más cercana: ${next.name}, que ${when(next.daysLeft)}` : ''}.`,
        rows: rows.slice(0, 5),
        tip: next && next.kind === 'tarjeta' && next.minimum && next.total && next.total > next.minimum ? 'Si puedes, paga más que el mínimo: lo que quede genera intereses el próximo mes.' : undefined,
        actions: [{ label: 'Ver mis pagos', to: '/pagos' }, ...(debts.some(b => b.kind === 'tarjeta') ? [{ label: 'Mis tarjetas', to: '/tarjetas' }] : []), ...(owed.length ? [{ label: 'Préstamos', to: '/prestamos' }] : [])],
      };
    }
    case 'meDeben': {
      const them = d.loans.filter(l => l.dir === 'meDeben' && l.left > 0);
      if (!them.length) return { intent, mood: 'feliz', text: 'Nadie te debe plata ahora mismo.', actions: [{ label: 'Anotar un préstamo', to: '/prestamos' }] };
      const total = them.reduce((a, l) => a + l.left, 0);
      return { intent, mood: 'hablando', text: `Te deben ${formatCOP(total)} entre ${them.length} persona${them.length === 1 ? '' : 's'}.`, rows: them.slice(0, 5).map(l => ({ emoji: '🤝', name: l.person, sub: l.due ? `Quedó en pagar el ${l.due.split('-').reverse().slice(0, 2).join('/')}` : 'Sin fecha', amount: formatCOP(l.left) })), actions: [{ label: 'Ver préstamos', to: '/prestamos' }] };
    }
    case 'hoy':
      if (d.base <= 0) return { intent, mood: 'pensando', text: 'Todavía no sé cuánto te entra al mes. Dime tu sueldo y te digo cuánto puedes gastar cada día.', actions: [{ label: 'Armar mi presupuesto', to: '/ajustes' }] };
      if (d.left < 0) return { intent, mood: 'preocupado', text: `Este ciclo ya vas ${formatCOP(-d.left)} por encima. Hoy lo ideal es no gastar más de lo necesario.`, tip: 'Revisa en Finanzas en qué se fue más plata; ahí ves qué puedes recortar.', actions: [{ label: 'Ver mis gastos', to: '/finanzas' }] };
      return { intent, mood: 'feliz', text: `${hi}hoy puedes gastar hasta ${formatCOP(d.perDayAllowed)} sin salirte de tu plan. Te quedan ${formatCOP(d.left)} para ${d.daysLeft + 1} días.`, actions: [{ label: 'Anotar un gasto', event: 'gasto' }, { label: 'Ver mis gastos', to: '/finanzas' }] };
    case 'semana': {
      const soon = d.bills.filter(b => !b.paid && b.daysLeft <= 7).sort((a, b) => a.daysLeft - b.daysLeft);
      if (!soon.length) return { intent, mood: 'feliz', text: 'Esta semana no te vence ningún pago. ¡Tranquilo!', actions: [{ label: 'Ver calendario', to: '/pagos' }] };
      const total = soon.reduce((a, b) => a + (b.minimum ?? b.amount), 0);
      return { intent, mood: soon[0].daysLeft <= 1 ? 'preocupado' : 'hablando', text: `Esta semana vence${soon.length > 1 ? 'n' : ''} ${soon.length} pago${soon.length === 1 ? '' : 's'} por ${formatCOP(total)}.`, rows: soon.slice(0, 5).map(b => ({ emoji: b.kind === 'tarjeta' ? '💳' : b.kind === 'deuda' ? '🏦' : '🧾', name: b.name, sub: when(b.daysLeft), amount: formatCOP(b.minimum ?? b.amount), tone: (b.daysLeft <= 1 ? 'bad' : undefined) as KaiRow['tone'] })), actions: [{ label: 'Ir a pagos', to: '/pagos' }] };
    }
    case 'mes':
      if (d.base <= 0) return { intent, mood: 'hablando', text: `Este mes llevas ${formatCOP(d.expense)} en gastos. Si me dices tu sueldo, te digo si vas bien.`, actions: [{ label: 'Ver análisis', to: '/analisis' }] };
      return d.left >= 0
        ? { intent, mood: 'feliz', text: `Vas bien: llevas ${formatCOP(d.expense)} gastados y te quedan ${formatCOP(d.left)} para ${d.daysLeft + 1} días.`, actions: [{ label: 'Ver análisis', to: '/analisis' }] }
        : { intent, mood: 'preocupado', text: `Este mes vamos justos: te pasaste ${formatCOP(-d.left)}. Lo ajustamos juntos.`, tip: 'Mira las categorías que más subieron y ponles un límite en Ajustes → Presupuestos.', actions: [{ label: 'Ver análisis', to: '/analisis' }] };
    case 'mercado': {
      const p = d.market.pending;
      if (!p.length) return { intent, mood: 'feliz', text: 'Tu lista del mercado está al día: no falta nada.', actions: [{ label: 'Abrir mercado', to: '/mercado' }] };
      const extra = d.market.unknown ? ` (${d.market.unknown} sin precio conocido)` : '';
      return {
        intent, mood: 'hablando',
        text: `Faltan ${p.length} cosa${p.length === 1 ? '' : 's'}. Con tus precios anteriores serían unos ${formatCOP(d.market.estimate)}${extra}.`,
        rows: p.slice(0, 5).map(i => ({ emoji: '🛒', name: i.name, sub: i.price ? `Última vez ${formatCOP(i.price)}` : 'Sin precio aún', amount: i.price ? formatCOP(i.price * i.qty) : '—' })),
        tip: d.market.budget > 0 && d.market.estimate > d.market.budget ? `Ojo: se pasa de tu presupuesto de ${formatCOP(d.market.budget)}.` : undefined,
        actions: [{ label: 'Abrir mercado', to: '/mercado' }],
      };
    }
    case 'nomina': {
      if (!d.payroll) return { intent, mood: 'pensando', text: 'Todavía no tengo tu contrato. Configúralo en Mi nómina y te digo cuándo y cuánto te pagan.', actions: [{ label: 'Abrir Mi nómina', to: '/nomina' }] };
      const days = Math.max(0, Math.ceil((d.payroll.payDate.getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000));
      const date = d.payroll.payDate.toLocaleDateString('es-CO', { day: 'numeric', month: 'long' });
      return { intent, mood: 'feliz', text: `Te pagan el ${date}${days === 0 ? ', hoy' : `, en ${days} día${days === 1 ? '' : 's'}`}.${d.payroll.net ? ` Estimo ${formatCOP(d.payroll.net)}.` : ''}`, actions: [{ label: 'Abrir Mi nómina', to: '/nomina' }] };
    }
    case 'metas': {
      if (!d.goals.length) return { intent, mood: 'pensando', text: 'No tienes metas de ahorro todavía. ¿Creamos una?', actions: [{ label: 'Crear una meta', to: '/finanzas?tab=metas' }] };
      return { intent, mood: 'feliz', text: `Tienes ${d.goals.length} meta${d.goals.length === 1 ? '' : 's'}. Llevas ${formatCOP(d.goals.reduce((a, g) => a + g.current, 0))} ahorrados.`, rows: d.goals.slice(0, 5).map(g => ({ emoji: '🎯', name: g.name, sub: `${g.target ? Math.round((g.current / g.target) * 100) : 0} % de ${formatCOP(g.target)}`, amount: formatCOP(g.current) })), actions: [{ label: 'Ver metas', to: '/finanzas?tab=metas' }] };
    }
    case 'gracias': return { intent, mood: 'celebra', text: '¡Con gusto! Aquí estoy cuando me necesites.' };
    case 'hola': return { intent, mood: 'feliz', text: `¡Hola${d.name ? `, ${d.name}` : ''}! Pregúntame por tus deudas, cuánto puedes gastar hoy, el mercado, tus pagos de la semana, tu nómina o tus metas.` };
    default: return { intent: 'desconocido', mood: 'pensando', text: 'Todavía no sé responder eso. Por ahora te ayudo con lo que tienes en la app: deudas, gastos, pagos, mercado, nómina y metas.', tip: 'Las preguntas de afuera (como el clima o noticias) vendrán más adelante.' };
  }
}

export const QUICK_ASKS: { label: string; intent: Intent }[] = [
  { label: '¿Qué deudas tengo?', intent: 'deudas' },
  { label: '¿Cuánto puedo gastar hoy?', intent: 'hoy' },
  { label: '¿Qué vence esta semana?', intent: 'semana' },
  { label: '¿Qué falta del mercado?', intent: 'mercado' },
  { label: '¿Cuándo me pagan?', intent: 'nomina' },
  { label: '¿Quién me debe?', intent: 'meDeben' },
  { label: '¿Cómo voy este mes?', intent: 'mes' },
  { label: '¿Cómo van mis metas?', intent: 'metas' },
];

/**
 * ════════════════════════════════════════════════════════════════════
 * 💳 TARJETAS Y CRÉDITOS POR FECHA DE CORTE (v1.22)
 * ────────────────────────────────────────────────────────────────────
 * Antes una tarjeta era "un pago del mes" con un valor que se repetía (por eso
 * aparecían valores de meses anteriores). Ahora:
 *   • Cada tarjeta/crédito tiene DÍA DE CORTE y DÍA LÍMITE de pago.
 *   • En cada corte llega un EXTRACTO (pago total y mínimo) → tabla `statements`.
 *   • El pago se amarra a ESE extracto (no al mes del calendario).
 *   • Con el hogar se comparte solo el extracto actual (debtSync → 'e:').
 * Ejemplo: corte 20 nov → paga antes del 5 dic. Ese extracto es "el de noviembre".
 * ════════════════════════════════════════════════════════════════════
 */
import { db, type Bill, type Statement } from '../utils/database';

const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromIso = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dayIn = (y: number, m: number, day: number) => new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()));
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** ¿Esta deuda usa el ciclo por corte? */
export const usesCycle = (b: Bill) => (b.kind === 'tarjeta' || b.kind === 'deuda') && !!b.cutDay && b.cutDay >= 1 && b.cutDay <= 31;

/** Fecha límite de pago para un corte: el siguiente "dueDay" después del corte. */
export const dueAfterCut = (cut: Date, dueDay: number) => {
  const same = dayIn(cut.getFullYear(), cut.getMonth(), dueDay);
  return same > cut ? same : dayIn(cut.getFullYear(), cut.getMonth() + 1, dueDay);
};

/** Ciclo vigente en una fecha: el último corte que ya pasó (o es hoy) y su fecha límite. */
export function cycleAt(b: Bill, ref = new Date()) {
  const r = startOfDay(ref);
  let cut = dayIn(r.getFullYear(), r.getMonth(), b.cutDay!);
  if (cut > r) cut = dayIn(r.getFullYear(), r.getMonth() - 1, b.cutDay!);
  const due = dueAfterCut(cut, b.dueDay);
  const nextCut = dayIn(cut.getFullYear(), cut.getMonth() + 1, b.cutDay!);
  const daysToDue = Math.round((due.getTime() - r.getTime()) / 86400000);
  const span = Math.max(1, Math.round((due.getTime() - cut.getTime()) / 86400000));
  const progress = Math.min(1, Math.max(0, 1 - daysToDue / span)); // 0 recién cortó → 1 vence hoy
  return { cut, due, nextCut, cutIso: iso(cut), dueIso: iso(due), daysToDue, progress, period: iso(cut).slice(0, 7) };
}

export const statementFor = (billId: string, cutIso: string) => db.statements.where('[billId+cutDate]').equals([billId, cutIso]).first();
export const statementsOf = async (billId: string) => (await db.statements.where('billId').equals(billId).toArray()).sort((a, b) => b.cutDate.localeCompare(a.cutDate));

/** Guarda (o corrige) el extracto de un corte. */
export async function saveStatement(b: Bill, data: { cutDate: string; dueDate: string; total: number; minimum?: number }, by?: string): Promise<Statement> {
  const cur = await statementFor(b.id, data.cutDate);
  const st: Statement = cur
    ? { ...cur, ...data }
    : { id: crypto.randomUUID(), billId: b.id, paid: 0, createdAt: Date.now(), ...data, ...(by ? { by } : {}) };
  await db.statements.put(st);
  if (b.shared) (await import('./household/debtSync')).shareStatement(b, st);
  window.dispatchEvent(new Event('mf:data-changed'));
  return st;
}

/** Suma un pago al extracto (lo llama billsService.payBill). */
export async function addPaidToStatement(b: Bill, cutIso: string, amount: number) {
  const st = await statementFor(b.id, cutIso);
  if (!st) return;
  const upd = { ...st, paid: st.paid + amount, paidAt: Date.now() };
  await db.statements.put(upd);
  if (b.shared) (await import('./household/debtSync')).shareStatement(b, upd);
}
export async function removePaidFromStatement(b: Bill, cutIso: string, amount: number) {
  const st = await statementFor(b.id, cutIso);
  if (st) await db.statements.put({ ...st, paid: Math.max(0, st.paid - amount) });
}

/** Cómo quedó un extracto: pagado total, solo mínimo, abono parcial o pendiente. */
export type StatementState = 'total' | 'minimo' | 'parcial' | 'pendiente';
export const stateOf = (st: Statement): StatementState =>
  st.paid >= st.total - 1 ? 'total' : st.minimum && st.paid >= st.minimum ? 'minimo' : st.paid > 0 ? 'parcial' : 'pendiente';

/** Tarjetas a las que ya les pasó el corte y no tienen extracto (para que Kai pregunte). */
export async function missingStatements(ref = new Date()) {
  const bills = (await db.bills.toArray()).filter(b => b.active && usesCycle(b) && b.kind === 'tarjeta');
  const out: { bill: Bill; cycle: ReturnType<typeof cycleAt> }[] = [];
  for (const b of bills) {
    const c = cycleAt(b, ref);
    if (c.daysToDue >= 0 && !(await statementFor(b.id, c.cutIso))) out.push({ bill: b, cycle: c });
  }
  return out;
}

// ═══ Colores y diseños (sin logos: la persona elige el parecido a su tarjeta) ═══
export const CARD_COLORS: Record<string, [string, string]> = {
  morado: ['#5B21B6', '#9333EA'], amarillo: ['#B45309', '#FBBF24'], rojo: ['#BE123C', '#FB7185'], turquesa: ['#0F766E', '#2DD4BF'],
  azul: ['#1D4ED8', '#60A5FA'], verde: ['#166534', '#4ADE80'], negro: ['#111827', '#4B5563'], naranja: ['#C2410C', '#FB923C'],
  rosado: ['#9D174D', '#F472B6'], cian: ['#0E7490', '#22D3EE'], dorado: ['#713F12', '#CA8A04'], plata: ['#6B7280', '#D1D5DB'],
};
export const CARD_PATTERNS: Record<NonNullable<Bill['pattern']>, string> = {
  ondas: 'radial-gradient(circle at 120% -20%,rgba(255,255,255,.2) 0 30%,transparent 31%),radial-gradient(circle at -20% 120%,rgba(0,0,0,.2) 0 35%,transparent 36%)',
  lineas: 'repeating-linear-gradient(135deg,rgba(255,255,255,.08) 0 6px,transparent 6px 16px)',
  puntos: 'radial-gradient(rgba(255,255,255,.16) 1.5px,transparent 1.6px) 0 0/10px 10px',
  brillo: 'linear-gradient(115deg,transparent 40%,rgba(255,255,255,.19) 50%,transparent 60%)',
};
const AUTO = Object.keys(CARD_COLORS);
/** Color por defecto estable (si la persona no eligió uno). */
export const colorOf = (b: Bill) => CARD_COLORS[b.color ?? ''] ?? CARD_COLORS[AUTO[[...b.id].reduce((a, c) => a + c.charCodeAt(0), 0) % AUTO.length]];
export const cardBackground = (b: Bill) => {
  const [a, c] = colorOf(b);
  return `${CARD_PATTERNS[b.pattern ?? 'ondas']},linear-gradient(135deg,${a},${c})`;
};

import { describe, it, expect } from 'vitest';
import { cycleAt, dueAfterCut, stateOf, usesCycle } from '../services/cardCycle';
import { statusFor } from '../services/billsService';
import type { Bill, Statement } from '../utils/database';

const card = (cutDay: number, dueDay: number): Bill => ({ id: 'c1', name: 'Tarjeta', kind: 'tarjeta', category: 'Deudas', amount: 999999, dueDay, cutDay, owner: 'yo', active: true, createdAt: 0 });
const d = (s: string) => { const [y, m, dd] = s.split('-').map(Number); return new Date(y, m - 1, dd); };

describe('Tarjetas por fecha de corte', () => {
  it('corte 20 → paga el 5 del mes siguiente', () => {
    const c = cycleAt(card(20, 5), d('2026-11-22'));
    expect(c.cutIso).toBe('2026-11-20'); expect(c.dueIso).toBe('2026-12-05'); expect(c.period).toBe('2026-11');
  });
  it('corte 15 → paga el 30 del mismo mes', () => {
    const c = cycleAt(card(15, 30), d('2026-11-22'));
    expect(c.cutIso).toBe('2026-11-15'); expect(c.dueIso).toBe('2026-11-30'); expect(c.daysToDue).toBe(8);
  });
  it('antes del corte sigue el ciclo anterior', () => {
    const c = cycleAt(card(20, 5), d('2026-11-03'));
    expect(c.cutIso).toBe('2026-10-20'); expect(c.dueIso).toBe('2026-11-05');
  });
  it('corte 31 en febrero se ajusta al último día', () => {
    expect(cycleAt(card(31, 15), d('2027-03-05')).cutIso).toBe('2027-02-28');
    expect(dueAfterCut(d('2027-02-28'), 31).getDate()).toBe(31);
  });
  it('sin extracto: no trae valores viejos (queda en 0 y pide el extracto)', () => {
    const s = statusFor(card(20, 5), [], d('2026-11-22'), []);
    expect(s.bill.amount).toBe(0); expect(s.needsStatement).toBe(true); expect(s.paid).toBe(false);
  });
  it('con extracto: el valor es el del extracto y el pago mínimo lo deja al día', () => {
    const st: Statement = { id: 's', billId: 'c1', cutDate: '2026-11-20', dueDate: '2026-12-05', total: 640000, minimum: 96000, paid: 96000, createdAt: 0 };
    const s = statusFor(card(20, 5), [], d('2026-11-22'), [st]);
    expect(s.bill.amount).toBe(640000); expect(s.paid).toBe(true); expect(stateOf(st)).toBe('minimo');
    expect(stateOf({ ...st, paid: 640000 })).toBe('total'); expect(stateOf({ ...st, paid: 0 })).toBe('pendiente');
  });
  it('pagos fijos no usan corte', () => {
    expect(usesCycle({ ...card(20, 5), kind: 'fijo' })).toBe(false);
  });
});

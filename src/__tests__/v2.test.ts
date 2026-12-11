import { describe, it, expect } from 'vitest';
import { timeAgo, cumulativeSpend } from '../components/v2/timeAgo';
import { pressKey } from '../components/quick/keypad';
import { speakable } from '../services/voice/kaiVoice';
import { weekSeries } from '../components/v2/WeekBars';
import { householdMembers, marketSpentThisMonth } from '../components/v2/householdStats';

describe('Diseño V2', () => {
  it('dice hace cuánto pasó algo en palabras simples', () => {
    const now = 1_800_000_000_000;
    expect(timeAgo(now - 20_000, now)).toBe('hace un momento');
    expect(timeAgo(now - 5 * 60_000, now)).toBe('hace 5 min');
    expect(timeAgo(now - 2 * 3600_000, now)).toBe('hace 2 h');
    expect(timeAgo(now - 26 * 3600_000, now)).toBe('ayer');
    expect(timeAgo(now - 3 * 86400_000, now)).toBe('hace 3 días');
  });
  it('Kai no lee los emojis en voz alta', () => {
    expect(speakable('¡Vas bien! Puedes gastar $48.000 hoy 💚')).toBe('¡Vas bien! Puedes gastar $48.000 hoy');
    expect(speakable('Recuerda tu ahorro 🐷 ya')).toBe('Recuerda tu ahorro ya');
  });
  it('suma los gastos de cada uno de los últimos 7 días', () => {
    const today = new Date(2026, 11, 10);
    const tx = [
      { date: '2026-12-10', type: 'expense', amount: 5000 },
      { date: '2026-12-10', type: 'expense', amount: 2000 },
      { date: '2026-12-09', type: 'income', amount: 900000 },
      { date: '2026-12-04', type: 'expense', amount: 1000 },
      { date: '2026-12-03', type: 'expense', amount: 99999 },
    ];
    const w = weekSeries(tx, 'expense', today);
    expect(w).toHaveLength(7);
    expect(w[6]).toMatchObject({ label: 'Hoy', total: 7000 });
    expect(w[0]).toMatchObject({ key: '2026-12-04', total: 1000 });
    expect(weekSeries(tx, 'income', today)[5].total).toBe(900000);
  });
  it('reparte el mercado entre las personas del hogar, tú primero', () => {
    const items = [
      { addedBy: 'Yulieth', checkedBy: 'Gato' },
      { addedBy: 'Yulieth' },
      { addedBy: 'Gato', checkedBy: 'Yulieth' },
      {},
    ];
    const m = householdMembers(items, 'Gato');
    expect(m.map(x => x.name)).toEqual(['Gato', 'Yulieth']);
    expect(m[0].actions).toBe(2);
    expect(Math.round(m[1].share)).toBe(60);
    expect(householdMembers([], 'Gato')).toEqual([{ name: 'Gato', actions: 0, share: 0 }]);
  });
  it('suma solo las compras de mercado de este mes', () => {
    const trips = [{ date: '2026-12-02', total: 120000 }, { date: '2026-12-09T10:00', total: 30000 }, { date: '2026-11-30', total: 99999 }];
    expect(marketSpentThisMonth(trips, new Date(2026, 11, 10))).toBe(150000);
  });
  it('acumula lo gastado día a día en el ciclo, sin contar ingresos ni días fuera', () => {
    const tx = [
      { date: '2026-12-01', type: 'expense', amount: 1000 },
      { date: '2026-12-03', type: 'expense', amount: 500 },
      { date: '2026-12-03', type: 'income', amount: 9999 },
      { date: '2026-11-30', type: 'expense', amount: 7777 },
    ];
    expect(cumulativeSpend(tx, new Date(2026, 11, 1), 4)).toEqual([1000, 1000, 1500, 1500]);
  });
  it('el teclado del registro escribe y borra el valor', () => {
    let v = 0;
    for (const k of ['2', '4', '5', '000']) v = pressKey(v, k);
    expect(v).toBe(245000);
    expect(pressKey(v, 'del')).toBe(24500);
    expect(pressKey(0, '0')).toBe(0);
    expect(pressKey(0, '000')).toBe(0);
    expect(pressKey(1234567890, '1')).toBe(1234567890);
  });
});

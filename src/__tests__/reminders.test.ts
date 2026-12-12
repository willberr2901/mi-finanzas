import { describe, it, expect } from 'vitest';
import { occursOn, timeLabel, type Reminder } from '../services/remindersService';

const r = (repeat: Reminder['repeat'], date = '2026-12-11'): Reminder => ({ id: 'x', title: 'Pagar el agua', date, time: '19:00', repeat, on: true, emoji: '💧', createdAt: 0 });
const day = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

describe('Recordatorios: qué día tocan', () => {
  it('una vez: solo ese día', () => {
    expect(occursOn(r('una'), day('2026-12-11'))).toBe(true);
    expect(occursOn(r('una'), day('2026-12-12'))).toBe(false);
  });
  it('nunca antes de empezar', () => expect(occursOn(r('diario'), day('2026-12-10'))).toBe(false));
  it('semanal: mismo día de la semana', () => {
    expect(occursOn(r('semanal'), day('2026-12-18'))).toBe(true);
    expect(occursOn(r('semanal'), day('2026-12-19'))).toBe(false);
  });
  it('mensual: el 31 cae el último día de meses cortos', () => {
    expect(occursOn(r('mensual', '2026-12-31'), day('2027-02-28'))).toBe(true);
    expect(occursOn(r('mensual', '2026-12-31'), day('2027-02-27'))).toBe(false);
  });
  it('hora en formato de Colombia', () => {
    expect(timeLabel('19:00')).toBe('7:00 p. m.');
    expect(timeLabel('00:30')).toBe('12:30 a. m.');
  });
});

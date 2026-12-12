import { describe, it, expect } from 'vitest';
import { matchIntent, answer, type BrainData } from '../services/kaiBrain';

const base: BrainData = {
  name: 'Gato', base: 2000000, perDayAllowed: 45000, left: 900000, daysLeft: 19, expense: 1100000,
  bills: [
    { name: 'Visa', kind: 'tarjeta', amount: 210000, daysLeft: 2, paid: false, minimum: 210000, total: 1450000 },
    { name: 'Internet', kind: 'fijo', amount: 98000, daysLeft: 5, paid: false },
    { name: 'Moto', kind: 'deuda', amount: 310000, daysLeft: 9, paid: false, installments: [14, 36] },
  ],
  loans: [{ person: 'Yeimmy', dir: 'meDeben', left: 300000 }, { person: 'Juan', dir: 'debo', left: 50000 }],
  market: { pending: [{ name: 'Leche', qty: 2, price: 4300 }], estimate: 8600, unknown: 0, budget: 600000 },
  goals: [{ name: 'Viaje', current: 500000, target: 2000000 }],
  payroll: { payDate: new Date(Date.now() + 5 * 86400000), net: 2184300 },
};

describe('Kai: entiende la pregunta', () => {
  it('reconoce las preguntas comunes', () => {
    expect(matchIntent('¿Qué deudas tengo?')).toBe('deudas');
    expect(matchIntent('quién me debe plata')).toBe('meDeben');
    expect(matchIntent('¿Cuánto puedo gastar hoy?')).toBe('hoy');
    expect(matchIntent('qué vence esta semana')).toBe('semana');
    expect(matchIntent('¿qué falta del mercado?')).toBe('mercado');
    expect(matchIntent('¿cuándo me pagan?')).toBe('nomina');
    expect(matchIntent('cómo van mis metas de ahorro')).toBe('metas');
    expect(matchIntent('qué clima hace')).toBe('desconocido');
  });
});

describe('Kai: responde con los datos', () => {
  it('lista deudas (sin pagos fijos) y préstamos que debo', () => {
    const a = answer('deudas', base);
    expect(a.rows?.map(r => r.name)).toEqual(['Visa', 'Moto', 'Juan']);
    expect(a.text).toContain('Visa');
    expect(a.mood).toBe('preocupado');
  });
  it('dice cuánto puede gastar hoy', () => {
    expect(answer('hoy', base).text).toContain('$');
    expect(answer('hoy', { ...base, base: 0 }).mood).toBe('pensando');
  });
  it('lo que vence en 7 días, el más cercano primero', () => {
    const a = answer('semana', base);
    expect(a.rows?.[0].name).toBe('Visa');
    expect(a.rows?.length).toBe(2);
  });
  it('mercado con el total estimado', () => {
    expect(answer('mercado', base).text).toContain('Faltan 1 cosa');
  });
  it('pregunta desconocida no inventa', () => {
    expect(answer('desconocido', base).text).toContain('Todavía no sé');
  });
});

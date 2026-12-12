import { describe, it, expect } from 'vitest';
import { searchEntries, plain } from '../components/menu/menuSearch';

const E = [
  { id: 'finanzas', label: 'Finanzas', words: 'gasto ingreso metas' },
  { id: 'pagos', label: 'Pagos y deudas', words: 'arriendo tarjeta cuota' },
  { id: 'prestamos', label: 'Préstamos', words: 'me deben debo abono' },
  { id: 'nomina', label: 'Mi nómina', words: 'sueldo prima cesantías' },
];

describe('Buscador del menú', () => {
  it('quita tildes y mayúsculas', () => { expect(plain('  Préstamos ')).toBe('prestamos'); });
  it('encuentra por nombre sin tildes', () => { expect(searchEntries(E, 'prestamo').map(e => e.id)).toEqual(['prestamos']); });
  it('encuentra por palabra clave', () => { expect(searchEntries(E, 'Prima')[0].id).toBe('nomina'); });
  it('primero lo que empieza por lo buscado', () => {
    const r = searchEntries([{ id: 'a', label: 'Otra', words: 'pagos' }, ...E], 'pag');
    expect(r[0].id).toBe('pagos');
  });
  it('varias palabras: todas deben aparecer', () => {
    expect(searchEntries(E, 'cuota tarjeta').map(e => e.id)).toEqual(['pagos']);
    expect(searchEntries(E, 'cuota sueldo')).toEqual([]);
  });
  it('vacío no devuelve nada', () => { expect(searchEntries(E, '   ')).toEqual([]); });
});

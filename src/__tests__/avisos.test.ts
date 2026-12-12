import { describe, it, expect } from 'vitest';
import { groupTitle, groupMessage } from '../services/notificationService';

describe('avisos que se juntan', () => {
  it('pone el título en plural con el número', () => {
    expect(groupTitle('Pago registrado', 2)).toBe('2 pagos registrados');
    expect(groupTitle('Producto agregado', 3)).toBe('3 productos agregados');
    expect(groupTitle('Gasto registrado', 4)).toBe('4 gastos registrados');
  });
  it('deja igual un título que no se puede pasar a plural', () => {
    expect(groupTitle('No se pudo guardar', 2)).toBe('No se pudo guardar');
  });
  it('junta nombres y suma valores', () => {
    expect(groupMessage(['Arriendo: $700.000 quedó como gasto en Finanzas', 'Sistecredito: $397.446 quedó como gasto en Finanzas']))
      .toBe('Arriendo y Sistecredito · $1.097.446');
    expect(groupMessage(['Arroz · $4.600', 'Leche · $4.150', 'Huevos · $15.900', 'Pan · $3.000'])).toBe('Arroz, Leche y 2 más · $27.650');
  });
  it('si no hay valores, muestra el último mensaje', () => {
    expect(groupMessage(['hola', 'chao'])).toBe('chao');
  });
});

// @vitest-environment happy-dom
/**
 * 🛡️ ACTUALIZAR NUNCA BORRA DATOS (v1.23.1)
 * Simula un celular con datos de una versión vieja (base v2, antes de los extractos),
 * abre la app nueva (base v3) y verifica que todo siga ahí.
 * Luego prueba la copia automática: si la base queda vacía, se puede recuperar.
 */
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';

const openRaw = (version: number, up: (d: IDBDatabase) => void) => new Promise<IDBDatabase>((res, rej) => {
  const r = indexedDB.open('MiFinanzasDB', version);
  r.onupgradeneeded = () => up(r.result);
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});

describe('Actualizar la app conserva los datos', () => {
  it('base v2 (versión vieja) → v3 (nueva): movimientos, metas y pagos intactos', async () => {
    // 1) Celular con la versión vieja (Dexie v2 = IndexedDB versión 20)
    const old = await openRaw(20, d => {
      d.createObjectStore('transactions', { keyPath: 'id', autoIncrement: true }).createIndex('date', 'date');
      d.createObjectStore('goals', { keyPath: 'id', autoIncrement: true });
      d.createObjectStore('settings', { keyPath: 'id', autoIncrement: true });
      d.createObjectStore('bills', { keyPath: 'id' });
      d.createObjectStore('billPayments', { keyPath: 'id' });
    });
    await new Promise<void>((res, rej) => {
      const tx = old.transaction(['transactions', 'goals', 'bills'], 'readwrite');
      tx.objectStore('transactions').put({ id: 't1', type: 'expense', category: 'Mercado', amount: 86000, date: '2026-11-30', description: 'D1' });
      tx.objectStore('transactions').put({ id: 't2', type: 'income', category: 'Sueldo', amount: 1900000, date: '2026-11-30', description: 'Sueldo' });
      tx.objectStore('goals').put({ id: 'g1', name: 'Cartagena', targetAmount: 3000000, currentAmount: 1860000, deadline: '2027-06-30', createdAt: '2026-01-01' });
      tx.objectStore('bills').put({ id: 'b1', name: 'Arriendo', kind: 'fijo', amount: 1200000, dueDay: 5, active: true });
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    });
    old.close();
    localStorage.setItem('mf_payroll_v1', JSON.stringify({ profile: { contract: 'indefinido', salary: 1900000 }, months: {} }));

    // 2) Llega la actualización: la app nueva abre la base
    const { db } = await import('../utils/database');
    await db.open();
    expect(db.verno).toBe(3);
    expect(await db.transactions.count()).toBe(2);
    expect((await db.goals.get('g1'))?.name).toBe('Cartagena');
    expect((await db.bills.get('b1'))?.amount).toBe(1200000);
    expect(await db.statements.count()).toBe(0); // tabla nueva, vacía
    expect(localStorage.getItem('mf_payroll_v1')).toContain('1900000');
  });

  it('copia automática: si la base queda vacía, se recupera todo', async () => {
    const { db } = await import('../utils/database');
    const guard = await import('../services/dataGuard');
    expect(await guard.snapshotNow()).toBe(true);
    // Algo borra la base (simula el celular limpiando datos)
    await db.transactions.clear(); await db.goals.clear(); await db.bills.clear();
    localStorage.removeItem('mf_payroll_v1');
    // Una copia vacía NUNCA reemplaza la buena
    expect(await guard.snapshotNow()).toBe(false);
    const found = await guard.findRecoverable();
    expect(found).not.toBeNull();
    await guard.restoreSnapshot(found!);
    expect(await db.transactions.count()).toBe(2);
    expect((await db.goals.get('g1'))?.currentAmount).toBe(1860000);
    expect(localStorage.getItem('mf_payroll_v1')).toContain('1900000');
    expect(await guard.findRecoverable()).toBeNull(); // ya no está vacía
  });
});

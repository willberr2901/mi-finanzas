/**
 * ════════════════════════════════════════════════════════════════════
 * 🛡️ PROTECCIÓN DE DATOS (v1.23.1)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace:
 *  1. Le pide al celular guardar los datos de forma permanente (no borrarlos si le falta espacio).
 *  2. Guarda una copia automática dentro del celular, en una base aparte:
 *     una vez al día y justo antes de instalar una actualización.
 *  3. Si al abrir la app la base está vacía pero hay copia, ofrece recuperarla.
 * Todo queda en el celular; nada se envía a internet.
 * Dónde se ve: aviso "Encontré tus datos" (DataGuard.tsx) y Ajustes → Tus datos.
 * ════════════════════════════════════════════════════════════════════
 */
import { db } from '../utils/database';
import { collectData, applyData, type DataDump } from './backupService';
import { secureStorage } from '../utils/security';

const SNAP_DB = 'MiFinanzasCopia';
const DAY = 24 * 3600 * 1000;

const openSnap = (): Promise<IDBDatabase | null> => new Promise(resolve => {
  try {
    const req = indexedDB.open(SNAP_DB, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('copias')) req.result.createObjectStore('copias'); };
    req.onsuccess = () => { const d = req.result; d.onversionchange = () => d.close(); resolve(d); };
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
  } catch { resolve(null); }
});

/** Lee un valor guardado con secureStorage a partir del texto crudo de una copia. */
const decode = (raw?: string): any => {
  if (!raw) return null;
  try {
    if (raw.startsWith('u8:')) {
      const bytes = Uint8Array.from(atob(raw.slice(3)), c => c.charCodeAt(0));
      const k = new TextEncoder().encode(secureStorage.ENCRYPT_KEY);
      return JSON.parse(new TextDecoder().decode(bytes.map((b, i) => b ^ k[i % k.length])));
    }
    return JSON.parse(raw);
  } catch { return null; }
};
const sizeOf = (v: any) => (Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 0);

/** Cuántos registros "de la persona" tiene una copia (para saber si vale la pena). */
export const countOf = (d: DataDump | null | undefined) => {
  if (!d) return 0;
  const t = d.tables || {};
  const rows = ['transactions', 'goals', 'bills', 'billPayments', 'statements'].reduce((a, k) => a + (Array.isArray(t[k]) ? t[k].length : 0), 0);
  const st = d.storage || {};
  const P = secureStorage.KEY_PREFIX;
  const market = decode(st[P + 'mf_market_v2']);
  const loans = decode(st[P + 'mf_loans_v1']);
  const payroll = decode(st.mf_payroll_v1);
  return rows + sizeOf(market?.items) + sizeOf(market?.trips) + sizeOf(loans) + (payroll?.profile ? 1 : 0) + sizeOf(payroll?.months);
};

export const readSnapshot = async (): Promise<DataDump | null> => {
  const s = await openSnap(); if (!s) return null;
  return new Promise(resolve => {
    try {
      const r = s.transaction('copias', 'readonly').objectStore('copias').get('ultima');
      r.onsuccess = () => { s.close(); resolve((r.result as DataDump) ?? null); };
      r.onerror = () => { s.close(); resolve(null); };
    } catch { s.close(); resolve(null); }
  });
};

const writeSnapshot = async (d: DataDump) => {
  const s = await openSnap(); if (!s) return false;
  return new Promise<boolean>(resolve => {
    try {
      const tx = s.transaction('copias', 'readwrite');
      tx.objectStore('copias').put(d, 'ultima');
      tx.oncomplete = () => { s.close(); resolve(true); };
      tx.onerror = () => { s.close(); resolve(false); };
    } catch { s.close(); resolve(false); }
  });
};

/**
 * Guarda la copia ahora. Nunca reemplaza una copia con datos por una vacía
 * (así, si algo borró la base, la copia buena se conserva).
 */
export const snapshotNow = async (): Promise<boolean> => {
  try {
    const d = await collectData();
    if (countOf(d) === 0) return false;
    const ok = await writeSnapshot(d);
    if (ok) localStorage.setItem('mf_snap_at', String(Date.now()));
    return ok;
  } catch { return false; }
};

/** Copia diaria (si la última tiene más de 20 horas). */
export const dailySnapshot = async () => {
  const last = Number(localStorage.getItem('mf_snap_at') || 0);
  if (Date.now() - last > DAY * 0.83) await snapshotNow();
};

/** Pide almacenamiento permanente (Android/Chrome lo concede a apps instaladas o muy usadas). */
export const requestPersistence = async (): Promise<boolean | null> => {
  try {
    if (!navigator.storage?.persist) return null;
    if (await navigator.storage.persisted()) return true;
    const ok = await navigator.storage.persist();
    localStorage.setItem('mf_persisted', ok ? '1' : '0');
    return ok;
  } catch { return null; }
};
export const isPersisted = async () => { try { return (await navigator.storage?.persisted?.()) ?? null; } catch { return null; } };

/** ¿La base principal está vacía? */
export const mainIsEmpty = async () => {
  const d = await collectData();
  return countOf(d) === 0;
};

/** Si la app está vacía y hay una copia con datos, la devuelve para ofrecer recuperarla. */
export const findRecoverable = async (): Promise<DataDump | null> => {
  try {
    if (!(await mainIsEmpty())) return null;
    const snap = await readSnapshot();
    return countOf(snap) > 0 ? snap : null;
  } catch { return null; }
};

export const restoreSnapshot = async (d: DataDump) => { await applyData(d); localStorage.setItem('mf_snap_at', String(Date.now())); };

/** Avisa si la base no puede abrir por estar bloqueada (otra pestaña o la actualización). */
export const watchDbBlocked = (onBlocked: () => void) => { db.on('blocked', onBlocked); };

/**
 * ════════════════════════════════════════════════════════════════════
 * 🏠 COMPARTIR MÁS CON EL HOGAR (V3 ronda 2)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: si lo activas, tus pagos fijos, préstamos, metas y
 *   recordatorios se envían (cifrados, por el mismo canal del mercado)
 *   para que la otra persona del hogar los VEA en vivo en su celular.
 *
 * Regla de oro para no perder nada: cada quien es dueño de lo suyo.
 *   • Lo tuyo se queda en tu celular tal cual; aquí solo se manda una COPIA.
 *   • Lo del otro llega a una lista aparte ("Lo que comparte Yulieth"),
 *     nunca se mezcla ni reemplaza tus pagos, préstamos, metas o recordatorios.
 *   • Si apagas un tipo o borras algo, a la otra persona le desaparece
 *     de su vista; en tu celular no se borra nada.
 * Las versiones viejas de la app ignoran estas cajas (clave "s:").
 * Claves locales: mf_share_kinds (qué compartes), mf_share_local (lo que
 * ya mandaste), mf_share_remote (lo que te compartieron).
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useState } from 'react';
import { db } from '../../utils/database';
import { listLoans, leftOf } from '../loansService';
import { listReminders } from '../remindersService';

export type ShareKind = 'pagos' | 'prestamos' | 'metas' | 'recordatorios';
export const SHARE_KINDS: ShareKind[] = ['pagos', 'prestamos', 'metas', 'recordatorios'];

export interface SharedPago { name: string; kind: 'fijo' | 'tarjeta' | 'deuda'; amount: number; dueDay: number; category: string }
export interface SharedPrestamo { person: string; dir: 'debo' | 'meDeben'; amount: number; left: number; due?: string; reason: string }
export interface SharedMeta { name: string; target: number; current: number; deadline: string }
export interface SharedRecordatorio { title: string; date: string; time: string; repeat: string; emoji: string; on: boolean }
type Data = SharedPago | SharedPrestamo | SharedMeta | SharedRecordatorio;

interface LocalDoc { rev: number; hash?: string; deleted?: boolean; kind: ShareKind; data?: Data }
export interface RemoteDoc { rev: number; deleted?: boolean; kind: ShareKind; data?: Data; by: string; at: number }

const KINDS_KEY = 'mf_share_kinds';
const LOCAL_KEY = 'mf_share_local';
const REMOTE_KEY = 'mf_share_remote';
const DEVICE = 'mf_device';
const EVENT = 'mf:shared-changed';

const readJSON = <T,>(k: string, fb: T): T => { try { const v = JSON.parse(localStorage.getItem(k) || ''); return (v ?? fb) as T; } catch { return fb; } };
const writeJSON = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin espacio */ } };
const device = () => localStorage.getItem(DEVICE) || 'este';

// ═══ Qué comparto ═══
export const getShareKinds = (): Record<ShareKind, boolean> => ({ pagos: false, prestamos: false, metas: false, recordatorios: false, ...readJSON<Partial<Record<ShareKind, boolean>>>(KINDS_KEY, {}) });
export const setShareKind = async (k: ShareKind, on: boolean) => {
  writeJSON(KINDS_KEY, { ...getShareKinds(), [k]: on });
  window.dispatchEvent(new Event(EVENT));
  await refreshShared();
};

// ═══ Avisar a householdSync qué cajas cambiaron ═══
type Listener = (keys: string[]) => void;
const listeners = new Set<Listener>();
export const onSharedChange = (fn: Listener) => { listeners.add(fn); return () => listeners.delete(fn); };

export const isSharedKey = (k: string) => k.startsWith('s:');
export const getSharedDoc = (k: string): LocalDoc | null => readJSON<Record<string, LocalDoc>>(LOCAL_KEY, {})[k] ?? null;
export const allSharedKeys = () => Object.keys(readJSON<Record<string, LocalDoc>>(LOCAL_KEY, {}));

/** Lee lo que hay hoy en el celular de cada tipo activado (solo lectura: no cambia nada). */
async function currentItems(kinds: Record<ShareKind, boolean>): Promise<Map<string, { kind: ShareKind; data: Data }>> {
  const out = new Map<string, { kind: ShareKind; data: Data }>();
  const dev = device();
  const put = (kind: ShareKind, id: string, data: Data) => out.set(`s:${kind}:${dev}:${id}`, { kind, data });
  if (kinds.pagos) {
    // Las deudas que ya se comparten con aprobación (debtSync) no se repiten aquí.
    for (const b of await db.bills.toArray()) if (b.active && !b.shared) put('pagos', b.id, { name: b.name, kind: b.kind, amount: b.amount, dueDay: b.dueDay, category: b.category });
  }
  if (kinds.prestamos) for (const l of listLoans()) put('prestamos', l.id, { person: l.person, dir: l.dir, amount: l.amount, left: leftOf(l), due: l.due, reason: l.reason });
  if (kinds.metas) for (const g of await db.goals.toArray()) put('metas', g.id, { name: g.name, target: g.targetAmount, current: g.currentAmount, deadline: g.deadline });
  if (kinds.recordatorios) for (const r of listReminders()) put('recordatorios', r.id, { title: r.title, date: r.date, time: r.time, repeat: r.repeat, emoji: r.emoji, on: r.on });
  return out;
}

let refreshing: Promise<void> | null = null;
/** Compara lo de hoy con lo ya enviado y marca para enviar solo lo que cambió. */
export const refreshShared = (): Promise<void> => {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const local = readJSON<Record<string, LocalDoc>>(LOCAL_KEY, {});
    const now = await currentItems(getShareKinds());
    const changed: string[] = [];
    let t = Date.now();
    for (const [k, { kind, data }] of now) {
      const hash = JSON.stringify(data);
      const cur = local[k];
      if (cur && !cur.deleted && cur.hash === hash) continue;
      t += 1;
      local[k] = { rev: Math.max(t, (cur?.rev ?? 0) + 1), hash, kind, data };
      changed.push(k);
    }
    for (const [k, cur] of Object.entries(local)) {
      if (now.has(k) || cur.deleted) continue;
      t += 1;
      local[k] = { rev: Math.max(t, cur.rev + 1), kind: cur.kind, deleted: true };   // al otro se le quita de la vista
      changed.push(k);
    }
    if (changed.length) { writeJSON(LOCAL_KEY, local); listeners.forEach(fn => fn(changed)); }
  })().finally(() => { refreshing = null; });
  return refreshing;
};

// ═══ Lo que llega del otro celular ═══
/** Guarda lo que compartió otra persona en su lista aparte. Devuelve cuántos ítems nuevos llegaron por tipo. */
export function applySharedRemote(docs: { key: string; value: unknown }[], who: string[]): Map<string, Partial<Record<ShareKind, number>>> {
  const remote = readJSON<Record<string, RemoteDoc>>(REMOTE_KEY, {});
  const news = new Map<string, Partial<Record<ShareKind, number>>>();
  docs.forEach((d, i) => {
    const v = d.value as LocalDoc | null;
    if (!v || typeof v.rev !== 'number' || !SHARE_KINDS.includes(v.kind)) return;
    const cur = remote[d.key];
    if (cur && cur.rev >= v.rev) return;
    if (!v.deleted && (!cur || cur.deleted)) {
      const n = news.get(who[i]) ?? {}; n[v.kind] = (n[v.kind] ?? 0) + 1; news.set(who[i], n);
    }
    remote[d.key] = { rev: v.rev, deleted: v.deleted, kind: v.kind, data: v.deleted ? undefined : v.data, by: who[i] || 'Alguien del hogar', at: Date.now() };
  });
  writeJSON(REMOTE_KEY, remote);
  window.dispatchEvent(new Event(EVENT));
  return news;
}

export interface SharedItem<T = Data> { key: string; by: string; data: T }
export const sharedFromHome = <T extends Data>(kind: ShareKind): SharedItem<T>[] =>
  Object.entries(readJSON<Record<string, RemoteDoc>>(REMOTE_KEY, {}))
    .filter(([, d]) => d.kind === kind && !d.deleted && d.data)
    .map(([key, d]) => ({ key, by: d.by, data: d.data as T }));

/** Al salir del hogar: se borra solo la vista de lo que te compartieron (lo tuyo no se toca). */
export const forgetShared = () => { localStorage.removeItem(REMOTE_KEY); localStorage.removeItem(LOCAL_KEY); window.dispatchEvent(new Event(EVENT)); };

export function useShared() {
  const [, tick] = useState(0);
  useEffect(() => {
    const on = () => tick(t => t + 1);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return { kinds: getShareKinds(), from: sharedFromHome };
}

/** Vigila los cambios de préstamos y recordatorios, y revisa todo al volver a la app. */
let watching = false;
export const startSharedWatch = () => {
  if (watching) return;
  watching = true;
  const go = () => { if (SHARE_KINDS.some(k => getShareKinds()[k])) refreshShared(); };
  window.addEventListener('mf:loans-changed', go);
  window.addEventListener('mf:reminders-changed', go);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') go(); });
  setInterval(() => { if (document.visibilityState === 'visible') go(); }, 60000);
  go();
};

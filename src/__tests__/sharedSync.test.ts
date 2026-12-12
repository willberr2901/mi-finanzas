import { describe, it, expect, beforeEach, beforeAll } from 'vitest';

// Celular de mentira: localStorage y window mínimos (sin jsdom).
const store = new Map<string, string>();
const g = globalThis as Record<string, unknown>;
g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, String(v)); }, removeItem: (k: string) => { store.delete(k); }, clear: () => store.clear() };
if (!g.window) g.window = new EventTarget();

let mod: typeof import('../services/household/sharedSync');
beforeAll(async () => { mod = await import('../services/household/sharedSync'); });
const applySharedRemote: typeof mod.applySharedRemote = (...a) => mod.applySharedRemote(...a);
const sharedFromHome: typeof mod.sharedFromHome = (...a) => mod.sharedFromHome(...a);
const isSharedKey: typeof mod.isSharedKey = (...a) => mod.isSharedKey(...a);
const forgetShared: typeof mod.forgetShared = () => mod.forgetShared();

const doc = (rev: number, extra: object = {}) => ({ rev, kind: 'metas', data: { name: 'Moto', target: 100, current: 40, deadline: '' }, ...extra });

describe('Compartir con mi hogar', () => {
  beforeEach(() => localStorage.clear());
  it('reconoce solo las cajas compartidas', () => {
    expect(isSharedKey('s:metas:a:1')).toBe(true);
    expect(isSharedKey('i:arroz')).toBe(false);
  });
  it('guarda lo del otro aparte y avisa cuántas llegaron', () => {
    const news = applySharedRemote([{ key: 's:metas:b:1', value: doc(5) }], ['Yuli']);
    expect(news.get('Yuli')).toEqual({ metas: 1 });
    expect(sharedFromHome('metas')).toHaveLength(1);
    expect(sharedFromHome('metas')[0].by).toBe('Yuli');
  });
  it('no retrocede con una versión vieja', () => {
    applySharedRemote([{ key: 's:metas:b:1', value: doc(5) }], ['Yuli']);
    applySharedRemote([{ key: 's:metas:b:1', value: doc(3, { deleted: true }) }], ['Yuli']);
    expect(sharedFromHome('metas')).toHaveLength(1);
  });
  it('si el otro lo deja de compartir, se quita solo de la vista', () => {
    applySharedRemote([{ key: 's:metas:b:1', value: doc(5) }], ['Yuli']);
    applySharedRemote([{ key: 's:metas:b:1', value: doc(6, { deleted: true }) }], ['Yuli']);
    expect(sharedFromHome('metas')).toHaveLength(0);
  });
  it('salir del hogar borra solo la vista compartida', () => {
    localStorage.setItem('mf_otro', 'x');
    applySharedRemote([{ key: 's:metas:b:1', value: doc(5) }], ['Yuli']);
    forgetShared();
    expect(sharedFromHome('metas')).toHaveLength(0);
    expect(localStorage.getItem('mf_otro')).toBe('x');
  });
  it('ignora cajas raras', () => {
    applySharedRemote([{ key: 's:x:b:1', value: { rev: 1, kind: 'claves' } }, { key: 's:x:b:2', value: null }], ['Yuli']);
    expect(localStorage.getItem('mf_share_remote')).toBe('{}');
  });
});

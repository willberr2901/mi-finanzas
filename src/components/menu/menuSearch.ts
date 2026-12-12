/**
 * ════════════════════════════════════════════════════════════════════
 * 🔎 BÚSQUEDA DEL MENÚ
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: encuentra una sección del menú por lo que escribas
 *   ("deuda", "prima", "arriendo"…), sin importar tildes ni mayúsculas.
 *   Todo pasa en el celular: no se envía nada.
 * Dónde se ve: Menú (☰) → "¿No encuentras algo? Dile a Kai qué buscas".
 * Si lo cambias: actualiza src/__tests__/menu.test.ts.
 * ════════════════════════════════════════════════════════════════════
 */

export interface Searchable { id: string; label: string; words: string }

/** Quita tildes y pasa a minúsculas ("Préstamos" → "prestamos"). */
export const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/**
 * Devuelve las entradas que coinciden con lo escrito, las mejores primero:
 * 1) el nombre empieza por lo buscado, 2) el nombre lo contiene, 3) alguna palabra clave lo contiene.
 * Si escribes varias palabras, cada una tiene que aparecer.
 */
export function searchEntries<T extends Searchable>(entries: T[], query: string, max = 6): T[] {
  const terms = plain(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const scored: { e: T; score: number }[] = [];
  for (const e of entries) {
    const name = plain(e.label), all = `${name} ${plain(e.words)}`;
    if (!terms.every(t => all.includes(t))) continue;
    const t0 = terms[0];
    const score = name.startsWith(t0) ? 0 : name.includes(t0) ? 1 : 2;
    scored.push({ e, score });
  }
  return scored.sort((a, b) => a.score - b.score).slice(0, max).map(s => s.e);
}

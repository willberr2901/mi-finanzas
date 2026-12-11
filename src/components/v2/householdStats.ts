/** Cálculos de Hogar en vivo (sin pantalla, para poder probarlos). */
import type { ListItem, Trip } from '../../services/market/marketStore';

/** Personas del hogar según la lista del mercado: cuántas cosas agregó y tachó cada una. */
export function householdMembers(items: Pick<ListItem, 'addedBy' | 'checkedBy'>[], me: string): { name: string; actions: number; share: number }[] {
  const count = new Map<string, number>([[me, 0]]);
  for (const it of items) {
    for (const who of [it.addedBy, it.checkedBy]) {
      const n = who?.trim();
      if (n) count.set(n, (count.get(n) ?? 0) + 1);
    }
  }
  const total = [...count.values()].reduce((a, b) => a + b, 0);
  return [...count.entries()]
    .map(([name, actions]) => ({ name, actions, share: total ? (actions / total) * 100 : 0 }))
    .sort((a, b) => (a.name === me ? -1 : b.name === me ? 1 : b.actions - a.actions))
    .slice(0, 4);
}

/** Lo gastado en mercado en el mes (según las compras cerradas). */
export function marketSpentThisMonth(trips: Pick<Trip, 'date' | 'total'>[], today = new Date()): number {
  const ym = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  return trips.filter(t => t.date.slice(0, 7) === ym).reduce((a, t) => a + (t.total || 0), 0);
}


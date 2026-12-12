/** Teclado del registro rápido: agrega o borra dígitos del valor (máximo 10 dígitos). */
export function pressKey(amount: number, key: string): number {
  const s = amount > 0 ? String(Math.round(amount)) : '';
  if (key === 'del') return Number(s.slice(0, -1)) || 0;
  const next = s + key;
  return next.replace(/^0+/, '').length > 10 ? amount : Number(next) || 0;
}

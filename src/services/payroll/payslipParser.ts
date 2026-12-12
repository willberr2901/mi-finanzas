/**
 * 📄 Lee los valores de un desprendible de nómina a partir del texto de la foto.
 * Busca cada concepto por sus palabras típicas y toma el valor de esa línea.
 * Si algo no se reconoce, la persona lo puede escribir a mano.
 */
import { parsePrice } from '../receipt/receiptParser';

export type SlipKey = 'basico' | 'comision' | 'dominical' | 'nocturno' | 'extras' | 'auxilio' | 'salud' | 'pension' | 'fsp' | 'retencion' | 'neto';
export const SLIP_LABEL: Record<SlipKey, string> = {
  basico: 'Salario básico', comision: 'Comisiones', dominical: 'Dominicales', nocturno: 'Recargo nocturno', extras: 'Horas extra',
  auxilio: 'Auxilio de transporte', salud: 'Salud', pension: 'Pensión', fsp: 'Fondo de solidaridad', retencion: 'Retención', neto: 'Neto a pagar',
};
const RULES: [SlipKey, RegExp][] = [
  ['neto', /(neto|total a pagar|valor a pagar|a consignar|total pagado)/i],
  ['fsp', /(solidaridad|fsp)/i],
  ['pension', /(pensi[oó]n|afp)/i],
  ['salud', /(salud|eps)/i],
  ['retencion', /(retenci[oó]n|rte\.? ?fte)/i],
  ['auxilio', /(aux(ilio)?\.? ?(de )?(transp|conect))/i],
  ['comision', /(comisi[oó]n)/i],
  ['dominical', /(dominic|festiv)/i],
  ['nocturno', /(nocturn|rec\.? ?noct)/i],
  ['extras', /(extra|h\.? ?e\.? ?d|hed|hen)/i],
  ['basico', /(b[aá]sico|sueldo|salario)/i],
];

/** Devuelve los conceptos encontrados y cuántos se leyeron. */
export function parsePayslip(text: string): { values: Partial<Record<SlipKey, number>>; found: number } {
  const values: Partial<Record<SlipKey, number>> = {};
  for (const raw of text.split(/\n+/)) {
    const line = raw.trim();
    if (!line) continue;
    const nums = (line.match(/\$?\s?-?\d{1,3}(?:[.,\s]\d{3})+(?:[.,]\d{2})?|\$?\s?-?\d{4,}/g) || []).map(n => parsePrice(n)).filter((n): n is number => typeof n === 'number' && n >= 1000);
    if (!nums.length) continue;
    const value = nums[nums.length - 1];
    for (const [key, re] of RULES) {
      if (re.test(line)) { if (values[key] == null) values[key] = (values[key] ?? 0) + value; break; }
    }
  }
  return { values, found: Object.keys(values).length };
}

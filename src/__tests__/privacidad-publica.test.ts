/**
 * ✅ POLÍTICA PÚBLICA (la pide Google Play): página propia, rotulada y completa.
 */
import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../../public/privacidad/index.html', import.meta.url), 'utf8');

describe('Página pública de la política', () => {
  test('dice "Política de privacidad" en el título y nombra a Mi Finanzas', () => {
    expect(html).toMatch(/<title>Política de privacidad · Mi Finanzas<\/title>/);
    expect(html).toContain('Responsable</span><b>Mi Finanzas</b>');
  });
  test('trae lo que pide Google: contacto, terceros, tiempos y Google Play', () => {
    for (const t of ['mifinanzas.app@gmail.com', 'Supabase', 'Render', 'Cuánto tiempo se guarda', 'Hasta 2 años', 'Si la descargas de Google Play', 'Borrar todos mis datos', 'Ley 1581'])
      expect(html).toContain(t);
  });
  test('se lee sin JavaScript (no lo bloquea la seguridad del sitio)', () => {
    expect(html).not.toMatch(/<script/i);
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
  });
});

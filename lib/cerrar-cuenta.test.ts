import { describe, expect, it } from 'vitest';
import { confirmaCierre, PALABRA_CIERRE } from './cerrar-cuenta';

describe('confirmaCierre', () => {
  it('acepta la palabra sin importar mayúsculas ni espacios', () => {
    for (const t of [PALABRA_CIERRE, 'cerrar', ' Cerrar ', '\tCERRAR\n']) expect(confirmaCierre(t)).toBe(true);
  });
  it('rechaza cualquier otra cosa', () => {
    for (const t of ['', 'CERRA', 'CERRAR YA', 'cerrar cuenta', ' '.repeat(50) + 'CERRAR', null, undefined, 7, ['CERRAR'], { t: 'CERRAR' }]) {
      expect(confirmaCierre(t)).toBe(false);
    }
  });
});

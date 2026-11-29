// Cerrar mi cuenta (ECU-12): la palabra que hay que escribir para confirmar. Función pura: la usan la pantalla
// (para habilitar el botón) y la Server Action (que la vuelve a comprobar en el servidor).

export const PALABRA_CIERRE = 'CERRAR';

/** true si lo escrito es la palabra de confirmación, sin importar mayúsculas ni espacios alrededor. */
export function confirmaCierre(texto: unknown): boolean {
  return typeof texto === 'string' && texto.length <= 40 && texto.trim().toUpperCase() === PALABRA_CIERRE;
}

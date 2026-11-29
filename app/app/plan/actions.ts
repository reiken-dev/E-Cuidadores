'use server';

// Cerrar mi cuenta (ECU-12). Corre en el servidor: la persona sale de getUser(), nunca del navegador, y solo puede
// cerrar SU cuenta. Primero cerrar_cuenta (supabase/cerrar-cuenta.sql) borra el círculo del organizador o anonimiza
// las anotaciones del hermano; después se borra el usuario de Supabase Auth. Las Server Actions de Next comprueban
// el Origin. Sin datos de salud ni correos en logs ni en las respuestas.
import { confirmaCierre } from '@/lib/cerrar-cuenta';
import { MARCA } from '@/lib/marca';
import { crearClienteServicio } from '@/lib/supabase/servicio';
import { crearClienteServidor } from '@/lib/supabase/servidor';

/** `parcial`: los datos del círculo ya se borraron, pero falta borrar el acceso (usuario de Auth). Reintentar es seguro. */
export type RespuestaCierre = { ok: true } | { ok: false; error: string; motivo: 'confirmacion' | 'sesion' | 'parcial' | 'generico' };

const GENERICO = 'No pudimos cerrar tu cuenta y no se borró nada. Vuelve a intentarlo en unos minutos.';
const PARCIAL = 'Ya borramos tus datos del círculo, pero falta cerrar tu acceso. Vuelve a intentarlo para terminar.';
const fallo = (motivo: 'confirmacion' | 'sesion' | 'parcial' | 'generico', error = GENERICO): RespuestaCierre => ({ ok: false, error, motivo });

export async function cerrarCuenta(confirmacion: unknown): Promise<RespuestaCierre> {
  if (!confirmaCierre(confirmacion)) return fallo('confirmacion', 'Escribe la palabra para confirmar.');
  if (!MARCA.conexiones.supabase) return fallo('generico');
  const db = await crearClienteServidor();
  if (!db) return fallo('generico');
  const { data, error } = await db.auth.getUser();
  if (error || !data.user) return fallo('sesion', 'Tu sesión venció. Vuelve a entrar.');
  const userId = data.user.id;

  const servicio = crearClienteServicio();
  if (!servicio) return fallo('generico');
  try {
    const r = await servicio.rpc('cerrar_cuenta', { p_user: userId });
    if (r.error) return fallo('generico');
  } catch {
    return fallo('generico');
  }
  // Desde aquí los datos del círculo ya se borraron: si falla, se dice la verdad y se puede reintentar
  // (cerrar_cuenta es idempotente).
  try {
    const b = await servicio.auth.admin.deleteUser(userId);
    if (b.error) return fallo('parcial', PARCIAL);
  } catch {
    return fallo('parcial', PARCIAL);
  }
  return { ok: true };
}

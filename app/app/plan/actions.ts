'use server';

// Cerrar mi cuenta (ECU-12). Corre en el servidor: la persona sale de getUser(), nunca del navegador, y solo puede
// cerrar SU cuenta. Primero cerrar_cuenta (supabase/cerrar-cuenta.sql) borra el círculo del organizador o anonimiza
// las anotaciones del hermano; después se borra el usuario de Supabase Auth. Las Server Actions de Next comprueban
// el Origin. Sin datos de salud ni correos en logs ni en las respuestas.
import { confirmaCierre } from '@/lib/cerrar-cuenta';
import { MARCA } from '@/lib/marca';
import { crearClienteServicio } from '@/lib/supabase/servicio';
import { crearClienteServidor } from '@/lib/supabase/servidor';

export type RespuestaCierre = { ok: true } | { ok: false; error: string };

const GENERICO = 'No pudimos cerrar tu cuenta. Vuelve a intentarlo en unos minutos.';

export async function cerrarCuenta(confirmacion: unknown): Promise<RespuestaCierre> {
  if (!confirmaCierre(confirmacion)) return { ok: false, error: 'Escribe la palabra para confirmar.' };
  if (!MARCA.conexiones.supabase) return { ok: false, error: GENERICO };
  const db = await crearClienteServidor();
  if (!db) return { ok: false, error: GENERICO };
  const { data, error } = await db.auth.getUser();
  if (error || !data.user) return { ok: false, error: 'Tu sesión venció. Vuelve a entrar.' };
  const userId = data.user.id;

  const servicio = crearClienteServicio();
  if (!servicio) return { ok: false, error: GENERICO };
  try {
    const r = await servicio.rpc('cerrar_cuenta', { p_user: userId });
    if (r.error) return { ok: false, error: GENERICO };
    // Si falla aquí, los datos del círculo ya se borraron; reintentar es seguro (cerrar_cuenta es idempotente).
    const b = await servicio.auth.admin.deleteUser(userId);
    if (b.error) return { ok: false, error: GENERICO };
  } catch {
    return { ok: false, error: GENERICO };
  }
  return { ok: true };
}

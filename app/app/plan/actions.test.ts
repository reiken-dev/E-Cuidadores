import { beforeEach, describe, expect, it, vi } from 'vitest';

const marca = vi.hoisted(() => ({ conexiones: { supabase: true } }));
vi.mock('@/lib/marca', () => ({ MARCA: marca }));
const crearClienteServidor = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/servidor', () => ({ crearClienteServidor: () => crearClienteServidor() }));
const crearClienteServicio = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/servicio', () => ({ crearClienteServicio: () => crearClienteServicio() }));

import { cerrarCuenta } from './actions';

const sesion = (user: { id: string } | null) => ({
  auth: { getUser: vi.fn().mockResolvedValue(user ? { data: { user }, error: null } : { data: { user: null }, error: { message: 'x' } }) },
});
function servicio(rpc: { data?: unknown; error?: unknown } | Error = { data: 'miembro', error: null }, borrar: { error: unknown } | Error = { error: null }) {
  const orden: string[] = [];
  const s = {
    orden,
    rpc: vi.fn(async () => {
      orden.push('rpc');
      if (rpc instanceof Error) throw rpc;
      return rpc;
    }),
    auth: {
      admin: {
        deleteUser: vi.fn(async () => {
          orden.push('deleteUser');
          if (borrar instanceof Error) throw borrar;
          return borrar;
        }),
      },
    },
  };
  return s;
}

beforeEach(() => {
  marca.conexiones.supabase = true;
  crearClienteServidor.mockReset();
  crearClienteServicio.mockReset();
});

describe('cerrarCuenta', () => {
  it('sin la palabra de confirmación no toca nada', async () => {
    for (const c of ['', 'cerrar cuenta', null, 7]) expect((await cerrarCuenta(c)).ok).toBe(false);
    expect(crearClienteServidor).not.toHaveBeenCalled();
    expect(crearClienteServicio).not.toHaveBeenCalled();
  });
  it('sin Supabase conectado o sin sesión no toca nada', async () => {
    marca.conexiones.supabase = false;
    expect((await cerrarCuenta('CERRAR')).ok).toBe(false);
    marca.conexiones.supabase = true;
    crearClienteServidor.mockResolvedValue(sesion(null));
    expect(await cerrarCuenta('CERRAR')).toEqual({ ok: false, error: 'Tu sesión venció. Vuelve a entrar.', motivo: 'sesion' });
    expect(crearClienteServicio).not.toHaveBeenCalled();
  });
  it('cierra la cuenta de la sesión: primero los datos del círculo, después el usuario de Auth', async () => {
    crearClienteServidor.mockResolvedValue(sesion({ id: 'u-sesion' }));
    const s = servicio();
    crearClienteServicio.mockReturnValue(s);
    expect(await cerrarCuenta(' cerrar ')).toEqual({ ok: true });
    expect(s.rpc).toHaveBeenCalledWith('cerrar_cuenta', { p_user: 'u-sesion' });
    expect(s.auth.admin.deleteUser).toHaveBeenCalledWith('u-sesion');
    expect(s.orden).toEqual(['rpc', 'deleteUser']);
  });
  it('si falla cerrar_cuenta, NO borra el usuario (el círculo no queda huérfano)', async () => {
    crearClienteServidor.mockResolvedValue(sesion({ id: 'u1' }));
    for (const r of [{ data: null, error: { message: 'x' } }, new Error('red')]) {
      const s = servicio(r);
      crearClienteServicio.mockReturnValue(s);
      expect(await cerrarCuenta('CERRAR')).toMatchObject({ ok: false, motivo: 'generico' });
      expect(s.auth.admin.deleteUser).not.toHaveBeenCalled();
    }
  });
  it('si falla el borrado en Auth, dice que los datos ya se borraron y que falta cerrar el acceso', async () => {
    crearClienteServidor.mockResolvedValue(sesion({ id: 'u1' }));
    for (const b of [{ error: { message: 'x' } }, new Error('red')]) {
      const s = servicio(undefined, b);
      crearClienteServicio.mockReturnValue(s);
      const r = await cerrarCuenta('CERRAR');
      expect(s.auth.admin.deleteUser).toHaveBeenCalledWith('u1');
      expect(r).toMatchObject({ ok: false, motivo: 'parcial' });
      expect(JSON.stringify(r)).toContain('Ya borramos tus datos');
      expect(JSON.stringify(r)).not.toMatch(/u1|red|message/);
    }
  });
  it('sin clave de servicio falla cerrado', async () => {
    crearClienteServidor.mockResolvedValue(sesion({ id: 'u1' }));
    crearClienteServicio.mockReturnValue(null);
    expect((await cerrarCuenta('CERRAR')).ok).toBe(false);
  });
});

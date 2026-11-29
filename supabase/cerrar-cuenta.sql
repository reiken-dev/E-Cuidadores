-- CERRAR MI CUENTA (ECU-12). Ejecútalo en el editor SQL de TU proyecto, DESPUÉS de schema.sql (y de invitaciones.sql
-- y cron-retencion.sql si los usas). Es idempotente: puedes ejecutarlo más de una vez.
--
-- La Server Action de «Tu suscripción» (app/app/plan/actions.ts) llama a esta función con la clave de servicio y,
-- DESPUÉS, borra el usuario de Supabase Auth. El orden importa: circles.created_by es «on delete set null», así que
-- borrar solo el usuario dejaría el círculo del organizador huérfano, con los datos de salud de su familiar.
--
-- Qué hace, en una sola transacción:
--  · Organizador (creó el círculo): borra el círculo. Caen en cascada miembros, medicinas, dosis, citas, notas e
--    invitaciones. Sus hermanos pierden el acceso.
--  · Miembro (hermano): sus dosis y notas se conservan para la familia, pero con el autor cambiado a «Un familiar»;
--    después sale del círculo (si era la última persona, el trigger delete_circle_if_empty borra el círculo).
--  · Borra su compra pendiente (pending_purchases guarda su correo).
--  · NO toca payment_events: es el libro de ingresos (sin datos de salud) y se conserva el plazo que fije tu abogado.
-- Al borrar después el usuario de Auth caen en cascada su suscripción, sus consentimientos y sus registros de correos,
-- y quedan en null las referencias a él (given_by, author_id, attendee_id, giver_id).
--
-- Devuelve 'organizador', 'miembro' o 'sin_circulo'. Solo la ejecuta tu servidor (service_role).

create or replace function public.cerrar_cuenta(p_user uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  correo text;
  rol text := 'sin_circulo';
begin
  if p_user is null then return 'sin_circulo'; end if;

  if exists (select 1 from public.circles where created_by = p_user) then
    delete from public.circles where created_by = p_user;
    rol := 'organizador';
  end if;

  if exists (select 1 from public.members where user_id = p_user) then
    -- Bloquea primero sus círculos, en el mismo orden que el borrado del organizador (círculo → miembros → dosis):
    -- si un hermano y el organizador cierran a la vez, uno espera al otro en vez de chocar (deadlock).
    perform 1 from public.circles c
      where c.id in (select m.circle_id from public.members m where m.user_id = p_user)
      order by c.id for update;
    update public.dose_logs d set given_by_name = 'Un familiar'
      where d.given_by = p_user
        and exists (select 1 from public.members m where m.circle_id = d.circle_id and m.user_id = p_user);
    update public.notes n set author_name = 'Un familiar'
      where n.author_id = p_user
        and exists (select 1 from public.members m where m.circle_id = n.circle_id and m.user_id = p_user);
    delete from public.members where user_id = p_user;
    if rol = 'sin_circulo' then rol := 'miembro'; end if;
  end if;

  select lower(btrim(u.email)) into correo from auth.users u where u.id = p_user;
  if correo is not null then
    delete from public.pending_purchases where buyer_email = correo;
  end if;

  return rol;
end; $$;

revoke execute on function public.cerrar_cuenta(uuid) from public, anon, authenticated;
grant execute on function public.cerrar_cuenta(uuid) to service_role;

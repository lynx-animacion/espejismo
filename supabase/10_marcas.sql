-- ESPEJISMO · Etapa de seguridad: la suspensión sobrevive a borrar la cuenta
-- Pegalo en el SQL Editor de Supabase y tocá Run (después de 01 a 09). Se puede volver a correr sin romper nada.
--
-- Si se borra una cuenta suspendida (la borra la persona, o vos desde Authentication → Users), queda una marca con la
-- huella de su mail mientras dure la suspensión. Si alguien vuelve a entrar con ese mail, la cuenta nueva empieza
-- suspendida hasta la misma fecha y con el mismo motivo.
--   · la huella es un hash (sha256) del mail, no el mail: nadie lo puede leer, solo sirve para reconocerlo si vuelve;
--   · antes de sacar la huella, el mail se normaliza: minúsculas, sin lo que va después de un "+" (vos+otra@…)
--     y, en Gmail, sin puntos (en Gmail n.ico@ y nico@ son la misma casilla);
--   · la marca guarda también el @ que tenía y quién la suspendió, para el panel de admin;
--   · cuando la suspensión vence, la marca ya no cuenta (y se va borrando sola). Una suspensión sin fecha queda
--     hasta que la quites desde el panel.

-- ---------- La huella ----------
create or replace function public.huella_mail(mail text) returns text
language sql immutable set search_path = public as $$
  with m as (select lower(trim(mail)) as m),
       p as (select split_part(m, '@', 1) as loc, split_part(m, '@', 2) as dom from m)
  select case when mail is null or position('@' in mail) = 0 then null else
    encode(sha256(convert_to(
      (case when dom in ('gmail.com', 'googlemail.com') then replace(split_part(loc, '+', 1), '.', '') else split_part(loc, '+', 1) end)
      || '@' || (case when dom = 'googlemail.com' then 'gmail.com' else dom end), 'UTF8')), 'hex') end
  from p
$$;
revoke execute on function public.huella_mail(text) from public, anon, authenticated;

create table if not exists public.marcas_suspension (
  huella            text primary key,
  hasta             timestamptz,                -- null: sin fecha
  motivo            text,
  usuario_anterior  text,
  por               uuid references public.perfiles (id) on delete set null,
  creado            timestamptz not null default now()
);
alter table public.marcas_suspension enable row level security;   -- sin reglas: desde el sitio no se lee ni se toca
revoke all on public.marcas_suspension from anon, authenticated;

-- ---------- Al borrar una cuenta suspendida: se deja la marca ----------
-- (en auth.users, antes de que se borre: ahí todavía están el mail y la suspensión)
create or replace function public.marcar_al_borrar() returns trigger
language plpgsql security definer set search_path = public as $$
declare s record; u text;
begin
  delete from public.marcas_suspension where hasta is not null and hasta < now();   -- limpieza de lo vencido
  select * into s from public.suspensiones where id = old.id and (hasta is null or hasta > now());
  if found and public.huella_mail(old.email) is not null then
    select usuario into u from public.perfiles where id = old.id;
    insert into public.marcas_suspension (huella, hasta, motivo, usuario_anterior, por)
      values (public.huella_mail(old.email), s.hasta, s.motivo, u, s.por)
      on conflict (huella) do update set hasta = excluded.hasta, motivo = excluded.motivo,
        usuario_anterior = excluded.usuario_anterior, por = excluded.por, creado = now();
  end if;
  return old;
end $$;
revoke execute on function public.marcar_al_borrar() from public, anon, authenticated;
drop trigger if exists espejismo_marcar on auth.users;
create trigger espejismo_marcar before delete on auth.users for each row execute function public.marcar_al_borrar();

-- ---------- Al crear el perfil de una cuenta nueva: si su mail tiene marca, empieza suspendida ----------
create or replace function public.revisar_marca() returns trigger
language plpgsql security definer set search_path = public as $$
declare m record;
begin
  select k.* into m from public.marcas_suspension k
    where k.huella = public.huella_mail((select email from auth.users where id = new.id))
      and (k.hasta is null or k.hasta > now());
  if found and not exists (select 1 from public.admins where id = new.id) then
    insert into public.suspensiones (id, hasta, motivo, por)
      values (new.id, m.hasta, left(coalesce(m.motivo || ' ', '') || '(cuenta anterior' || coalesce(' @' || m.usuario_anterior, '') || ')', 280), m.por)
      on conflict (id) do nothing;
  end if;
  return new;
end $$;
revoke execute on function public.revisar_marca() from public, anon, authenticated;
drop trigger if exists revisar_marca on public.perfiles;
create trigger revisar_marca after insert on public.perfiles for each row execute function public.revisar_marca();

-- ---------- Para el panel de admin ----------
create or replace function public.admin_marcas() returns table (huella text, usuario_anterior text, hasta timestamptz, motivo text, por text, creado timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo admins'; end if;
  return query select k.huella, k.usuario_anterior, k.hasta, k.motivo, a.usuario, k.creado
    from public.marcas_suspension k left join public.perfiles a on a.id = k.por
    where k.hasta is null or k.hasta > now() order by k.creado desc;
end $$;

create or replace function public.admin_quitar_marca(huella text) returns void
language plpgsql security definer set search_path = public as $$
declare u text;
begin
  if not public.es_admin() then raise exception 'Solo admins'; end if;
  delete from public.marcas_suspension k where k.huella = admin_quitar_marca.huella returning k.usuario_anterior into u;
  perform public.anotar('quitar marca', '@' || coalesce(u, '?') || ' (cuenta borrada)', null);
end $$;
revoke execute on function public.admin_marcas(), public.admin_quitar_marca(text) from public, anon;
grant execute on function public.admin_marcas(), public.admin_quitar_marca(text) to authenticated;

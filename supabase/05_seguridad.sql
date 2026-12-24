-- ESPEJISMO · Etapa 5: seguridad (firmas en lo en vivo y bloqueos).
-- Pegalo entero en Supabase > SQL Editor > New query y tocá Run (después de 01 a 04).
-- Igual que los anteriores: los "drop ... if exists" solo rehacen reglas, vistas y funciones; ninguna tabla se borra.
--
-- Qué crea:
--   · llaves: la parte pública de la llave de firma de cada navegador donde entraste. La parte secreta nunca sale
--     de tu navegador. En los espacios en vivo cada mensaje va firmado, y los demás descartan los que no
--     puedan comprobar: nadie puede hablar, moverse ni aparecer haciéndose pasar por otra persona.
--   · bloqueos: a quién bloqueó cada cuenta. El bloqueo es para los dos lados: ninguno ve el perfil, el loft,
--     las fotos ni los comentarios del otro, no se pueden agregar como amigos y en los espacios no se ven.
--   · Actualiza las reglas y vistas de las etapas anteriores para que respeten los bloqueos.

-- ---------- Llaves de firma ----------
create table if not exists public.llaves (
  id       text primary key check (id ~ '^[a-z0-9-]{8,40}$'),
  usuario  uuid not null references public.perfiles (id) on delete cascade default auth.uid(),
  jwk      jsonb not null check (jwk ->> 'kty' = 'EC' and jwk ->> 'crv' = 'P-256' and jwk ? 'x' and jwk ? 'y' and not jwk ? 'd'),
  creado   timestamptz not null default now()
);
create or replace function public.llaves_antes() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.llaves where usuario = new.usuario) >= 20 then
    raise exception 'Demasiadas llaves en esta cuenta: borrá las de navegadores que ya no uses';
  end if;
  return new;
end $$;
drop trigger if exists llaves_antes on public.llaves;
create trigger llaves_antes before insert on public.llaves for each row execute function public.llaves_antes();

alter table public.llaves enable row level security;
drop policy if exists "veo mis llaves" on public.llaves;
drop policy if exists "agrego mi llave" on public.llaves;
drop policy if exists "borro mis llaves" on public.llaves;
create policy "veo mis llaves"   on public.llaves for select to authenticated using (usuario = auth.uid());
create policy "agrego mi llave"  on public.llaves for insert to authenticated with check (usuario = auth.uid());
create policy "borro mis llaves" on public.llaves for delete to authenticated using (usuario = auth.uid());

-- las partes públicas, con el @ de su dueño (para comprobar firmas); nunca hay partes secretas acá
drop view if exists public.llaves_publicas;
create view public.llaves_publicas as
  select l.id, l.jwk, p.usuario from public.llaves l join public.perfiles p on p.id = l.usuario where p.usuario is not null;
grant select on public.llaves_publicas to anon, authenticated;

-- ---------- Bloqueos ----------
create table if not exists public.bloqueos (
  de      uuid not null references public.perfiles (id) on delete cascade default auth.uid(),
  a       uuid not null references public.perfiles (id) on delete cascade,
  creado  timestamptz not null default now(),
  primary key (de, a),
  check (de <> a)
);
alter table public.bloqueos enable row level security;
drop policy if exists "veo mis bloqueos" on public.bloqueos;
drop policy if exists "bloqueo" on public.bloqueos;
drop policy if exists "desbloqueo" on public.bloqueos;
create policy "veo mis bloqueos" on public.bloqueos for select to authenticated using (de = auth.uid());
create policy "bloqueo"          on public.bloqueos for insert to authenticated with check (de = auth.uid());
create policy "desbloqueo"       on public.bloqueos for delete to authenticated using (de = auth.uid());

-- ¿Hay un bloqueo entre vos y esa cuenta, para cualquiera de los dos lados? (sin cuenta, nunca)
create or replace function public.bloqueado(otro uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (
    select 1 from public.bloqueos b
    where (b.de = auth.uid() and b.a = otro) or (b.de = otro and b.a = auth.uid()));
$$;
grant execute on function public.bloqueado(uuid) to anon, authenticated;

-- Bloquear o desbloquear por @. Al bloquear se cortan las amistades en los dos sentidos.
create or replace function public.bloquear(usuario text, si boolean) returns void
language plpgsql security definer set search_path = public as $$
declare otro uuid;
begin
  if auth.uid() is null then raise exception 'Hay que entrar con una cuenta'; end if;
  select id into otro from public.perfiles where perfiles.usuario = lower(bloquear.usuario);
  if otro is null then raise exception 'No existe @%', usuario; end if;
  if otro = auth.uid() then raise exception 'No te podés bloquear a vos'; end if;
  if si then
    insert into public.bloqueos (de, a) values (auth.uid(), otro) on conflict do nothing;
    delete from public.amigos where (de = auth.uid() and a = otro) or (de = otro and a = auth.uid());
  else
    delete from public.bloqueos where de = auth.uid() and a = otro;
  end if;
end $$;
grant execute on function public.bloquear(text, boolean) to authenticated;

-- Con quién hay un bloqueo: "mio" es true si lo bloqueaste vos (los otros solo se usan para no verse en los espacios)
create or replace function public.bloqueos_mios() returns table (usuario text, mio boolean)
language sql stable security definer set search_path = public as $$
  select p.usuario, true from public.bloqueos b join public.perfiles p on p.id = b.a where b.de = auth.uid() and p.usuario is not null
  union
  select p.usuario, false from public.bloqueos b join public.perfiles p on p.id = b.de where b.a = auth.uid() and p.usuario is not null
    and not exists (select 1 from public.bloqueos b2 where b2.de = auth.uid() and b2.a = b.de);
$$;
grant execute on function public.bloqueos_mios() to authenticated;

-- ---------- Las etapas anteriores, respetando los bloqueos ----------
-- Perfil y loft de alguien con quien hay un bloqueo: no aparecen
create or replace view public.perfiles_publicos as
  select usuario, nombre,
         case when mostrar_edad and nacimiento is not null then extract(year from age(nacimiento))::int end as edad,
         pronombres, crew, barrio, frase, numero, pose, avatar, retrato_url, creado
  from public.perfiles
  where usuario is not null and not public.bloqueado(id);

create or replace view public.lofts_publicos as
  select p.usuario, l.datos, l.portada_url, l.visitas, l.actualizado
  from public.lofts l join public.perfiles p on p.id = l.id
  where p.usuario is not null and not public.bloqueado(l.id);

-- Fotos y comentarios
drop policy if exists "veo posteos" on public.posteos;
create policy "veo posteos" on public.posteos for select to anon, authenticated using (
  not public.bloqueado(autor) and (
    visibilidad = 'publico' or autor = auth.uid()
    or exists (select 1 from public.amigos am where am.de = posteos.autor and am.a = auth.uid())));

drop policy if exists "veo comentarios" on public.comentarios;
create policy "veo comentarios" on public.comentarios for select to anon, authenticated using (
  not public.bloqueado(autor) and exists (select 1 from public.posteos p where p.id = posteo));

-- Amigos: no se puede agregar a alguien con quien hay un bloqueo
create or replace function public.amigo(usuario text, si boolean) returns void
language plpgsql security invoker set search_path = public as $$
declare otro uuid;
begin
  select id into otro from public.autores where autores.usuario = lower(amigo.usuario);
  if otro is null then raise exception 'No existe @%', usuario; end if;
  if si and public.bloqueado(otro) then raise exception 'No se puede agregar a @%', usuario; end if;
  if si then insert into public.amigos (de, a) values (auth.uid(), otro) on conflict do nothing;
  else delete from public.amigos where de = auth.uid() and a = otro; end if;
end $$;

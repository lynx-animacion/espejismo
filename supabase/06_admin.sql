-- ESPEJISMO · Etapa 6: herramientas de administración.
-- Pegalo entero en Supabase > SQL Editor > New query y tocá Run (después de 01 a 05).
-- Igual que los anteriores: los "drop ... if exists" solo rehacen reglas, vistas y funciones; ninguna tabla se borra.
--
-- Qué crea:
--   · admins: las cuentas administradoras. Solo se cambia desde el SQL Editor (nadie, ni un admin, puede tocarla desde el sitio).
--   · suspensiones: cuentas suspendidas (por un tiempo o sin fecha). Mientras dure, su perfil, loft, fotos y comentarios
--     no aparecen para nadie; no puede publicar, comentar, dar me gusta, agregar amigos, abrir lugares ni sumar llaves;
--     y como sus llaves de firma dejan de valer, en los espacios en vivo no la ve nadie.
--   · registro_admin: cada acción de un admin (quién, qué, a quién, cuándo).
--   · funciones admin_*: lo que usa admin.html (y los botones de admin del muro y del mapa). Todas comprueban que seas admin.
--
-- PARA HACERTE ADMIN (una sola vez, después de correr este archivo), cambiá tu.usuario por tu @ y corré:
--   insert into public.admins (id) select id from public.perfiles where usuario = 'tu.usuario';
-- Para sacar a alguien de admin:
--   delete from public.admins where id = (select id from public.perfiles where usuario = 'su.usuario');

-- ---------- Admins ----------
create table if not exists public.admins (
  id      uuid primary key references public.perfiles (id) on delete cascade,
  creado  timestamptz not null default now()
);
alter table public.admins enable row level security;
drop policy if exists "veo si soy admin" on public.admins;
create policy "veo si soy admin" on public.admins for select to authenticated using (id = auth.uid());
-- (sin reglas de alta, cambio ni baja: desde el sitio nadie puede tocar esta tabla)

create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (select 1 from public.admins where id = auth.uid());
$$;
grant execute on function public.es_admin() to anon, authenticated;

-- ---------- Suspensiones ----------
create table if not exists public.suspensiones (
  id      uuid primary key references public.perfiles (id) on delete cascade,
  hasta   timestamptz,                        -- null: sin fecha (hasta que un admin la levante)
  motivo  text check (char_length(motivo) <= 280),
  por     uuid references public.perfiles (id) on delete set null,
  creado  timestamptz not null default now()
);
alter table public.suspensiones enable row level security;
drop policy if exists "veo mi suspension" on public.suspensiones;
create policy "veo mi suspension" on public.suspensiones for select to authenticated using (id = auth.uid());

create or replace function public.suspendido(cuenta uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.suspensiones s where s.id = cuenta and (s.hasta is null or s.hasta > now()));
$$;
grant execute on function public.suspendido(uuid) to anon, authenticated;

-- Tu propia suspensión (para avisarte en el sitio)
create or replace function public.mi_suspension() returns table (hasta timestamptz, motivo text)
language sql stable security definer set search_path = public as $$
  select s.hasta, s.motivo from public.suspensiones s where s.id = auth.uid() and (s.hasta is null or s.hasta > now());
$$;
grant execute on function public.mi_suspension() to authenticated;

-- ---------- Registro ----------
create table if not exists public.registro_admin (
  id        bigint generated always as identity primary key,
  admin     uuid references public.perfiles (id) on delete set null,
  accion    text not null,
  objetivo  text,
  detalle   text,
  creado    timestamptz not null default now()
);
alter table public.registro_admin enable row level security;
-- (sin reglas: solo lo escriben y leen las funciones admin_*)
create or replace function public.anotar(accion text, objetivo text, detalle text) returns void
language sql security definer set search_path = public as $$
  insert into public.registro_admin (admin, accion, objetivo, detalle) values (auth.uid(), accion, objetivo, detalle);
$$;
revoke execute on function public.anotar(text, text, text) from public, anon, authenticated;

-- ---------- Lo suspendido no aparece y no puede crear nada ----------
create or replace view public.perfiles_publicos as
  select usuario, nombre,
         case when mostrar_edad and nacimiento is not null then extract(year from age(nacimiento))::int end as edad,
         pronombres, crew, barrio, frase, numero, pose, avatar, retrato_url, creado
  from public.perfiles
  where usuario is not null and not public.bloqueado(id) and not public.suspendido(id);

create or replace view public.lofts_publicos as
  select p.usuario, l.datos, l.portada_url, l.visitas, l.actualizado
  from public.lofts l join public.perfiles p on p.id = l.id
  where p.usuario is not null and not public.bloqueado(l.id) and not public.suspendido(l.id);

create or replace view public.llaves_publicas as
  select l.id, l.jwk, p.usuario from public.llaves l join public.perfiles p on p.id = l.usuario
  where p.usuario is not null and not public.suspendido(l.usuario);

drop policy if exists "veo posteos" on public.posteos;
create policy "veo posteos" on public.posteos for select to anon, authenticated using (
  not public.bloqueado(autor) and not public.suspendido(autor) and (
    visibilidad = 'publico' or autor = auth.uid()
    or exists (select 1 from public.amigos am where am.de = posteos.autor and am.a = auth.uid())));
drop policy if exists "publico posteos" on public.posteos;
create policy "publico posteos" on public.posteos for insert to authenticated with check (autor = auth.uid() and not public.suspendido(auth.uid()));
drop policy if exists "borro mis posteos" on public.posteos;
create policy "borro mis posteos" on public.posteos for delete to authenticated using (autor = auth.uid());

drop policy if exists "veo comentarios" on public.comentarios;
create policy "veo comentarios" on public.comentarios for select to anon, authenticated using (
  not public.bloqueado(autor) and not public.suspendido(autor) and exists (select 1 from public.posteos p where p.id = posteo));
drop policy if exists "comento" on public.comentarios;
create policy "comento" on public.comentarios for insert to authenticated with check (
  autor = auth.uid() and not public.suspendido(auth.uid()) and exists (select 1 from public.posteos p where p.id = posteo));

drop policy if exists "doy me gusta" on public.me_gusta;
create policy "doy me gusta" on public.me_gusta for insert to authenticated with check (
  usuario = auth.uid() and not public.suspendido(auth.uid()) and exists (select 1 from public.posteos p where p.id = posteo));

drop policy if exists "abro mi lugar" on public.lugares;
create policy "abro mi lugar" on public.lugares for insert to authenticated with check (duenio = auth.uid() and not public.suspendido(auth.uid()));

drop policy if exists "agrego amigos" on public.amigos;
create policy "agrego amigos" on public.amigos for insert to authenticated with check (de = auth.uid() and not public.suspendido(auth.uid()));

drop policy if exists "agrego mi llave" on public.llaves;
create policy "agrego mi llave" on public.llaves for insert to authenticated with check (usuario = auth.uid() and not public.suspendido(auth.uid()));

-- los admins pueden borrar cualquier foto del depósito (para no dejar fotos sueltas al borrar un posteo)
drop policy if exists "admin borra fotos" on storage.objects;
create policy "admin borra fotos" on storage.objects for delete to authenticated using (bucket_id = 'fotos' and public.es_admin());

-- ---------- Funciones de admin ----------
create or replace function public.admin_resumen() returns table (cuentas bigint, posteos bigint, comentarios bigint, lugares bigint, suspendidas bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo admins'; end if;
  return query select (select count(*) from public.perfiles where usuario is not null), (select count(*) from public.posteos),
    (select count(*) from public.comentarios), (select count(*) from public.lugares),
    (select count(*) from public.suspensiones s where s.hasta is null or s.hasta > now());
end $$;

create or replace function public.admin_cuenta(usuario text) returns table (
  usuario_ text, nombre text, mail text, creado timestamptz, admin boolean, suspendida_hasta timestamptz, suspendida boolean,
  motivo text, posteos bigint, comentarios bigint, lugar text, retrato_url text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo admins'; end if;
  return query
    select p.usuario, p.nombre, u.email::text, p.creado, exists (select 1 from public.admins a where a.id = p.id),
           s.hasta, (s.id is not null and (s.hasta is null or s.hasta > now())), s.motivo,
           (select count(*) from public.posteos po where po.autor = p.id), (select count(*) from public.comentarios c where c.autor = p.id),
           (select l.nombre || ' (' || l.id || ')' from public.lugares l where l.duenio = p.id), p.retrato_url
    from public.perfiles p join auth.users u on u.id = p.id left join public.suspensiones s on s.id = p.id
    where p.usuario = lower(admin_cuenta.usuario);
end $$;

-- dias: null = sin fecha
create or replace function public.admin_suspender(usuario text, dias integer, motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare otro uuid;
begin
  if not public.es_admin() then raise exception 'Solo admins'; end if;
  select id into otro from public.perfiles p where p.usuario = lower(admin_suspender.usuario);
  if otro is null then raise exception 'No existe @%', usuario; end if;
  if otro = auth.uid() then raise exception 'No te podés suspender a vos'; end if;
  if exists (select 1 from public.admins where id = otro) then raise exception 'No se puede suspender a otro admin'; end if;
  insert into public.suspensiones (id, hasta, motivo, por) values (otro, case when dias is null then null else now() + make_interval(days => dias) end, motivo, auth.uid())
    on conflict (id) do update set hasta = excluded.hasta, motivo = excluded.motivo, por = excluded.por, creado = now();
  perform public.anotar('suspender', '@' || lower(usuario), coalesce(dias || ' días', 'sin fecha') || coalesce(' · ' || motivo, ''));
end $$;

create or replace function public.admin_levantar(usuario text) returns void
language plpgsql security definer set search_path = public as $$
declare otro uuid;
begin
  if not public.es_admin() then raise exception 'Solo admins'; end if;
  select id into otro from public.perfiles p where p.usuario = lower(admin_levantar.usuario);
  delete from public.suspensiones where id = otro;
  perform public.anotar('levantar suspensión', '@' || lower(usuario), null);
end $$;

create or replace function public.admin_suspendidas() returns table (usuario text, hasta timestamptz, motivo text, por text, creado timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo admins'; end if;
  return query select p.usuario, s.hasta, s.motivo, a.usuario, s.creado
    from public.suspensiones s join public.perfiles p on p.id = s.id left join public.perfiles a on a.id = s.por
    where s.hasta is null or s.hasta > now() order by s.creado desc;
end $$;

-- Las fotos y comentarios más nuevos de todo el sitio (también los "Solo amigos" y los de cuentas suspendidas)
create or replace function public.admin_posteos(limite integer default 40) returns table (id uuid, usuario text, foto_url text, texto text, visibilidad text, creado timestamptz, comentarios bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo admins'; end if;
  return query select po.id, p.usuario, po.foto_url, po.texto, po.visibilidad, po.creado, (select count(*) from public.comentarios c where c.posteo = po.id)
    from public.posteos po join public.perfiles p on p.id = po.autor order by po.creado desc limit least(limite, 200);
end $$;

create or replace function public.admin_comentarios(limite integer default 60) returns table (id uuid, posteo uuid, usuario text, texto text, creado timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo admins'; end if;
  return query select c.id, c.posteo, p.usuario, c.texto, c.creado
    from public.comentarios c join public.perfiles p on p.id = c.autor order by c.creado desc limit least(limite, 300);
end $$;

create or replace function public.admin_borrar_posteo(posteo uuid, motivo text default null) returns text
language plpgsql security definer set search_path = public as $$
declare a uuid; u text;
begin
  if not public.es_admin() then raise exception 'Solo admins'; end if;
  select po.autor, p.usuario into a, u from public.posteos po join public.perfiles p on p.id = po.autor where po.id = admin_borrar_posteo.posteo;
  if a is null then raise exception 'Esa foto ya no existe'; end if;
  delete from public.posteos where id = admin_borrar_posteo.posteo;
  perform public.anotar('borrar foto', '@' || u, coalesce(motivo, '') );
  return a::text || '/' || admin_borrar_posteo.posteo::text || '.jpg';   -- la ruta del archivo, para borrarlo del depósito
end $$;

create or replace function public.admin_borrar_comentario(comentario uuid, motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare u text; t text;
begin
  if not public.es_admin() then raise exception 'Solo admins'; end if;
  select p.usuario, c.texto into u, t from public.comentarios c join public.perfiles p on p.id = c.autor where c.id = comentario;
  delete from public.comentarios where id = comentario;
  perform public.anotar('borrar comentario', '@' || coalesce(u, '?'), left(coalesce(t, ''), 120) || coalesce(' · ' || motivo, ''));
end $$;

create or replace function public.admin_cerrar_lugar(lugar text, motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare n text; u text;
begin
  if not public.es_admin() then raise exception 'Solo admins'; end if;
  select l.nombre, p.usuario into n, u from public.lugares l join public.perfiles p on p.id = l.duenio where l.id = lugar;
  delete from public.lugares where id = lugar;
  perform public.anotar('cerrar lugar', '@' || coalesce(u, '?'), coalesce(n, lugar) || coalesce(' · ' || motivo, ''));
end $$;

create or replace function public.admin_registro(limite integer default 100) returns table (admin text, accion text, objetivo text, detalle text, creado timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo admins'; end if;
  return query select p.usuario, r.accion, r.objetivo, r.detalle, r.creado
    from public.registro_admin r left join public.perfiles p on p.id = r.admin order by r.creado desc limit least(limite, 500);
end $$;

grant execute on function public.admin_resumen(), public.admin_cuenta(text), public.admin_suspender(text, integer, text), public.admin_levantar(text),
  public.admin_suspendidas(), public.admin_posteos(integer), public.admin_comentarios(integer), public.admin_borrar_posteo(uuid, text),
  public.admin_borrar_comentario(uuid, text), public.admin_cerrar_lugar(text, text), public.admin_registro(integer) to authenticated;
revoke execute on function public.admin_resumen(), public.admin_cuenta(text), public.admin_suspender(text, integer, text), public.admin_levantar(text),
  public.admin_suspendidas(), public.admin_posteos(integer), public.admin_comentarios(integer), public.admin_borrar_posteo(uuid, text),
  public.admin_borrar_comentario(uuid, text), public.admin_cerrar_lugar(text, text), public.admin_registro(integer) from anon;

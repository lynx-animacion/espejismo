-- ESPEJISMO · Etapa de seguridad: límites del lado del servidor
-- Pegalo en el SQL Editor de Supabase y tocá Run (después de 01 a 07). Se puede volver a correr sin romper nada.
--
-- Hasta ahora los topes (un mensaje por segundo y medio, etc.) los ponía el navegador, y alguien con conocimientos
-- puede saltearlos. Acá la base cuenta lo que hace cada cuenta y frena lo que pase de estos números:
--   · tabla limites: cuántas veces se puede hacer cada cosa por minuto, hora o día. Cambiá los números cuando quieras
--     (desde el Table Editor o con un update) y rigen al instante;
--   · tabla acciones: el registro de lo que hizo cada cuenta (se borra solo a los 2 días). Nadie la puede leer desde el sitio;
--   · los depósitos de imágenes: tamaño máximo, solo jpg/png, nombres fijos y un tope de fotos por cuenta;
--   · las direcciones de las imágenes (foto, retrato, portada) tienen que ser de tu Supabase: nadie puede poner
--     una imagen de otro sitio (que serviría para espiar quién mira un perfil);
--   · las visitas a un loft: solo suman las de gente con cuenta, y una por persona por día.
-- Cuando alguien pasa un límite, la base responde con el código PT429 y un texto que el sitio muestra tal cual.

-- ---------- Los números ----------
create table if not exists public.limites (
  accion   text not null,
  ventana  interval not null,
  maximo   integer not null check (maximo > 0),
  texto    text not null,                         -- lo que se le muestra a la persona
  primary key (accion, ventana)
);
alter table public.limites enable row level security;   -- sin reglas: desde el sitio no se lee ni se cambia
revoke all on public.limites from anon, authenticated;

-- "on conflict do nothing": si ya cambiaste un número, volver a correr este archivo no lo pisa
insert into public.limites (accion, ventana, maximo, texto) values
  ('posteo',     '1 hour',    10, 'publicaste muchas fotos en la última hora. Probá más tarde.'),
  ('posteo',     '1 day',     30, 'llegaste al máximo de fotos por hoy. Mañana podés seguir.'),
  ('comentario', '1 minute',   8, 'esperá un minuto antes de volver a comentar.'),
  ('comentario', '1 day',    300, 'llegaste al máximo de comentarios por hoy.'),
  ('me_gusta',   '1 minute',  30, 'esperá un minuto antes de seguir dando me gusta.'),
  ('me_gusta',   '1 day',   1000, 'llegaste al máximo de me gusta por hoy.'),
  ('amigo',      '1 hour',    30, 'agregaste a mucha gente en la última hora. Probá más tarde.'),
  ('amigo',      '1 day',    200, 'llegaste al máximo de amigos nuevos por hoy.'),
  ('bloqueo',    '1 hour',    30, 'bloqueaste a mucha gente en la última hora. Si te están molestando, denuncialo.'),
  ('lugar',      '1 hour',    20, 'cambiaste tu lugar muchas veces en la última hora. Probá más tarde.'),
  ('lugar',      '1 day',    100, 'llegaste al máximo de cambios de tu lugar por hoy.'),
  -- perfil y loft se guardan con "upsert": cada guardado cuenta dos veces
  ('perfil',     '1 hour',    60, 'guardaste tu perfil muchas veces en la última hora. Probá más tarde.'),
  ('perfil',     '1 day',    400, 'llegaste al máximo de guardados del perfil por hoy.'),
  ('loft',       '1 minute',  60, 'tu loft se está guardando demasiado seguido: esperá un minuto.'),
  ('loft',       '1 day',   4000, 'llegaste al máximo de guardados del loft por hoy.'),
  ('llave',      '1 day',     10, 'demasiados navegadores nuevos hoy. Probá mañana.'),
  ('visita',     '1 day',    300, 'demasiadas visitas por hoy.')
on conflict do nothing;

-- Topes fijos (no son por tiempo): fotos guardadas por cuenta
create table if not exists public.topes (
  que     text primary key,
  maximo  integer not null check (maximo > 0),
  texto   text not null
);
alter table public.topes enable row level security;
revoke all on public.topes from anon, authenticated;
insert into public.topes (que, maximo, texto) values
  ('fotos', 300, 'llegaste al máximo de 300 fotos en el muro. Borrá alguna para publicar otra.')
on conflict do nothing;

-- ---------- El registro ----------
create table if not exists public.acciones (
  usuario  uuid not null references auth.users on delete cascade,
  accion   text not null,
  creado   timestamptz not null default now()
);
create index if not exists acciones_cuenta on public.acciones (usuario, accion, creado desc);
alter table public.acciones enable row level security;
revoke all on public.acciones from anon, authenticated;

-- Anota una acción de la cuenta que está usando el sitio, o corta con PT429 si pasa algún límite.
-- Sin cuenta (el SQL Editor, o el sistema) no cuenta nada.
create or replace function public.contar(accion text) returns void
language plpgsql security definer set search_path = public as $$
declare yo uuid := auth.uid(); l record; hechas integer;
begin
  if yo is null then return; end if;
  -- dos pedidos al mismo tiempo de la misma cuenta esperan en fila (si no, los dos podrían pasar el último lugar)
  perform pg_advisory_xact_lock(hashtextextended(yo::text || ':' || contar.accion, 0));
  for l in select * from public.limites where limites.accion = contar.accion order by ventana loop
    select count(*) into hechas from public.acciones a
      where a.usuario = yo and a.accion = contar.accion and a.creado > now() - l.ventana;
    if hechas >= l.maximo then
      raise exception using errcode = 'PT429', message = 'Vas muy rápido: ' || l.texto;
    end if;
  end loop;
  insert into public.acciones (usuario, accion) values (yo, contar.accion);
  -- limpieza: lo de más de 2 días ya no sirve para ningún límite
  delete from public.acciones a where a.usuario = yo and a.accion = contar.accion and a.creado < now() - interval '2 days';
end $$;
revoke execute on function public.contar(text) from public, anon, authenticated;

-- ¿Se puede publicar una foto ahora? Devuelve null si sí, o el texto de por qué no.
-- El sitio la pregunta antes de subir la imagen (si no, la imagen subiría y después fallaría el posteo).
-- No anota nada: la que manda es la que corre al guardar el posteo.
create or replace function public.puedo_publicar() returns text
language plpgsql stable security definer set search_path = public as $$
declare yo uuid := auth.uid(); l record; t record;
begin
  if yo is null then return 'Entrá con tu cuenta para publicar.'; end if;
  if public.suspendido(yo) then return 'Tu cuenta está suspendida.'; end if;
  for l in select * from public.limites where accion = 'posteo' order by ventana loop
    if (select count(*) from public.acciones a where a.usuario = yo and a.accion = 'posteo' and a.creado > now() - l.ventana) >= l.maximo then
      return 'Vas muy rápido: ' || l.texto;
    end if;
  end loop;
  select * into t from public.topes where que = 'fotos';
  if found and (select count(*) from public.posteos where autor = yo) >= t.maximo then return 'Ya no hay lugar: ' || t.texto; end if;
  return null;
end $$;
revoke execute on function public.puedo_publicar() from public, anon;
grant execute on function public.puedo_publicar() to authenticated;

-- ---------- Cada tabla anota lo suyo ----------
create or replace function public.limite_tabla() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- sumar una visita (ver más abajo) guarda el loft de otra persona: eso no cuenta para los límites de nadie
  if tg_table_name = 'lofts' and current_setting('espejismo.sumando', true) = 'si' then return new; end if;
  perform public.contar(tg_argv[0]);
  return new;
end $$;

revoke execute on function public.limite_tabla() from public, anon, authenticated;

drop trigger if exists limite on public.posteos;
create trigger limite before insert on public.posteos for each row execute function public.limite_tabla('posteo');
drop trigger if exists limite on public.comentarios;
create trigger limite before insert on public.comentarios for each row execute function public.limite_tabla('comentario');
drop trigger if exists limite on public.me_gusta;
create trigger limite before insert on public.me_gusta for each row execute function public.limite_tabla('me_gusta');
drop trigger if exists limite on public.amigos;
create trigger limite before insert on public.amigos for each row execute function public.limite_tabla('amigo');
drop trigger if exists limite on public.bloqueos;
create trigger limite before insert on public.bloqueos for each row execute function public.limite_tabla('bloqueo');
drop trigger if exists limite on public.lugares;
create trigger limite before insert or update on public.lugares for each row execute function public.limite_tabla('lugar');
drop trigger if exists limite on public.perfiles;
create trigger limite before insert or update on public.perfiles for each row execute function public.limite_tabla('perfil');
drop trigger if exists limite on public.lofts;
create trigger limite before insert or update on public.lofts for each row execute function public.limite_tabla('loft');
drop trigger if exists limite on public.llaves;
create trigger limite before insert on public.llaves for each row execute function public.limite_tabla('llave');

-- ---------- Fotos guardadas por cuenta ----------
create or replace function public.posteos_tope() returns trigger
language plpgsql security definer set search_path = public as $$
declare t record;
begin
  select * into t from public.topes where que = 'fotos';
  if found and (select count(*) from public.posteos where autor = new.autor) >= t.maximo then
    raise exception using errcode = 'PT429', message = 'Ya no hay lugar: ' || t.texto;
  end if;
  return new;
end $$;
drop trigger if exists tope on public.posteos;
create trigger tope before insert on public.posteos for each row execute function public.posteos_tope();

-- ---------- Las imágenes tienen que ser de tu Supabase ----------
-- (https://<tu proyecto>.supabase.co/storage/v1/object/public/<depósito>/<tu cuenta>/<archivo>, con o sin ?t=...)
create or replace function public.imagen_mia(url text, deposito text, cuenta uuid, archivo text) returns boolean
language sql immutable as $$
  select url is null or url ~ ('^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/' || deposito || '/'
                               || cuenta::text || '/' || replace(archivo, '.', '\.') || '(\?[a-zA-Z0-9=&._-]*)?$')
$$;

-- (una función por tabla: Postgres no deja nombrar una columna que esa tabla no tiene, ni siquiera en un "if" que no corre)
create or replace function public.imagenes_posteo() returns trigger language plpgsql as $$
begin
  if not public.imagen_mia(new.foto_url, 'fotos', new.autor, new.id::text || '.jpg') then
    raise exception 'La foto tiene que estar en el depósito fotos de tu cuenta';
  end if;
  return new;
end $$;
create or replace function public.imagenes_perfil() returns trigger language plpgsql as $$
begin
  if not public.imagen_mia(new.retrato_url, 'retratos', new.id, 'retrato.png') then
    raise exception 'El retrato tiene que estar en el depósito retratos de tu cuenta';
  end if;
  -- el avatar es una lista corta de elecciones (cuerpo, prendas, colores): unos pocos KB
  if pg_column_size(new.avatar) > 20000 then raise exception 'El avatar es demasiado grande'; end if;
  return new;
end $$;
create or replace function public.imagenes_loft() returns trigger language plpgsql as $$
begin
  if not public.imagen_mia(new.portada_url, 'portadas', new.id, 'portada.jpg') then
    raise exception 'La portada tiene que estar en el depósito portadas de tu cuenta';
  end if;
  return new;
end $$;
-- solo cuando la dirección cambia: lo que ya estaba guardado no se vuelve a revisar
drop trigger if exists imagenes on public.posteos;
create trigger imagenes before insert on public.posteos for each row execute function public.imagenes_posteo();
drop trigger if exists imagenes on public.perfiles;
create trigger imagenes before insert or update of retrato_url, avatar on public.perfiles for each row execute function public.imagenes_perfil();
drop trigger if exists imagenes on public.lofts;
create trigger imagenes before insert or update of portada_url on public.lofts for each row execute function public.imagenes_loft();

-- ---------- Depósitos de imágenes ----------
-- Tamaño y tipo (Supabase lo controla al subir). El retrato sale de 420x420; las fotos, de 1600x1200 en jpg.
update storage.buckets set file_size_limit = 1048576, allowed_mime_types = array['image/png']  where id = 'retratos';   -- 1 MB
update storage.buckets set file_size_limit = 2097152, allowed_mime_types = array['image/jpeg'] where id = 'portadas';   -- 2 MB
update storage.buckets set file_size_limit = 3145728, allowed_mime_types = array['image/jpeg'] where id = 'fotos';      -- 3 MB

-- ¿Puede esta cuenta subir una foto más al depósito? (lo usa la regla de abajo; con security definer, para que
-- pueda contar sin pasar por las reglas de lectura del depósito ni de la tabla topes)
-- No más que el tope de fotos del muro (más unas pocas de margen por si una subida quedó a medias), ni más de 40 por día.
create or replace function public.puedo_subir_foto() returns boolean
language sql stable security definer set search_path = public, storage as $$
  select auth.uid() is not null and not public.suspendido(auth.uid())
    and (select count(*) from storage.objects o where o.bucket_id = 'fotos' and (storage.foldername(o.name))[1] = auth.uid()::text
           and o.created_at > now() - interval '1 day') < 40
    and (select count(*) from storage.objects o where o.bucket_id = 'fotos' and (storage.foldername(o.name))[1] = auth.uid()::text)
          < coalesce((select maximo from public.topes where que = 'fotos'), 300) + 10
$$;
revoke execute on function public.puedo_subir_foto() from public, anon;
grant execute on function public.puedo_subir_foto() to authenticated;
drop function if exists public.fotos_subidas(interval);

-- Nombres fijos: retrato.png, portada.jpg y <id del posteo>.jpg, siempre en la carpeta de tu cuenta.
drop policy if exists "subo mis fotos" on storage.objects;
create policy "subo mis fotos" on storage.objects for insert to authenticated with check (
  bucket_id = 'fotos'
  and name ~ ('^' || auth.uid()::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$')
  and public.puedo_subir_foto());

drop policy if exists "subo mi retrato" on storage.objects;
create policy "subo mi retrato" on storage.objects for insert to authenticated
  with check (bucket_id = 'retratos' and name = auth.uid()::text || '/retrato.png');
drop policy if exists "cambio mi retrato" on storage.objects;
create policy "cambio mi retrato" on storage.objects for update to authenticated
  using (bucket_id = 'retratos' and name = auth.uid()::text || '/retrato.png')
  with check (bucket_id = 'retratos' and name = auth.uid()::text || '/retrato.png');

drop policy if exists "subo mi portada" on storage.objects;
create policy "subo mi portada" on storage.objects for insert to authenticated
  with check (bucket_id = 'portadas' and name = auth.uid()::text || '/portada.jpg');
drop policy if exists "cambio mi portada" on storage.objects;
create policy "cambio mi portada" on storage.objects for update to authenticated
  using (bucket_id = 'portadas' and name = auth.uid()::text || '/portada.jpg')
  with check (bucket_id = 'portadas' and name = auth.uid()::text || '/portada.jpg');

-- ---------- Visitas a un loft ----------
-- Solo con cuenta, y una por persona por loft por día (sin cuenta no hay forma de saber si es la misma persona recargando)
create or replace function public.sumar_visita(usuario text) returns void
language plpgsql security definer set search_path = public as $$
declare yo uuid := auth.uid(); loft uuid;
begin
  if yo is null then return; end if;
  select l.id into loft from public.lofts l join public.perfiles p on p.id = l.id where p.usuario = lower(sumar_visita.usuario);
  if loft is null or loft = yo then return; end if;
  if exists (select 1 from public.acciones a where a.usuario = yo and a.accion = 'visita:' || loft::text and a.creado > now() - interval '1 day') then return; end if;
  perform public.contar('visita');
  insert into public.acciones (usuario, accion) values (yo, 'visita:' || loft::text);
  delete from public.acciones a where a.usuario = yo and a.accion like 'visita:%' and a.creado < now() - interval '2 days';
  perform set_config('espejismo.sumando', 'si', true);
  update public.lofts set visitas = visitas + 1 where id = loft;
end $$;
revoke execute on function public.sumar_visita(text) from public, anon;
grant execute on function public.sumar_visita(text) to authenticated;

-- ---------- Para el panel de admin ----------
-- Quién hizo más cosas en las últimas 24 horas, para ver si alguien anda al borde de los límites
-- (lo que se frenó no queda anotado: solo lo que pasó).
create or replace function public.admin_actividad(limite integer default 20)
returns table (usuario text, accion text, cantidad bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo admins'; end if;
  return query
    select p.usuario, a.accion, count(*) from public.acciones a join public.perfiles p on p.id = a.usuario
    where a.creado > now() - interval '1 day' and a.accion not like 'visita:%'
    group by p.usuario, a.accion order by count(*) desc limit least(limite, 200);
end $$;
revoke execute on function public.admin_actividad(integer) from public, anon;
grant execute on function public.admin_actividad(integer) to authenticated;

-- ---------- Permisos de funciones ----------
-- Postgres deja llamar cualquier función a "public" (todos) salvo que se le saque: las de admin y denunciar ya
-- comprobaban la cuenta adentro, pero así ni siquiera se pueden llamar sin cuenta.
revoke execute on function public.admin_resumen(), public.admin_cuenta(text), public.admin_suspender(text, integer, text), public.admin_levantar(text),
  public.admin_suspendidas(), public.admin_posteos(integer), public.admin_comentarios(integer), public.admin_borrar_posteo(uuid, text),
  public.admin_borrar_comentario(uuid, text), public.admin_cerrar_lugar(text, text), public.admin_registro(integer),
  public.admin_denuncias(text, integer), public.admin_resolver_denuncia(uuid, text, text),
  public.denunciar(text, text, text, text, jsonb), public.bloquear(text, boolean), public.amigo(text, boolean) from public, anon;

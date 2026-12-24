-- ESPEJISMO · Notificaciones
-- Pegalo en el SQL Editor de Supabase y tocá Run (después de 01 a 13). Se puede volver a correr sin romper nada.
--
-- Avisos dentro del sitio (la campanita al lado de tu @). Los crea la base sola, cuando pasa algo:
--   · me_gusta    — a alguien le gustó tu foto (uno por persona por foto, aunque saque y vuelva a poner el me gusta);
--   · comentario  — alguien comentó tu foto;
--   · mencion     — alguien te nombró con tu @ en un comentario o en el texto de una foto (solo si vos podés ver esa foto);
--   · amigo       — alguien te agregó a sus amigos;
--   · visita      — alguien visitó tu loft (uno por persona por día, como las visitas);
--   · denuncia    — revisamos una denuncia que hiciste (sin detalles de qué se decidió);
--   · admin       — (solo admins) entró una denuncia nueva.
-- Nadie recibe avisos de alguien con quien hay un bloqueo (para los dos lados), ni de sí mismo.
-- Se borran solos: las leídas a los 30 días, las otras a los 90.

create table if not exists public.notificaciones (
  id          bigint generated always as identity primary key,
  para        uuid not null references public.perfiles (id) on delete cascade,
  de          uuid references public.perfiles (id) on delete cascade,
  tipo        text not null check (tipo in ('me_gusta', 'comentario', 'mencion', 'amigo', 'visita', 'denuncia', 'admin')),
  posteo      uuid references public.posteos (id) on delete cascade,
  texto       text check (char_length(texto) <= 160),
  clave       text unique,             -- para no repetir el mismo aviso (ej. me_gusta:<foto>:<quién>)
  leida       boolean not null default false,
  creado      timestamptz not null default now()
);
create index if not exists notificaciones_para on public.notificaciones (para, creado desc);
create index if not exists notificaciones_sin_leer on public.notificaciones (para) where not leida;

alter table public.notificaciones enable row level security;
drop policy if exists "veo mis avisos" on public.notificaciones;
drop policy if exists "borro mis avisos" on public.notificaciones;
create policy "veo mis avisos" on public.notificaciones for select to authenticated using (para = auth.uid());
create policy "borro mis avisos" on public.notificaciones for delete to authenticated using (para = auth.uid());
revoke insert, update on public.notificaciones from anon, authenticated;   -- se marcan leídas con marcar_leidas()

-- ---------- Crear un aviso ----------
-- (para la base: la llaman los disparadores de abajo; desde el sitio no se puede)
create or replace function public.avisar(para uuid, tipo text, de uuid default null, posteo uuid default null, texto text default null, clave text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if para is null or para is not distinct from de then return; end if;
  if de is not null and exists (select 1 from public.bloqueos b where (b.de = avisar.de and b.a = avisar.para) or (b.de = avisar.para and b.a = avisar.de)) then return; end if;
  if not exists (select 1 from public.perfiles where id = avisar.para) then return; end if;
  insert into public.notificaciones (para, de, tipo, posteo, texto, clave)
    values (avisar.para, avisar.de, avisar.tipo, avisar.posteo, left(avisar.texto, 160), avisar.clave)
    on conflict on constraint notificaciones_clave_key do nothing;
  -- limpieza de esa cuenta
  delete from public.notificaciones n where n.para = avisar.para
    and ((n.leida and n.creado < now() - interval '30 days') or n.creado < now() - interval '90 days');
end $$;
revoke execute on function public.avisar(uuid, text, uuid, uuid, text, text) from public, anon, authenticated;

-- Menciones: cada @usuario que aparezca en un texto (hasta 5), si esa persona puede ver la foto
create or replace function public.avisar_menciones(texto text, de uuid, posteo uuid, origen text)
returns void language plpgsql security definer set search_path = public as $$
declare m text; quien uuid; p record; n integer := 0;
begin
  if texto is null or position('@' in texto) = 0 then return; end if;
  select * into p from public.posteos where id = posteo;
  if not found then return; end if;
  for m in select distinct lower(regexp_replace(x[1], '[.]+$', '')) from regexp_matches(texto, '@([a-zA-Z0-9._]{3,20})', 'g') x loop
    exit when n >= 5;
    select id into quien from public.perfiles where usuario = m;
    if quien is null or quien = de then continue; end if;
    if quien = p.autor and origen like 'c%' then continue; end if;   -- en un comentario, a quien sacó la foto ya le llega el aviso del comentario
    -- ¿la puede ver? (pública, es de esa persona, o el autor la tiene de amiga)
    if p.visibilidad <> 'publico' and quien <> p.autor and not exists (select 1 from public.amigos a where a.de = p.autor and a.a = quien) then continue; end if;
    perform public.avisar(quien, 'mencion', de, posteo, left(texto, 160), 'mencion:' || origen || ':' || quien);
    n := n + 1;
  end loop;
end $$;
revoke execute on function public.avisar_menciones(text, uuid, uuid, text) from public, anon, authenticated;

-- ---------- Disparadores ----------
create or replace function public.avisos_actividad() returns trigger
language plpgsql security definer set search_path = public as $$
declare autor_foto uuid;
begin
  if tg_table_name = 'me_gusta' then
    select autor into autor_foto from public.posteos where id = new.posteo;
    perform public.avisar(autor_foto, 'me_gusta', new.usuario, new.posteo, null, 'me_gusta:' || new.posteo || ':' || new.usuario);
  elsif tg_table_name = 'comentarios' then
    select autor into autor_foto from public.posteos where id = new.posteo;
    perform public.avisar(autor_foto, 'comentario', new.autor, new.posteo, new.texto, 'comentario:' || new.id);
    perform public.avisar_menciones(new.texto, new.autor, new.posteo, 'c' || new.id);
  elsif tg_table_name = 'posteos' then
    perform public.avisar_menciones(new.texto, new.autor, new.id, 'p' || new.id);
  elsif tg_table_name = 'amigos' then
    perform public.avisar(new.a, 'amigo', new.de, null, null, 'amigo:' || new.de || ':' || new.a);
  end if;
  return new;
end $$;
revoke execute on function public.avisos_actividad() from public, anon, authenticated;
drop trigger if exists avisos on public.me_gusta;
create trigger avisos after insert on public.me_gusta for each row execute function public.avisos_actividad();
drop trigger if exists avisos on public.comentarios;
create trigger avisos after insert on public.comentarios for each row execute function public.avisos_actividad();
drop trigger if exists avisos on public.posteos;
create trigger avisos after insert on public.posteos for each row execute function public.avisos_actividad();
drop trigger if exists avisos on public.amigos;
create trigger avisos after insert on public.amigos for each row execute function public.avisos_actividad();

-- Si alguien te saca de amigos y te vuelve a agregar, el aviso vuelve a aparecer (se borra el anterior)
create or replace function public.avisos_amigo_fuera() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.notificaciones where clave = 'amigo:' || old.de || ':' || old.a and leida;
  return old;
end $$;
revoke execute on function public.avisos_amigo_fuera() from public, anon, authenticated;
drop trigger if exists avisos_fuera on public.amigos;
create trigger avisos_fuera after delete on public.amigos for each row execute function public.avisos_amigo_fuera();

-- Visitas: al sumar una visita (una por persona por loft por día, ver 08 y 12), también un aviso
create or replace function public.avisos_visita() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('espejismo.sumando', true) = 'si' and new.visitas > old.visitas and auth.uid() is not null then
    perform public.avisar(new.id, 'visita', auth.uid(), null, null,
      'visita:' || new.id || ':' || auth.uid() || ':' || (now() at time zone 'America/Argentina/Buenos_Aires')::date);
  end if;
  return new;
end $$;
revoke execute on function public.avisos_visita() from public, anon, authenticated;
drop trigger if exists avisos_visita on public.lofts;
create trigger avisos_visita after update of visitas on public.lofts for each row execute function public.avisos_visita();

-- Denuncias: a los admins cuando entra una; a quien denunció cuando se revisa
create or replace function public.avisos_denuncia() returns trigger
language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  if tg_op = 'INSERT' then
    for a in select id from public.admins loop
      perform public.avisar(a, 'admin', null, null,
        'Denuncia nueva: ' || case new.motivo when 'menor' then 'pone en riesgo a un menor' when 'acoso' then 'acoso o amenazas'
          when 'odio' then 'odio o discriminación' when 'sexual' then 'contenido sexual' when 'suplantacion' then 'suplantación'
          when 'spam' then 'spam o estafa' else 'otra cosa' end, 'admin:' || new.id || ':' || a);
    end loop;
  elsif new.estado <> 'abierta' and old.estado = 'abierta' and new.autor is not null then
    perform public.avisar(new.autor, 'denuncia', null, null,
      'Revisamos una denuncia que hiciste. Gracias por ayudar a cuidar Espejismo.', 'denuncia:' || new.id);
  end if;
  return new;
end $$;
revoke execute on function public.avisos_denuncia() from public, anon, authenticated;
drop trigger if exists avisos on public.denuncias;
create trigger avisos after insert or update of estado on public.denuncias for each row execute function public.avisos_denuncia();

-- ---------- Para el sitio ----------
-- Tus avisos, con quién (su @ y retrato) y la foto (si hay), los más nuevos primero
create or replace function public.mis_avisos(limite integer default 30)
returns table (id bigint, tipo text, de text, retrato text, posteo uuid, foto text, texto text, leida boolean, creado timestamptz)
language sql stable security definer set search_path = public as $$
  select n.id, n.tipo, p.usuario, p.retrato_url, n.posteo, po.foto_url, n.texto, n.leida, n.creado
  from public.notificaciones n
  left join public.perfiles p on p.id = n.de
  left join public.posteos po on po.id = n.posteo
  where n.para = auth.uid()
    and (n.de is null or not exists (select 1 from public.bloqueos b where (b.de = n.para and b.a = n.de) or (b.de = n.de and b.a = n.para)))
  order by n.creado desc, n.id desc
  limit least(greatest(coalesce(limite, 30), 1), 100)
$$;
revoke execute on function public.mis_avisos(integer) from public, anon;
grant execute on function public.mis_avisos(integer) to authenticated;

-- Cuántos sin leer (para el numerito de la campanita)
create or replace function public.avisos_sin_leer() returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::integer from public.notificaciones n where n.para = auth.uid() and not n.leida
    and (n.de is null or not exists (select 1 from public.bloqueos b where (b.de = n.para and b.a = n.de) or (b.de = n.de and b.a = n.para)))
$$;
revoke execute on function public.avisos_sin_leer() from public, anon;
grant execute on function public.avisos_sin_leer() to authenticated;

-- Marcar como leídas (todas, o hasta un id)
create or replace function public.marcar_leidas(hasta bigint default null) returns void
language sql security definer set search_path = public as $$
  update public.notificaciones set leida = true where para = auth.uid() and not leida and (hasta is null or id <= hasta)
$$;
revoke execute on function public.marcar_leidas(bigint) from public, anon;
grant execute on function public.marcar_leidas(bigint) to authenticated;

-- Para que la campanita se entere al instante (Realtime). Si no, el sitio igual pregunta cada un minuto.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'notificaciones') then
    execute 'alter publication supabase_realtime add table public.notificaciones';
  end if;
end $$;

-- mis_datos(): tus avisos no se suman (son de otros sobre vos y se borran solos).

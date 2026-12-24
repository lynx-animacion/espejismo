-- ESPEJISMO · La economía de los clicks
-- Pegalo en el SQL Editor de Supabase y tocá Run (después de 01 a 11). Se puede volver a correr sin romper nada.
--
-- Los clicks son la moneda del juego: no se compran con dinero, se ganan usando el sitio y se gastan adentro.
--   · saldos: cuántos clicks tiene cada cuenta. Solo lo cambian las funciones de este archivo (desde el sitio nadie puede);
--   · movimientos: cada suma y cada resta, con su motivo (tu historial). Una "clave" evita que algo se pague dos veces;
--   · premios: cuánto da cada cosa y hasta cuántas veces por día. Cambiá los números cuando quieras (Table Editor);
--   · articulos: lo que se compra (lugares, muebles, prendas y peinados especiales) y su precio. Lo que no está en
--     esta tabla es gratis. Para hacer especial un mueble o prenda, agregá una fila; para liberarlo, borrala;
--   · compras: lo que desbloqueó cada cuenta (se compra una vez y se usa todas las veces que quieras).
-- Cómo se gana: 1.000 al crear la cuenta; un premio por entrar cada día (más grande con racha); objetivos de primeros
-- pasos (una vez cada uno); y actividad: publicar fotos, recibir me gusta, comentarios y visitas (con tope por día).

-- ---------- Tablas ----------
create table if not exists public.saldos (
  cuenta       uuid primary key references public.perfiles (id) on delete cascade,
  clicks       integer not null default 0 check (clicks >= 0),
  racha        integer not null default 0,     -- días seguidos entrando
  ultimo_dia   date                            -- último día que cobró el premio diario (hora de Argentina)
);
create table if not exists public.movimientos (
  id        bigint generated always as identity primary key,
  cuenta    uuid not null references public.perfiles (id) on delete cascade,
  cantidad  integer not null,                  -- positivo: ganó; negativo: gastó
  motivo    text not null,                     -- bienvenida, diario, logro, posteo, me_gusta, comentario, visita, compra, admin
  detalle   text,
  clave     text unique,                       -- lo que no se puede pagar dos veces (ej. logro:foto:<cuenta>)
  creado    timestamptz not null default now()
);
create index if not exists movimientos_cuenta on public.movimientos (cuenta, creado desc);
create index if not exists movimientos_hoy on public.movimientos (cuenta, motivo, creado);

create table if not exists public.premios (
  motivo   text primary key,
  clicks   integer not null check (clicks >= 0),
  max_dia  integer,                            -- null: sin tope
  texto    text not null
);
insert into public.premios (motivo, clicks, max_dia, texto) values
  ('bienvenida', 1000, null, 'Bienvenida a Espejismo'),
  ('diario',       20, 1,    'Premio por entrar hoy'),          -- más 5 por cada día de racha, hasta 50
  ('posteo',       10, 3,    'Publicaste una foto'),
  ('me_gusta',      2, 20,   'Le gustó tu foto a alguien'),
  ('comentario',    2, 10,   'Comentaron tu foto'),
  ('visita',        5, 10,   'Visitaron tu loft'),
  ('logro:avatar',     50, null, 'Diseñaste tu avatar'),
  ('logro:credencial', 30, null, 'Completaste tu credencial'),
  ('logro:loft',       30, null, 'Pusiste tres muebles en tu loft'),
  ('logro:foto',       50, null, 'Publicaste tu primera foto'),
  ('logro:amigo',      30, null, 'Agregaste a tu primer amigo')
on conflict (motivo) do nothing;

create table if not exists public.articulos (
  id      text primary key,                    -- el nombre del mueble o prenda (como en el .glb) o lugar:<tipo>
  tipo    text not null check (tipo in ('lugar', 'mueble', 'prenda')),
  nombre  text not null,
  precio  integer not null check (precio > 0)
);
insert into public.articulos (id, tipo, nombre, precio) values
  ('lugar:bar',     'lugar', 'Bar',              500),
  ('lugar:disco',   'lugar', 'Discoteca',        800),
  ('lugar:publico', 'lugar', 'Espacio público',  200),
  ('cama_4',        'mueble', 'Cama 4',          300),
  ('sillon_3',      'mueble', 'Sillón 3',        200),
  ('sillon_6',      'mueble', 'Sillón 6',        250),
  ('sillon_8',      'mueble', 'Sillón 8',        200),
  ('lampara_7',     'mueble', 'Lámpara 7',       120),
  ('lampara_11',    'mueble', 'Lámpara 11',      150),
  ('zapatillas_4',  'prenda', 'Zapatillas 4',    150),
  ('top_2',         'prenda', 'Top 2',           150),
  ('cargo',         'prenda', 'Cargo',           120),
  ('carre',         'prenda', 'Carré',           150),
  ('cola_de_caballo','prenda','Cola de caballo', 100),
  ('peinado_4',     'prenda', 'Peinado 4',       150)
on conflict (id) do nothing;

create table if not exists public.compras (
  cuenta    uuid not null references public.perfiles (id) on delete cascade,
  articulo  text not null references public.articulos (id) on delete cascade,
  creado    timestamptz not null default now(),
  primary key (cuenta, articulo)
);

-- Reglas: cada cuenta lee lo suyo; el catálogo y los premios los lee cualquiera; nadie escribe desde el sitio
alter table public.saldos enable row level security;
alter table public.movimientos enable row level security;
alter table public.premios enable row level security;
alter table public.articulos enable row level security;
alter table public.compras enable row level security;
drop policy if exists "veo mi saldo" on public.saldos;
drop policy if exists "veo mis movimientos" on public.movimientos;
drop policy if exists "veo los premios" on public.premios;
drop policy if exists "veo el catalogo" on public.articulos;
drop policy if exists "veo mis compras" on public.compras;
create policy "veo mi saldo"        on public.saldos      for select to authenticated using (cuenta = auth.uid());
create policy "veo mis movimientos" on public.movimientos for select to authenticated using (cuenta = auth.uid());
create policy "veo los premios"     on public.premios     for select to anon, authenticated using (true);
create policy "veo el catalogo"     on public.articulos   for select to anon, authenticated using (true);
create policy "veo mis compras"     on public.compras     for select to authenticated using (cuenta = auth.uid());
revoke insert, update, delete on public.saldos, public.movimientos, public.premios, public.articulos, public.compras from anon, authenticated;

-- ---------- El corazón: mover clicks ----------
-- Suma (o resta) clicks a una cuenta y lo anota. Con clave: si ya se pagó, no hace nada y devuelve 0.
-- Con tope por día (premios.max_dia): pasado el tope, no paga. Devuelve cuánto movió.
create or replace function public.mover_clicks(cuenta uuid, cantidad integer, motivo text, detalle text default null, clave text default null)
returns integer language plpgsql security definer set search_path = public as $$
declare tope integer; hoy integer; n bigint;
begin
  if cuenta is null or cantidad = 0 then return 0; end if;
  if not exists (select 1 from public.perfiles where id = cuenta) then return 0; end if;
  insert into public.saldos (cuenta) values (mover_clicks.cuenta) on conflict do nothing;
  perform 1 from public.saldos s where s.cuenta = mover_clicks.cuenta for update;   -- en fila, de a uno por cuenta
  if cantidad > 0 then
    select max_dia into tope from public.premios p where p.motivo = mover_clicks.motivo;
    if tope is not null then
      select count(*) into hoy from public.movimientos m
        where m.cuenta = mover_clicks.cuenta and m.motivo = mover_clicks.motivo
          and m.creado >= date_trunc('day', now() at time zone 'America/Argentina/Buenos_Aires') at time zone 'America/Argentina/Buenos_Aires';
      if hoy >= tope then return 0; end if;
    end if;
  end if;
  insert into public.movimientos (cuenta, cantidad, motivo, detalle, clave)
    values (mover_clicks.cuenta, mover_clicks.cantidad, mover_clicks.motivo, mover_clicks.detalle, mover_clicks.clave)
    on conflict on constraint movimientos_clave_key do nothing returning id into n;
  if n is null then return 0; end if;   -- ya pagado
  update public.saldos s set clicks = s.clicks + mover_clicks.cantidad where s.cuenta = mover_clicks.cuenta;   -- el check impide quedar en negativo
  return cantidad;
exception when check_violation then
  raise exception using errcode = 'PT402', message = 'No te alcanzan los clicks';
end $$;
revoke execute on function public.mover_clicks(uuid, integer, text, text, text) from public, anon, authenticated;

-- Paga un premio de la tabla premios (si existe y la cuenta no está suspendida)
create or replace function public.premiar(cuenta uuid, motivo text, detalle text default null, clave text default null)
returns integer language plpgsql security definer set search_path = public as $$
declare c integer; t text;
begin
  if cuenta is null or public.suspendido(cuenta) then return 0; end if;
  select p.clicks, p.texto into c, t from public.premios p where p.motivo = premiar.motivo;
  if c is null or c = 0 then return 0; end if;
  return public.mover_clicks(cuenta, c, motivo, coalesce(detalle, t), clave);
end $$;
revoke execute on function public.premiar(uuid, text, text, text) from public, anon, authenticated;

-- ---------- Bienvenida: 1.000 clicks al crear el perfil (y a las cuentas que ya existían, la primera vez) ----------
create or replace function public.clicks_bienvenida() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.premiar(new.id, 'bienvenida', null, 'bienvenida:' || new.id);
  return new;
end $$;
drop trigger if exists clicks_bienvenida on public.perfiles;
create trigger clicks_bienvenida after insert on public.perfiles for each row execute function public.clicks_bienvenida();

-- ---------- Tu estado: saldo, racha, objetivos y compras ----------
create or replace function public.mis_clicks() returns jsonb
language plpgsql security definer set search_path = public as $$
declare yo uuid := auth.uid(); s record;
begin
  if yo is null then raise exception 'Hay que entrar con una cuenta'; end if;
  if not exists (select 1 from public.perfiles where id = yo) then return null; end if;
  perform public.premiar(yo, 'bienvenida', null, 'bienvenida:' || yo);   -- cuentas de antes de este archivo
  select * into s from public.saldos where cuenta = yo;
  return jsonb_build_object(
    'saldo', coalesce(s.clicks, 0), 'racha', coalesce(s.racha, 0),
    'cobro_hoy', s.ultimo_dia = (now() at time zone 'America/Argentina/Buenos_Aires')::date,
    'logros', coalesce((select jsonb_agg(substr(m.motivo, 7)) from public.movimientos m where m.cuenta = yo and m.motivo like 'logro:%'), '[]'),
    'compras', coalesce((select jsonb_agg(c.articulo) from public.compras c where c.cuenta = yo), '[]'),
    'ultimos', coalesce((select jsonb_agg(x) from (select m.cantidad, m.motivo, m.detalle, m.creado from public.movimientos m
                          where m.cuenta = yo order by m.creado desc, m.id desc limit 15) x), '[]'));
end $$;
revoke execute on function public.mis_clicks() from public, anon;
grant execute on function public.mis_clicks() to authenticated;

-- ---------- Premio diario ----------
-- Una vez por día (hora de Argentina). Racha: días seguidos; 20 clicks + 5 por cada día de racha, hasta 50.
-- Devuelve {clicks, racha} (clicks 0 si ya lo cobró hoy).
create or replace function public.cobrar_diario() returns jsonb
language plpgsql security definer set search_path = public as $$
declare yo uuid := auth.uid(); hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date; s record; r integer; base integer; pago integer;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then return jsonb_build_object('clicks', 0, 'racha', 0); end if;
  if public.suspendido(yo) then return jsonb_build_object('clicks', 0, 'racha', 0); end if;
  insert into public.saldos (cuenta) values (yo) on conflict do nothing;
  select * into s from public.saldos where cuenta = yo for update;
  if s.ultimo_dia = hoy then return jsonb_build_object('clicks', 0, 'racha', s.racha); end if;
  r := case when s.ultimo_dia = hoy - 1 then s.racha + 1 else 1 end;
  select clicks into base from public.premios where motivo = 'diario';
  pago := public.mover_clicks(yo, least(coalesce(base, 20) + 5 * (r - 1), coalesce(base, 20) + 30), 'diario',
                              'Premio por entrar' || case when r > 1 then ' (' || r || ' días seguidos)' else '' end, 'diario:' || yo || ':' || hoy);
  update public.saldos set racha = r, ultimo_dia = hoy where cuenta = yo;
  return jsonb_build_object('clicks', pago, 'racha', r);
end $$;
revoke execute on function public.cobrar_diario() from public, anon;
grant execute on function public.cobrar_diario() to authenticated;

-- ---------- Objetivos de primeros pasos ----------
-- La base comprueba cada uno (no alcanza con que el sitio diga que se cumplió) y paga los que falten.
-- Devuelve la lista de los que pagó ahora: [{logro, clicks, texto}].
create or replace function public.revisar_logros() returns jsonb
language plpgsql security definer set search_path = public as $$
declare yo uuid := auth.uid(); p record; l record; cumplido boolean; pagado integer; out jsonb := '[]';
begin
  if yo is null then return out; end if;
  select * into p from public.perfiles where id = yo;
  if not found then return out; end if;
  for l in select * from public.premios where motivo like 'logro:%' loop
    cumplido := case substr(l.motivo, 7)
      when 'avatar'     then p.avatar ? 'cuerpo' and p.retrato_url is not null
      when 'credencial' then p.nombre is not null and p.nacimiento is not null
      when 'loft'       then coalesce((select jsonb_array_length(coalesce(lf.datos -> 'objetos', '[]')) from public.lofts lf where lf.id = yo), 0) >= 3
      when 'foto'       then exists (select 1 from public.posteos po where po.autor = yo)
      when 'amigo'      then exists (select 1 from public.amigos a where a.de = yo)
      else false end;
    if cumplido then
      pagado := public.premiar(yo, l.motivo, null, l.motivo || ':' || yo);
      if pagado > 0 then out := out || jsonb_build_object('logro', substr(l.motivo, 7), 'clicks', pagado, 'texto', l.texto); end if;
    end if;
  end loop;
  return out;
end $$;
revoke execute on function public.revisar_logros() from public, anon;
grant execute on function public.revisar_logros() to authenticated;

-- ---------- Actividad: premios para quien recibe ----------
create or replace function public.clicks_actividad() returns trigger
language plpgsql security definer set search_path = public as $$
declare duenio uuid;
begin
  if tg_table_name = 'posteos' then
    perform public.premiar(new.autor, 'posteo', null, 'posteo:' || new.id);
  elsif tg_table_name = 'me_gusta' then
    select autor into duenio from public.posteos where id = new.posteo;
    if duenio is distinct from new.usuario then   -- tus propios me gusta no suman; y cada persona paga una sola vez por foto
      perform public.premiar(duenio, 'me_gusta', null, 'me_gusta:' || new.posteo || ':' || new.usuario);
    end if;
  elsif tg_table_name = 'comentarios' then
    select autor into duenio from public.posteos where id = new.posteo;
    if duenio is distinct from new.autor then     -- una vez por persona por foto, aunque comente muchas veces
      perform public.premiar(duenio, 'comentario', null, 'comentario:' || new.posteo || ':' || new.autor);
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.clicks_actividad() from public, anon, authenticated;
drop trigger if exists clicks_actividad on public.posteos;
create trigger clicks_actividad after insert on public.posteos for each row execute function public.clicks_actividad();
drop trigger if exists clicks_actividad on public.me_gusta;
create trigger clicks_actividad after insert on public.me_gusta for each row execute function public.clicks_actividad();
drop trigger if exists clicks_actividad on public.comentarios;
create trigger clicks_actividad after insert on public.comentarios for each row execute function public.clicks_actividad();

-- Visitas: sumar_visita (de 08_limites.sql) ya cuenta una por persona por loft por día; ahora además paga a la dueña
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
  perform public.premiar(loft, 'visita', null, 'visita:' || loft || ':' || yo || ':' || (now() at time zone 'America/Argentina/Buenos_Aires')::date);
end $$;
revoke execute on function public.sumar_visita(text) from public, anon;
grant execute on function public.sumar_visita(text) to authenticated;

-- ---------- Comprar ----------
-- Muebles y prendas especiales: se compran una vez. Devuelve el saldo que queda.
create or replace function public.comprar(articulo text) returns integer
language plpgsql security definer set search_path = public as $$
declare yo uuid := auth.uid(); a record; queda integer;
begin
  if yo is null then raise exception 'Hay que entrar con una cuenta'; end if;
  if public.suspendido(yo) then raise exception 'Tu cuenta está suspendida'; end if;
  select * into a from public.articulos where id = comprar.articulo and tipo in ('mueble', 'prenda');
  if not found then raise exception 'Eso no se vende'; end if;
  if exists (select 1 from public.compras c where c.cuenta = yo and c.articulo = a.id) then raise exception 'Ya lo tenés'; end if;
  perform public.mover_clicks(yo, -a.precio, 'compra', a.nombre, 'compra:' || yo || ':' || a.id);
  insert into public.compras (cuenta, articulo) values (yo, a.id);
  select clicks into queda from public.saldos where cuenta = yo;
  return queda;
end $$;
revoke execute on function public.comprar(text) from public, anon;
grant execute on function public.comprar(text) to authenticated;

-- Abrir un lugar en la ciudadela cobra su precio (lugar:<tipo>). Soltarlo no devuelve los clicks.
create or replace function public.cobrar_lugar() returns trigger
language plpgsql security definer set search_path = public as $$
declare a record;
begin
  if auth.uid() is null then return new; end if;   -- desde el SQL Editor, gratis
  select * into a from public.articulos where id = 'lugar:' || new.tipo;
  if found then perform public.mover_clicks(new.duenio, -a.precio, 'compra', a.nombre || ' (' || new.nombre || ')', null); end if;
  return new;
end $$;
revoke execute on function public.cobrar_lugar() from public, anon, authenticated;
drop trigger if exists cobrar_lugar on public.lugares;
create trigger cobrar_lugar before insert on public.lugares for each row execute function public.cobrar_lugar();

-- ---------- Lo especial solo se usa si lo compraste ----------
-- Al guardar el loft o el avatar, la base revisa que lo especial que sea NUEVO (que no estaba antes) esté comprado.
-- Lo que ya tenías puesto cuando el artículo pasó a ser especial se queda. Desde el SQL Editor no se revisa.
create or replace function public.sin_comprar(nuevos text[], viejos text[]) returns text
language sql stable security definer set search_path = public as $$
  select a.nombre from public.articulos a
  where a.tipo in ('mueble', 'prenda') and a.id = any (nuevos) and not (a.id = any (coalesce(viejos, '{}')))
    and not exists (select 1 from public.compras c where c.cuenta = auth.uid() and c.articulo = a.id)
  limit 1
$$;
revoke execute on function public.sin_comprar(text[], text[]) from public, anon, authenticated;

create or replace function public.items_loft(datos jsonb) returns text[] language sql immutable as $$
  select coalesce(array_agg(distinct o ->> 'item'), '{}') from jsonb_array_elements(coalesce(datos -> 'objetos', '[]')) o
$$;
create or replace function public.prendas_avatar(av jsonb) returns text[] language sql immutable as $$
  select coalesce(array_agg(distinct v), '{}') from (
    select jsonb_array_elements_text(case when jsonb_typeof(x.value) = 'array' then x.value else jsonb_build_array(x.value) end) v
    from jsonb_each(coalesce(av -> 'prendas', '{}')) x where jsonb_typeof(x.value) in ('string', 'array')) t
$$;

create or replace function public.especiales_loft() returns trigger
language plpgsql security definer set search_path = public as $$
declare falta text;
begin
  if auth.uid() is null or tg_op = 'INSERT' then return new; end if;   -- el primer guardado del loft queda como estaba
  falta := public.sin_comprar(public.items_loft(new.datos), public.items_loft(old.datos));
  if falta is not null then raise exception using errcode = 'PT402', message = 'Para usar ' || falta || ' tenés que desbloquearlo'; end if;
  return new;
end $$;
drop trigger if exists especiales on public.lofts;
create trigger especiales before update of datos on public.lofts for each row execute function public.especiales_loft();

create or replace function public.especiales_avatar() returns trigger
language plpgsql security definer set search_path = public as $$
declare falta text;
begin
  if auth.uid() is null or tg_op = 'INSERT' then return new; end if;
  falta := public.sin_comprar(public.prendas_avatar(new.avatar), public.prendas_avatar(old.avatar));
  if falta is not null then raise exception using errcode = 'PT402', message = 'Para usar ' || falta || ' tenés que desbloquearlo'; end if;
  return new;
end $$;
drop trigger if exists especiales on public.perfiles;
create trigger especiales before update of avatar on public.perfiles for each row execute function public.especiales_avatar();
revoke execute on function public.especiales_loft(), public.especiales_avatar() from public, anon, authenticated;

-- ---------- Para el panel de admin ----------
create or replace function public.admin_clicks(usuario text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c uuid;
begin
  if not public.es_admin() then raise exception 'Solo admins'; end if;
  select id into c from public.perfiles p where p.usuario = lower(admin_clicks.usuario);
  if c is null then raise exception 'No existe @%', usuario; end if;
  return jsonb_build_object('saldo', coalesce((select clicks from public.saldos where cuenta = c), 0),
    'ultimos', coalesce((select jsonb_agg(x) from (select m.cantidad, m.motivo, m.detalle, m.creado from public.movimientos m
                         where m.cuenta = c order by m.creado desc, m.id desc limit 20) x), '[]'));
end $$;
-- Para corregir: suma (o resta, con negativo) clicks a una cuenta. Queda en el registro.
create or replace function public.admin_dar_clicks(usuario text, cantidad integer, motivo text) returns integer
language plpgsql security definer set search_path = public as $$
declare c uuid; queda integer;
begin
  if not public.es_admin() then raise exception 'Solo admins'; end if;
  if cantidad is null or cantidad = 0 or abs(cantidad) > 100000 then raise exception 'Cantidad inválida'; end if;
  select id into c from public.perfiles p where p.usuario = lower(admin_dar_clicks.usuario);
  if c is null then raise exception 'No existe @%', usuario; end if;
  perform public.mover_clicks(c, cantidad, 'admin', coalesce(nullif(trim(motivo), ''), 'Ajuste del equipo'), null);
  perform public.anotar(case when cantidad > 0 then 'dar clicks' else 'quitar clicks' end, '@' || lower(usuario), abs(cantidad) || coalesce(' · ' || nullif(trim(motivo), ''), ''));
  select clicks into queda from public.saldos where cuenta = c;
  return queda;
end $$;
revoke execute on function public.admin_clicks(text), public.admin_dar_clicks(text, integer, text) from public, anon;
grant execute on function public.admin_clicks(text), public.admin_dar_clicks(text, integer, text) to authenticated;

-- mis_datos (09_borrar_cuenta.sql), ahora también con tus clicks
create or replace function public.mis_datos() returns jsonb
language plpgsql security definer set search_path = public as $$
declare yo uuid := auth.uid();
begin
  if yo is null then raise exception 'Hay que entrar con una cuenta'; end if;
  perform public.contar('datos');
  return jsonb_build_object(
    'descargado', now(),
    'mail', (select email from auth.users where id = yo),
    'perfil', (select to_jsonb(p) - 'id' from public.perfiles p where p.id = yo),
    'loft', (select to_jsonb(l) - 'id' from public.lofts l where l.id = yo),
    'fotos', coalesce((select jsonb_agg(to_jsonb(po) - 'autor' order by po.creado) from public.posteos po where po.autor = yo), '[]'),
    'comentarios', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'foto', c.posteo, 'texto', c.texto, 'creado', c.creado) order by c.creado)
                             from public.comentarios c where c.autor = yo), '[]'),
    'me_gusta', coalesce((select jsonb_agg(m.posteo) from public.me_gusta m where m.usuario = yo), '[]'),
    'amigos', coalesce((select jsonb_agg(p.usuario) from public.amigos a join public.perfiles p on p.id = a.a where a.de = yo), '[]'),
    'bloqueos', coalesce((select jsonb_agg(p.usuario) from public.bloqueos b join public.perfiles p on p.id = b.a where b.de = yo), '[]'),
    'lugar', (select to_jsonb(l) - 'duenio' from public.lugares l where l.duenio = yo),
    'llaves', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'creado', k.creado)) from public.llaves k where k.usuario = yo), '[]'),
    'denuncias_que_hiciste', coalesce((select jsonb_agg(jsonb_build_object('tipo', d.tipo, 'objetivo', d.objetivo, 'motivo', d.motivo,
                             'detalle', d.detalle, 'estado', d.estado, 'creado', d.creado) order by d.creado) from public.denuncias d where d.autor = yo), '[]'),
    'suspension', (select jsonb_build_object('hasta', s.hasta, 'motivo', s.motivo) from public.suspensiones s where s.id = yo),
    'clicks', jsonb_build_object('saldo', (select clicks from public.saldos where cuenta = yo),
      'compras', coalesce((select jsonb_agg(articulo) from public.compras where cuenta = yo), '[]'),
      'movimientos', coalesce((select jsonb_agg(jsonb_build_object('cantidad', m.cantidad, 'motivo', m.motivo, 'detalle', m.detalle, 'creado', m.creado) order by m.creado)
                              from public.movimientos m where m.cuenta = yo), '[]'))
  );
end $$;
revoke execute on function public.mis_datos() from public, anon;
grant execute on function public.mis_datos() to authenticated;

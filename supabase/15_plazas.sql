-- ESPEJISMO · Plazas armadas con bloques
-- Pegalo en el SQL Editor de Supabase y tocá Run (después de 01 a 14). Se puede volver a correr sin romper nada.
--
-- Los espacios públicos se arman como el loft: un piso, una pared si querés, y bloques (bancos, mesas,
-- separadores, desniveles) de assets/plazas. El editor es plaza.html?id=<lote>; lo que se ve en vivo, espacio.html.
--   · tabla plazas: el armado de cada espacio público (lo mismo que guarda el editor). La ve todo el mundo;
--     la cambia solo quien abrió el espacio, y no si tiene la cuenta suspendida;
--   · si el espacio se suelta o lo cierra un admin, el armado se borra con él;
--   · tope de 150 bloques y límite de guardados (como el loft: 60 por minuto, 4000 por día).

create table if not exists public.plazas (
  lugar        text primary key references public.lugares (id) on delete cascade,
  datos        jsonb not null default '{}'::jsonb,
  actualizado  timestamptz not null default now()
);

create or replace function public.plazas_antes() returns trigger
language plpgsql security definer set search_path = public as $$
declare d uuid; t text;
begin
  if tg_op = 'UPDATE' and new.lugar is distinct from old.lugar then raise exception 'No se puede cambiar de lugar un armado'; end if;
  select l.duenio, l.tipo into d, t from public.lugares l where l.id = new.lugar;
  if d is null then raise exception 'Ese lugar no existe'; end if;
  if auth.uid() is not null and d <> auth.uid() then raise exception 'Solo quien abrió el espacio puede armarlo'; end if;
  if t <> 'publico' then raise exception 'Por ahora solo los espacios públicos se arman con bloques'; end if;
  if jsonb_typeof(new.datos) <> 'object' or jsonb_typeof(new.datos -> 'objetos') is distinct from 'array' then
    raise exception 'El armado de la plaza no tiene el formato correcto';
  end if;
  if jsonb_array_length(new.datos -> 'objetos') > 150 then
    raise exception using errcode = 'PT429', message = 'Ya no hay lugar: una plaza lleva hasta 150 bloques.';
  end if;
  if pg_column_size(new.datos) > 60000 then raise exception 'La plaza es demasiado grande'; end if;
  new.actualizado := now();
  return new;
end $$;
revoke execute on function public.plazas_antes() from public, anon, authenticated;
drop trigger if exists plazas_antes on public.plazas;
create trigger plazas_antes before insert or update on public.plazas for each row execute function public.plazas_antes();

-- límites de guardado (los cuenta public.contar, de 08_limites.sql)
insert into public.limites (accion, ventana, maximo, texto) values
  ('plaza', '1 minute',  60, 'la plaza se está guardando demasiado seguido: esperá un minuto.'),
  ('plaza', '1 day',   4000, 'llegaste al máximo de guardados de la plaza por hoy.')
on conflict do nothing;
drop trigger if exists limite on public.plazas;
create trigger limite before insert or update on public.plazas for each row execute function public.limite_tabla('plaza');

-- ---------- Reglas (RLS) ----------
alter table public.plazas enable row level security;
drop policy if exists "veo plazas" on public.plazas;
drop policy if exists "armo mi plaza" on public.plazas;
drop policy if exists "cambio mi plaza" on public.plazas;
drop policy if exists "borro mi plaza" on public.plazas;
create policy "veo plazas" on public.plazas for select to anon, authenticated using (true);
create policy "armo mi plaza" on public.plazas for insert to authenticated
  with check (not public.suspendido(auth.uid()) and exists (select 1 from public.lugares l where l.id = lugar and l.duenio = auth.uid()));
create policy "cambio mi plaza" on public.plazas for update to authenticated
  using (exists (select 1 from public.lugares l where l.id = lugar and l.duenio = auth.uid()))
  with check (not public.suspendido(auth.uid()) and exists (select 1 from public.lugares l where l.id = lugar and l.duenio = auth.uid()));
create policy "borro mi plaza" on public.plazas for delete to authenticated
  using (exists (select 1 from public.lugares l where l.id = lugar and l.duenio = auth.uid()));
grant select on public.plazas to anon, authenticated;
grant insert, update, delete on public.plazas to authenticated;

-- ---------- "Descargar mis datos" suma el armado de tu plaza ----------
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
    'plaza', (select pz.datos from public.plazas pz join public.lugares l on l.id = pz.lugar where l.duenio = yo),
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

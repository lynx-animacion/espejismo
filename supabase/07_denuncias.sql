-- ESPEJISMO · Etapa 7: denuncias.
-- Pegalo entero en Supabase > SQL Editor > New query y tocá Run (después de 01 a 06).
-- Igual que los anteriores: los "drop ... if exists" solo rehacen reglas y funciones; ninguna tabla se borra.
--
-- Qué crea:
--   · denuncias: lo que denuncia cada cuenta (una cuenta, una foto, un comentario, un lugar o a alguien en un espacio).
--     Se guarda una copia de lo denunciado (la foto y su texto, el comentario), así se puede revisar aunque lo borren.
--     En los espacios en vivo, los mensajes que se adjuntan los aporta quien denuncia: el panel los muestra como no verificados.
--   · denunciar(...): la única forma de crear una denuncia. No se puede denunciar a uno mismo, ni dos veces lo mismo
--     mientras siga abierta; hasta 20 por día por cuenta; una cuenta suspendida no puede denunciar.
--   · admin_denuncias y admin_resolver_denuncia: para el panel de admin (quedan en el registro).

create table if not exists public.denuncias (
  id          uuid primary key default gen_random_uuid(),
  autor       uuid not null references public.perfiles (id) on delete cascade default auth.uid(),
  tipo        text not null check (tipo in ('cuenta', 'posteo', 'comentario', 'lugar', 'espacio')),
  objetivo    text not null check (char_length(objetivo) <= 80),     -- el @, el id de la foto o comentario, o el lote
  denunciada  uuid references public.perfiles (id) on delete set null, -- la cuenta responsable (la resuelve denunciar())
  motivo      text not null check (motivo in ('menor', 'acoso', 'odio', 'sexual', 'suplantacion', 'spam', 'otro')),
  detalle     text check (char_length(detalle) <= 500),
  copia       jsonb not null default '{}'::jsonb,                     -- lo denunciado, como estaba al denunciarlo
  estado      text not null default 'abierta' check (estado in ('abierta', 'resuelta', 'descartada')),
  resuelta_por uuid references public.perfiles (id) on delete set null,
  nota        text check (char_length(nota) <= 280),
  creado      timestamptz not null default now(),
  resuelto    timestamptz
);
create index if not exists denuncias_abiertas on public.denuncias (estado, creado desc);
-- lo mismo, por la misma cuenta, no se puede denunciar dos veces mientras siga abierto
create unique index if not exists denuncias_una_abierta on public.denuncias (autor, tipo, objetivo) where estado = 'abierta';

alter table public.denuncias enable row level security;
drop policy if exists "veo mis denuncias" on public.denuncias;
create policy "veo mis denuncias" on public.denuncias for select to authenticated using (autor = auth.uid());
-- (sin regla de alta directa: solo con denunciar(), que arma la copia y comprueba todo)

create or replace function public.denunciar(tipo text, objetivo text, motivo text, detalle text default null, mensajes jsonb default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare quien uuid; copia jsonb := '{}'::jsonb; nueva uuid;
begin
  if auth.uid() is null then raise exception 'Hay que entrar con una cuenta'; end if;
  if public.suspendido(auth.uid()) then raise exception 'Tu cuenta está suspendida'; end if;
  if (select count(*) from public.denuncias d where d.autor = auth.uid() and d.creado > now() - interval '1 day') >= 20 then
    raise exception 'Llegaste al máximo de denuncias por hoy. Probá mañana.';
  end if;
  if tipo in ('cuenta', 'espacio') then
    select id into quien from public.perfiles p where p.usuario = lower(objetivo);
    copia := jsonb_build_object('usuario', lower(objetivo));
    if tipo = 'espacio' and mensajes is not null then
      copia := copia || jsonb_build_object('mensajes', (select jsonb_agg(m) from (select m from jsonb_array_elements(mensajes) m limit 10) x), 'verificado', false);
    end if;
  elsif tipo = 'posteo' then
    select po.autor, jsonb_build_object('foto_url', po.foto_url, 'texto', po.texto, 'visibilidad', po.visibilidad, 'creado', po.creado)
      into quien, copia from public.posteos po where po.id::text = objetivo;
  elsif tipo = 'comentario' then
    select c.autor, jsonb_build_object('texto', c.texto, 'posteo', c.posteo, 'creado', c.creado)
      into quien, copia from public.comentarios c where c.id::text = objetivo;
  elsif tipo = 'lugar' then
    select l.duenio, jsonb_build_object('nombre', l.nombre, 'tipo', l.tipo, 'texto', l.texto, 'musica', l.musica)
      into quien, copia from public.lugares l where l.id = objetivo;
  end if;
  if quien is null then raise exception 'Eso ya no existe'; end if;
  if quien = auth.uid() then raise exception 'No te podés denunciar a vos'; end if;
  insert into public.denuncias (autor, tipo, objetivo, denunciada, motivo, detalle, copia)
    values (auth.uid(), tipo, objetivo, quien, motivo, nullif(trim(detalle), ''), copia)
    returning id into nueva;
  return nueva;
exception when unique_violation then
  raise exception 'Ya denunciaste esto: está en revisión';
end $$;
grant execute on function public.denunciar(text, text, text, text, jsonb) to authenticated;
revoke execute on function public.denunciar(text, text, text, text, jsonb) from anon;

-- ---------- Para el panel de admin ----------
create or replace function public.admin_denuncias(estado text default 'abierta', limite integer default 100)
returns table (id uuid, tipo text, objetivo text, motivo text, detalle text, copia jsonb, estado_ text, nota text, creado timestamptz,
               resuelto timestamptz, denuncia text, denunciada text, resuelta_por text, previas bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo admins'; end if;
  return query
    select d.id, d.tipo, d.objetivo, d.motivo, d.detalle, d.copia, d.estado, d.nota, d.creado, d.resuelto,
           pa.usuario, pd.usuario, pr.usuario,
           (select count(*) from public.denuncias d2 where d2.denunciada = d.denunciada and d2.id <> d.id)   -- otras denuncias contra la misma cuenta
    from public.denuncias d
    left join public.perfiles pa on pa.id = d.autor
    left join public.perfiles pd on pd.id = d.denunciada
    left join public.perfiles pr on pr.id = d.resuelta_por
    where d.estado = admin_denuncias.estado
    order by case d.motivo when 'menor' then 0 when 'acoso' then 1 when 'odio' then 1 when 'sexual' then 1 else 2 end, d.creado desc
    limit least(limite, 300);
end $$;

create or replace function public.admin_resolver_denuncia(denuncia uuid, estado text, nota text default null) returns void
language plpgsql security definer set search_path = public as $$
declare u text; t text;
begin
  if not public.es_admin() then raise exception 'Solo admins'; end if;
  if estado not in ('resuelta', 'descartada', 'abierta') then raise exception 'Estado inválido'; end if;
  update public.denuncias d set estado = admin_resolver_denuncia.estado, nota = admin_resolver_denuncia.nota,
         resuelta_por = case when admin_resolver_denuncia.estado = 'abierta' then null else auth.uid() end,
         resuelto = case when admin_resolver_denuncia.estado = 'abierta' then null else now() end
    where d.id = denuncia
    returning (select p.usuario from public.perfiles p where p.id = d.denunciada), d.tipo into u, t;
  perform public.anotar(case estado when 'resuelta' then 'resolver denuncia' when 'descartada' then 'descartar denuncia' else 'reabrir denuncia' end,
                        '@' || coalesce(u, '?'), t || coalesce(' · ' || nota, ''));
end $$;

grant execute on function public.admin_denuncias(text, integer), public.admin_resolver_denuncia(uuid, text, text) to authenticated;
revoke execute on function public.admin_denuncias(text, integer), public.admin_resolver_denuncia(uuid, text, text) from anon;

-- ESPEJISMO · Etapa 3: muro (fotos, me gusta, comentarios) y amigos.
-- Pegalo entero en Supabase > SQL Editor > New query y tocá Run (después de 01 y 02).
-- Igual que los anteriores: los "drop ... if exists" solo rehacen reglas y vistas; ninguna tabla se borra.
--
-- Cómo funcionan los amigos: agregar a alguien no necesita que acepte (como hasta ahora en el sitio).
-- Las fotos "Solo amigos" las ven las personas que EL AUTOR agregó como amigos: cada uno decide quién las ve.
--
-- Qué crea:
--   · amigos: a quién agregó cada cuenta.
--   · posteos: las fotos del modo foto, con su texto, visibilidad y lugar.
--   · me_gusta y comentarios (con respuestas de un nivel, como en el muro).
--   · autores: datos públicos de cada cuenta para mostrar junto a sus fotos y comentarios.
--   · muro_posteos y muro_comentarios: lo que el muro lee, ya filtrado por las reglas de cada tabla.
--   · el depósito "fotos".

-- ---------- Amigos ----------
create table if not exists public.amigos (
  de      uuid not null references public.perfiles (id) on delete cascade default auth.uid(),
  a       uuid not null references public.perfiles (id) on delete cascade,
  creado  timestamptz not null default now(),
  primary key (de, a),
  check (de <> a)
);
alter table public.amigos enable row level security;
drop policy if exists "veo mis amigos" on public.amigos;
drop policy if exists "agrego amigos" on public.amigos;
drop policy if exists "saco amigos" on public.amigos;
create policy "veo mis amigos" on public.amigos for select to authenticated using (de = auth.uid() or a = auth.uid());
create policy "agrego amigos"  on public.amigos for insert to authenticated with check (de = auth.uid());
create policy "saco amigos"    on public.amigos for delete to authenticated using (de = auth.uid());

-- ---------- Autores (lo público de cada cuenta, con su id para unir con fotos y comentarios) ----------
drop view if exists public.autores cascade;
create view public.autores as
  select p.id, p.usuario, p.nombre, p.retrato_url, p.crew,
         l.datos -> 'habitacion' ->> 'colorFondo' as color
  from public.perfiles p left join public.lofts l on l.id = p.id
  where p.usuario is not null;
grant select on public.autores to anon, authenticated;

-- ---------- Posteos ----------
create table if not exists public.posteos (
  id           uuid primary key default gen_random_uuid(),
  autor        uuid not null references public.perfiles (id) on delete cascade default auth.uid(),
  foto_url     text not null,
  texto        text check (char_length(texto) <= 200),
  visibilidad  text not null default 'publico' check (visibilidad in ('publico', 'amigos')),
  lugar        text check (char_length(lugar) <= 60),
  creado       timestamptz not null default now()
);
create index if not exists posteos_creado on public.posteos (creado desc);
create index if not exists posteos_autor on public.posteos (autor);
alter table public.posteos enable row level security;
drop policy if exists "veo posteos" on public.posteos;
drop policy if exists "publico posteos" on public.posteos;
drop policy if exists "borro mis posteos" on public.posteos;
-- públicos: todos (también sin cuenta) · solo amigos: el autor y quienes el autor agregó
create policy "veo posteos" on public.posteos for select to anon, authenticated using (
  visibilidad = 'publico' or autor = auth.uid()
  or exists (select 1 from public.amigos am where am.de = posteos.autor and am.a = auth.uid()));
create policy "publico posteos"   on public.posteos for insert to authenticated with check (autor = auth.uid());
create policy "borro mis posteos" on public.posteos for delete to authenticated using (autor = auth.uid());

-- ---------- Me gusta ----------
create table if not exists public.me_gusta (
  posteo   uuid not null references public.posteos (id) on delete cascade,
  usuario  uuid not null references public.perfiles (id) on delete cascade default auth.uid(),
  creado   timestamptz not null default now(),
  primary key (posteo, usuario)
);
alter table public.me_gusta enable row level security;
drop policy if exists "veo me gusta" on public.me_gusta;
drop policy if exists "doy me gusta" on public.me_gusta;
drop policy if exists "saco me gusta" on public.me_gusta;
-- se ven (y se dan) solo en fotos que podés ver: la consulta a posteos ya aplica sus reglas
create policy "veo me gusta"  on public.me_gusta for select to anon, authenticated using (exists (select 1 from public.posteos p where p.id = posteo));
create policy "doy me gusta"  on public.me_gusta for insert to authenticated with check (usuario = auth.uid() and exists (select 1 from public.posteos p where p.id = posteo));
create policy "saco me gusta" on public.me_gusta for delete to authenticated using (usuario = auth.uid());

-- ---------- Comentarios ----------
create table if not exists public.comentarios (
  id      uuid primary key default gen_random_uuid(),
  posteo  uuid not null references public.posteos (id) on delete cascade,
  autor   uuid not null references public.perfiles (id) on delete cascade default auth.uid(),
  resp    uuid,   -- el comentario que abrió el hilo; sin clave foránea: si se borra, el hilo queda con "Comentario borrado"
  texto   text not null check (char_length(texto) between 1 and 280),
  creado  timestamptz not null default now()
);
create index if not exists comentarios_posteo on public.comentarios (posteo, creado);
alter table public.comentarios enable row level security;
drop policy if exists "veo comentarios" on public.comentarios;
drop policy if exists "comento" on public.comentarios;
drop policy if exists "borro comentarios" on public.comentarios;
create policy "veo comentarios" on public.comentarios for select to anon, authenticated using (exists (select 1 from public.posteos p where p.id = posteo));
create policy "comento" on public.comentarios for insert to authenticated with check (autor = auth.uid() and exists (select 1 from public.posteos p where p.id = posteo));
-- se borran los tuyos, y el dueño de la foto puede borrar cualquiera de su foto
create policy "borro comentarios" on public.comentarios for delete to authenticated using (
  autor = auth.uid() or exists (select 1 from public.posteos p where p.id = posteo and p.autor = auth.uid()));

-- ---------- Lo que lee el muro ----------
-- security_invoker: estas vistas respetan las reglas de cada tabla para quien consulta
-- (no muestran fotos "Solo amigos" a quien no corresponde).
drop view if exists public.muro_posteos;
create view public.muro_posteos with (security_invoker = true) as
  select po.id, po.foto_url, po.texto, po.visibilidad, po.lugar, po.creado,
         (po.autor = auth.uid()) as propio,
         au.usuario, au.nombre, au.retrato_url, au.crew, au.color,
         (select count(*) from public.me_gusta m where m.posteo = po.id)::int as me_gusta,
         exists (select 1 from public.me_gusta m where m.posteo = po.id and m.usuario = auth.uid()) as me_gusta_mio,
         exists (select 1 from public.amigos am where am.de = auth.uid() and am.a = po.autor) as de_amigo
  from public.posteos po join public.autores au on au.id = po.autor;
grant select on public.muro_posteos to anon, authenticated;

drop view if exists public.muro_comentarios;
create view public.muro_comentarios with (security_invoker = true) as
  select c.id, c.posteo, c.resp, c.texto, c.creado, (c.autor = auth.uid()) as propio, au.usuario
  from public.comentarios c join public.autores au on au.id = c.autor;
grant select on public.muro_comentarios to anon, authenticated;

-- Tus amigos con su @ (para el navegador)
drop view if exists public.mis_amigos;
create view public.mis_amigos with (security_invoker = true) as
  select au.usuario from public.amigos am join public.autores au on au.id = am.a where am.de = auth.uid();
grant select on public.mis_amigos to authenticated;

-- Agregar o sacar un amigo por su @
create or replace function public.amigo(usuario text, si boolean) returns void
language plpgsql security invoker set search_path = public as $$
declare otro uuid;
begin
  select id into otro from public.autores where autores.usuario = lower(amigo.usuario);
  if otro is null then raise exception 'No existe @%', usuario; end if;
  if si then insert into public.amigos (de, a) values (auth.uid(), otro) on conflict do nothing;
  else delete from public.amigos where de = auth.uid() and a = otro; end if;
end $$;
grant execute on function public.amigo(text, boolean) to authenticated;

-- ---------- Fotos ----------
-- Depósito público: la dirección de cada foto es larga y al azar, pero quien la tenga puede abrirla
-- (también las "Solo amigos"). Lo que decide quién la ve en el sitio son las reglas de posteos.
insert into storage.buckets (id, name, public) values ('fotos', 'fotos', true)
  on conflict (id) do update set public = true;
drop policy if exists "veo mis fotos" on storage.objects;
drop policy if exists "subo mis fotos" on storage.objects;
drop policy if exists "borro mis fotos" on storage.objects;
create policy "veo mis fotos"   on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "subo mis fotos"  on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "borro mis fotos" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);

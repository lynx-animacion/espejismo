-- ESPEJISMO · Etapa 4: la ciudadela en vivo.
-- Pegalo entero en Supabase > SQL Editor > New query y tocá Run (después de 01, 02 y 03).
-- Igual que los anteriores: los "drop ... if exists" solo rehacen reglas y vistas; ninguna tabla se borra.
--
-- Qué crea:
--   · lugares: los bares, discotecas y espacios públicos que abre cada cuenta en los lotes libres del mapa.
--     Por ahora abrir es gratis (los clicks quedan para otra etapa), así que cada cuenta puede tener UN lugar.
--   · lugares_publicos: lo que ve el mapa, con el @ del dueño.
--
-- Lo "en vivo" (quién está adentro, por dónde camina, los globitos de chat y los gestos) no se guarda en la base:
-- viaja por Supabase Realtime (canales "ciudadela" y "espacio:<lugar>"), que viene activado en todo proyecto.

create table if not exists public.lugares (
  id      text primary key check (id in ('m2-7', 'm7-8', 'm11-4', 'm12-2', 'm5-1', 'm11-7', 'm0-8', 'm12-8')),  -- los lotes libres del mapa
  duenio  uuid not null unique references public.perfiles (id) on delete cascade default auth.uid(),          -- unique: un lugar por cuenta
  tipo    text not null check (tipo in ('bar', 'disco', 'publico')),
  nombre  text not null check (char_length(nombre) between 1 and 28),
  stencil text check (stencil in ('rayo', 'estrella', 'ojo', 'corona')),
  texto   text check (char_length(texto) <= 140),
  musica  text check (char_length(musica) <= 300 and musica ~ '^https://(on\.)?soundcloud\.com/'),
  creado  timestamptz not null default now()
);

alter table public.lugares enable row level security;
drop policy if exists "veo lugares" on public.lugares;
drop policy if exists "abro mi lugar" on public.lugares;
drop policy if exists "cambio mi lugar" on public.lugares;
drop policy if exists "suelto mi lugar" on public.lugares;
create policy "veo lugares"     on public.lugares for select to anon, authenticated using (true);
create policy "abro mi lugar"   on public.lugares for insert to authenticated with check (duenio = auth.uid());
create policy "cambio mi lugar" on public.lugares for update to authenticated using (duenio = auth.uid()) with check (duenio = auth.uid());
create policy "suelto mi lugar" on public.lugares for delete to authenticated using (duenio = auth.uid());

drop view if exists public.lugares_publicos;
create view public.lugares_publicos with (security_invoker = true) as
  select l.id, l.tipo, l.nombre, l.stencil, l.texto, l.musica, l.creado,
         (l.duenio = auth.uid()) as propio, au.usuario as duenio, au.crew
  from public.lugares l join public.autores au on au.id = l.duenio;
grant select on public.lugares_publicos to anon, authenticated;

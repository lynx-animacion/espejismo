-- ESPEJISMO · Etapa 1: cuentas y perfil.
-- Pegalo entero en Supabase > SQL Editor > New query y tocá Run. Se puede correr más de una vez sin romper nada.
--
-- Qué crea:
--   · perfiles: la credencial y el avatar de cada cuenta. Cada persona lee y edita solo la suya.
--   · perfiles_publicos: lo que ven los demás. No muestra la fecha de nacimiento, solo la edad (y solo si la persona quiere).
--   · el depósito "retratos": la foto de la credencial de cada cuenta, en una carpeta con su id.

-- ---------- Tabla ----------
create table if not exists public.perfiles (
  id            uuid primary key references auth.users on delete cascade,
  usuario       text unique check (usuario ~ '^[a-z0-9._]{3,20}$'),   -- el @ de la dirección: perfil.html?u=usuario
  nombre        text check (char_length(nombre) <= 40),
  nacimiento    date,
  mostrar_edad  boolean not null default true,
  pronombres    text check (char_length(pronombres) <= 20),
  crew          text check (char_length(crew) <= 30),
  barrio        text check (char_length(barrio) <= 40),
  frase         text check (char_length(frase) <= 140),
  numero        text check (char_length(numero) <= 8),
  pose          text check (char_length(pose) <= 60),
  avatar        jsonb not null default '{}'::jsonb,                    -- cuerpo, prendas, colores y cara (como en el navegador)
  retrato_url   text,
  creado        timestamptz not null default now(),
  actualizado   timestamptz not null default now()
);

-- el usuario se guarda siempre en minúsculas (evita "Mora.K" y "mora.k" como dos personas)
create or replace function public.perfiles_antes() returns trigger language plpgsql as $$
begin
  new.usuario := lower(new.usuario);
  new.actualizado := now();
  return new;
end $$;
drop trigger if exists perfiles_antes on public.perfiles;
create trigger perfiles_antes before insert or update on public.perfiles
  for each row execute function public.perfiles_antes();

-- ---------- Reglas (RLS): cada uno con lo suyo ----------
alter table public.perfiles enable row level security;
drop policy if exists "leo mi perfil" on public.perfiles;
drop policy if exists "creo mi perfil" on public.perfiles;
drop policy if exists "edito mi perfil" on public.perfiles;
create policy "leo mi perfil"   on public.perfiles for select to authenticated using (auth.uid() = id);
create policy "creo mi perfil"  on public.perfiles for insert to authenticated with check (auth.uid() = id);
create policy "edito mi perfil" on public.perfiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- ---------- Lo que ven los demás ----------
-- La vista lee la tabla con permisos de su dueño (por eso puede mostrar perfiles ajenos),
-- pero solo con estas columnas: nunca la fecha de nacimiento ni el id de la cuenta.
-- (El panel de Supabase puede marcarla como "security definer view": es a propósito.)
drop view if exists public.perfiles_publicos;
create view public.perfiles_publicos as
  select usuario, nombre,
         case when mostrar_edad and nacimiento is not null then extract(year from age(nacimiento))::int end as edad,
         pronombres, crew, barrio, frase, numero, pose, avatar, retrato_url, creado
  from public.perfiles
  where usuario is not null;
grant select on public.perfiles_publicos to anon, authenticated;

-- ¿Está libre este usuario? (sin poder leer los perfiles de nadie)
create or replace function public.usuario_libre(nombre text) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.perfiles where usuario = lower(nombre));
$$;
grant execute on function public.usuario_libre(text) to anon, authenticated;

-- ---------- Retratos ----------
insert into storage.buckets (id, name, public) values ('retratos', 'retratos', true)
  on conflict (id) do update set public = true;
drop policy if exists "veo mis retratos" on storage.objects;
drop policy if exists "subo mi retrato" on storage.objects;
drop policy if exists "cambio mi retrato" on storage.objects;
drop policy if exists "borro mi retrato" on storage.objects;
create policy "veo mis retratos"  on storage.objects for select to authenticated
  using (bucket_id = 'retratos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "subo mi retrato"   on storage.objects for insert to authenticated
  with check (bucket_id = 'retratos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "cambio mi retrato" on storage.objects for update to authenticated
  using (bucket_id = 'retratos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "borro mi retrato"  on storage.objects for delete to authenticated
  using (bucket_id = 'retratos' and (storage.foldername(name))[1] = auth.uid()::text);

-- ESPEJISMO · Etapa 2: lofts en la cuenta y visitas.
-- Pegalo entero en Supabase > SQL Editor > New query y tocá Run (después de 01_cuentas.sql).
-- Igual que el anterior: los "drop ... if exists" solo rehacen reglas y vistas; ninguna tabla se borra.
--
-- Qué crea:
--   · lofts: el loft de cada cuenta (muebles, paredes, colores, música), su portada y cuántas visitas tuvo.
--     Cada persona edita solo el suyo.
--   · lofts_publicos: para visitar el loft de alguien por su @ (index.html?visita=usuario).
--   · sumar_visita(usuario): suma una visita al loft de otra persona (nunca al tuyo).
--   · el depósito "portadas": la foto del loft entero que se ve en el perfil.

-- ---------- Tabla ----------
create table if not exists public.lofts (
  id           uuid primary key references public.perfiles (id) on delete cascade,
  datos        jsonb not null default '{}'::jsonb,       -- lo mismo que guarda js/loft.js en el navegador
  portada_url  text,
  visitas      integer not null default 0,
  actualizado  timestamptz not null default now()
);

create or replace function public.lofts_antes() returns trigger language plpgsql as $$
begin
  new.actualizado := now();
  -- el contador de visitas solo lo cambia sumar_visita: al guardar tu loft queda el que estaba
  if tg_op = 'UPDATE' and current_setting('espejismo.sumando', true) is distinct from 'si' then
    new.visitas := old.visitas;
  end if;
  if tg_op = 'INSERT' then new.visitas := 0; end if;
  -- tope de tamaño: un loft normal pesa unos pocos KB
  if pg_column_size(new.datos) > 200000 then raise exception 'El loft es demasiado grande'; end if;
  return new;
end $$;
drop trigger if exists lofts_antes on public.lofts;
create trigger lofts_antes before insert or update on public.lofts
  for each row execute function public.lofts_antes();

-- ---------- Reglas (RLS) ----------
alter table public.lofts enable row level security;
drop policy if exists "leo mi loft" on public.lofts;
drop policy if exists "creo mi loft" on public.lofts;
drop policy if exists "edito mi loft" on public.lofts;
create policy "leo mi loft"   on public.lofts for select to authenticated using (auth.uid() = id);
create policy "creo mi loft"  on public.lofts for insert to authenticated with check (auth.uid() = id);
create policy "edito mi loft" on public.lofts for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- ---------- Lo que ven los demás ----------
-- Como perfiles_publicos: la vista muestra el loft por el @ de su dueño, sin el id de la cuenta.
drop view if exists public.lofts_publicos;
create view public.lofts_publicos as
  select p.usuario, l.datos, l.portada_url, l.visitas, l.actualizado
  from public.lofts l join public.perfiles p on p.id = l.id
  where p.usuario is not null;
grant select on public.lofts_publicos to anon, authenticated;

-- Una visita más (desde el navegador se pide una vez por visita; tu propio loft no suma)
create or replace function public.sumar_visita(usuario text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('espejismo.sumando', 'si', true);
  update public.lofts l set visitas = visitas + 1
  from public.perfiles p
  where p.id = l.id and p.usuario = lower(sumar_visita.usuario)
    and l.id is distinct from auth.uid();
end $$;
grant execute on function public.sumar_visita(text) to anon, authenticated;

-- ---------- Portadas ----------
insert into storage.buckets (id, name, public) values ('portadas', 'portadas', true)
  on conflict (id) do update set public = true;
drop policy if exists "veo mis portadas" on storage.objects;
drop policy if exists "subo mi portada" on storage.objects;
drop policy if exists "cambio mi portada" on storage.objects;
drop policy if exists "borro mi portada" on storage.objects;
create policy "veo mis portadas"  on storage.objects for select to authenticated
  using (bucket_id = 'portadas' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "subo mi portada"   on storage.objects for insert to authenticated
  with check (bucket_id = 'portadas' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "cambio mi portada" on storage.objects for update to authenticated
  using (bucket_id = 'portadas' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "borro mi portada"  on storage.objects for delete to authenticated
  using (bucket_id = 'portadas' and (storage.foldername(name))[1] = auth.uid()::text);

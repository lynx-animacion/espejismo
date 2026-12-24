-- ESPEJISMO · Tu propio tag (stencil) para los espacios públicos
-- Pegalo en el SQL Editor de Supabase y tocá Run (después de 01 a 12). Se puede volver a correr sin romper nada.
--
-- Al abrir un espacio público se puede subir un diseño propio en vez de elegir uno de los cuatro stencils.
-- El sitio lo pasa a una silueta de un solo color (como un stencil de aerosol), de 128x128, y lo sube a
-- stencils/<tu cuenta>/stencil.png. El mapa lo muestra en el pin y en el panel del lugar.
--   · lugares.stencil_url: la dirección de ese archivo (tiene que ser de tu depósito, como las fotos y los retratos);
--   · depósito stencils: público, solo png, hasta 256 KB, un archivo por cuenta;
--   · borrar la cuenta también borra el stencil.

alter table public.lugares add column if not exists stencil_url text;

create or replace function public.stencil_mio() returns trigger language plpgsql as $$
begin
  if not public.imagen_mia(new.stencil_url, 'stencils', new.duenio, 'stencil.png') then
    raise exception 'El stencil tiene que estar en el depósito stencils de tu cuenta';
  end if;
  if new.stencil_url is not null and new.tipo <> 'publico' then new.stencil_url := null; end if;   -- solo los espacios públicos llevan tag
  return new;
end $$;
drop trigger if exists stencil_mio on public.lugares;
create trigger stencil_mio before insert or update of stencil_url, tipo on public.lugares for each row execute function public.stencil_mio();

-- lo que ve el mapa, ahora con el stencil propio (al final, para no cambiar el orden de lo que ya estaba)
create or replace view public.lugares_publicos with (security_invoker = true) as
  select l.id, l.tipo, l.nombre, l.stencil, l.texto, l.musica, l.creado,
         (l.duenio = auth.uid()) as propio, au.usuario as duenio, au.crew, l.stencil_url
  from public.lugares l join public.autores au on au.id = l.duenio;
grant select on public.lugares_publicos to anon, authenticated;

-- ---------- Depósito ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('stencils', 'stencils', true, 262144, array['image/png'])
  on conflict (id) do update set public = true, file_size_limit = 262144, allowed_mime_types = array['image/png'];
drop policy if exists "veo mi stencil" on storage.objects;
drop policy if exists "subo mi stencil" on storage.objects;
drop policy if exists "cambio mi stencil" on storage.objects;
drop policy if exists "borro mi stencil" on storage.objects;
drop policy if exists "admin borra stencils" on storage.objects;
create policy "veo mi stencil" on storage.objects for select to authenticated
  using (bucket_id = 'stencils' and name = auth.uid()::text || '/stencil.png');
create policy "subo mi stencil" on storage.objects for insert to authenticated
  with check (bucket_id = 'stencils' and name = auth.uid()::text || '/stencil.png' and not public.suspendido(auth.uid()));
create policy "cambio mi stencil" on storage.objects for update to authenticated
  using (bucket_id = 'stencils' and name = auth.uid()::text || '/stencil.png')
  with check (bucket_id = 'stencils' and name = auth.uid()::text || '/stencil.png' and not public.suspendido(auth.uid()));
create policy "borro mi stencil" on storage.objects for delete to authenticated
  using (bucket_id = 'stencils' and name = auth.uid()::text || '/stencil.png');
create policy "admin borra stencils" on storage.objects for delete to authenticated
  using (bucket_id = 'stencils' and public.es_admin());

-- ---------- Borrar la cuenta: también el stencil ----------
-- (igual que en 09_borrar_cuenta.sql, contando también el depósito stencils)
create or replace function public.borrar_mi_cuenta(confirmo text) returns void
language plpgsql security definer set search_path = public, storage as $$
declare yo uuid := auth.uid(); mi_usuario text; quedan integer;
begin
  if yo is null then raise exception 'Hay que entrar con una cuenta'; end if;
  select usuario into mi_usuario from public.perfiles where id = yo;
  if lower(trim(coalesce(confirmo, ''))) is distinct from coalesce(mi_usuario, 'borrar') then
    raise exception 'Para confirmar, escribí tu @ tal cual';
  end if;
  select count(*) into quedan from storage.objects o
    where o.bucket_id in ('retratos', 'portadas', 'fotos', 'stencils') and (storage.foldername(o.name))[1] = yo::text;
  if quedan > 0 then raise exception 'Todavía quedan % imágenes tuyas en el depósito: volvé a intentar', quedan; end if;
  update public.denuncias set copia = coalesce(copia, '{}'::jsonb) || jsonb_build_object('cuenta_borrada', mi_usuario)
    where denunciada = yo;
  delete from auth.users where id = yo;
end $$;
revoke execute on function public.borrar_mi_cuenta(text) from public, anon;
grant execute on function public.borrar_mi_cuenta(text) to authenticated;

-- La copia que se guarda al denunciar un lugar, ahora con su stencil (por si después lo cambian)
create or replace function public.copia_stencil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.tipo = 'lugar' then
    new.copia := coalesce(new.copia, '{}'::jsonb) || jsonb_build_object('stencil_url', (select stencil_url from public.lugares where id = new.objetivo));
  end if;
  return new;
end $$;
drop trigger if exists copia_stencil on public.denuncias;
create trigger copia_stencil before insert on public.denuncias for each row execute function public.copia_stencil();

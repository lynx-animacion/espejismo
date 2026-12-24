-- ESPEJISMO · Términos, privacidad y edad mínima (16 años)
-- Pegalo en el SQL Editor de Supabase y tocá Run (después de 01 a 10). Se puede volver a correr sin romper nada.
--
--   · perfiles.version_terminos: qué versión de terminos.html y privacidad.html aceptó la cuenta (la pone el sitio,
--     ver VERSION_TERMINOS en js/nube.js); perfiles.acepto_terminos: cuándo (la pone la base, no el sitio);
--   · para elegir el @ hay que haber aceptado (las cuentas que ya tenían @ las ve el sitio al entrar y les pide aceptar);
--   · la fecha de nacimiento no puede dar menos de 16 años (Espejismo es para mayores de 16).

alter table public.perfiles add column if not exists version_terminos text check (char_length(version_terminos) <= 20);
alter table public.perfiles add column if not exists acepto_terminos timestamptz;

create or replace function public.terminos_antes() returns trigger language plpgsql as $$
begin
  -- la fecha de aceptación la pone la base, cada vez que cambia la versión aceptada
  if tg_op = 'INSERT' then
    new.acepto_terminos := case when new.version_terminos is null then null else now() end;
  elsif new.version_terminos is distinct from old.version_terminos then
    new.acepto_terminos := case when new.version_terminos is null then null else now() end;
  else
    new.acepto_terminos := old.acepto_terminos;
  end if;
  -- elegir el @ (la primera vez) desde el sitio pide haber aceptado los términos (desde el SQL Editor no se pide)
  if auth.uid() is not null and new.usuario is not null and (tg_op = 'INSERT' or old.usuario is null) and new.version_terminos is null then
    raise exception 'Para elegir tu @ tenés que aceptar los términos y la política de privacidad';
  end if;
  -- edad mínima: solo se revisa cuando la fecha cambia
  if new.nacimiento is not null and (tg_op = 'INSERT' or new.nacimiento is distinct from old.nacimiento)
     and new.nacimiento > (current_date - interval '16 years')::date then
    raise exception 'Espejismo es para mayores de 16 años';
  end if;
  return new;
end $$;
drop trigger if exists terminos on public.perfiles;
create trigger terminos before insert or update on public.perfiles for each row execute function public.terminos_antes();

-- mis_datos() ya trae el perfil entero, con estas dos columnas.
-- La vista perfiles_publicos no las muestra (no cambió).

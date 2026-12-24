-- ESPEJISMO · Por ahora, la ciudadela solo tiene plazas
-- Pegalo en el SQL Editor de Supabase y tocá Run (después de 01 a 15). Se puede volver a correr sin romper nada.
--
-- Bares y discotecas quedan en pausa hasta que estén sus modelos (barra, rocola, mobiliario, parlantes…):
--   · los bares y discotecas que ya abrió alguien pasan a ser espacios públicos (mismo lote, mismo nombre);
--     los clicks que costaron no se devuelven (un bar costaba 500 y una discoteca 800; una plaza, 200);
--   · no se pueden abrir lugares nuevos que no sean espacios públicos.
-- Para volver a abrirlos: drop trigger solo_plazas on public.lugares; (y sacar TIPOS_ABIERTOS en js/ciudadela.js).

update public.lugares set tipo = 'publico', stencil = coalesce(stencil, 'rayo') where tipo in ('bar', 'disco');

create or replace function public.solo_plazas() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.tipo <> 'publico' then
    raise exception 'Por ahora solo se pueden abrir plazas (espacios públicos)';
  end if;
  return new;
end $$;
revoke execute on function public.solo_plazas() from public, anon, authenticated;
drop trigger if exists solo_plazas on public.lugares;
create trigger solo_plazas before insert or update of tipo on public.lugares for each row execute function public.solo_plazas();

-- ESPEJISMO · Muro en vivo
-- Pegalo en el SQL Editor de Supabase y tocá Run (después de 01 a 16). Se puede volver a correr sin romper nada.
--
-- El muro escucha por Supabase Realtime cuando hay fotos nuevas, comentarios (nuevos o borrados) y me gusta, y se
-- actualiza solo, sin recargar la página. Lo que llega por Realtime es solo una señal: el muro vuelve a leer las fotos
-- por las vistas de siempre (muro_posteos, muro_comentarios), así que las reglas de visibilidad y bloqueos se respetan.
-- Realtime aplica las reglas RLS de cada tabla antes de avisar de una fila nueva; de un borrado solo manda el id.
-- (Los me gusta que se sacan no se escuchan, porque el aviso de un borrado llegaría sin filtrar: el muro los
-- actualiza al revisar cada minuto o al volver a la pestaña.)

do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then return; end if;
  foreach t in array array['posteos', 'comentarios', 'me_gusta'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

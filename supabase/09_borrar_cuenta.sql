-- ESPEJISMO · Etapa de seguridad: descargar tus datos y borrar tu cuenta
-- Pegalo en el SQL Editor de Supabase y tocá Run (después de 01 a 08). Se puede volver a correr sin romper nada.
--
--   · mis_datos(): todo lo que la base guarda de tu cuenta, en un solo JSON (el sitio lo baja como archivo);
--   · borrar_mi_cuenta(confirmo): borra la cuenta y, por las relaciones "on delete cascade", todo lo suyo:
--     perfil, loft, fotos, comentarios, me gusta, amigos, bloqueos, lugar, llaves y el registro de límites.
--     Las imágenes del depósito las borra el sitio antes (Supabase no deja borrarlas desde SQL); si queda alguna,
--     la función no sigue, así no queda nada suelto;
--   · las denuncias que hizo esa persona no se borran: quedan sin autor (una denuncia grave no tiene que desaparecer
--     porque quien la hizo se fue). Las denuncias contra la cuenta quedan con la copia y el @ que tenía.

-- ---------- Denuncias: el autor puede irse ----------
alter table public.denuncias alter column autor drop not null;
do $$
declare c text;
begin
  select conname into c from pg_constraint
    where conrelid = 'public.denuncias'::regclass and contype = 'f'
      and conkey = array[(select attnum from pg_attribute where attrelid = 'public.denuncias'::regclass and attname = 'autor')];
  if c is not null then execute format('alter table public.denuncias drop constraint %I', c); end if;
  alter table public.denuncias add constraint denuncias_autor_fkey foreign key (autor) references public.perfiles (id) on delete set null;
end $$;

-- ---------- Tus datos ----------
insert into public.limites (accion, ventana, maximo, texto) values
  ('datos', '1 day', 10, 'ya bajaste tus datos muchas veces hoy. Probá mañana.')
on conflict do nothing;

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
    'llaves', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'creado', k.creado)) from public.llaves k where k.usuario = yo), '[]'),
    'denuncias_que_hiciste', coalesce((select jsonb_agg(jsonb_build_object('tipo', d.tipo, 'objetivo', d.objetivo, 'motivo', d.motivo,
                             'detalle', d.detalle, 'estado', d.estado, 'creado', d.creado) order by d.creado) from public.denuncias d where d.autor = yo), '[]'),
    'suspension', (select jsonb_build_object('hasta', s.hasta, 'motivo', s.motivo) from public.suspensiones s where s.id = yo)
  );
end $$;
revoke execute on function public.mis_datos() from public, anon;
grant execute on function public.mis_datos() to authenticated;

-- ---------- Borrar la cuenta ----------
-- confirmo: tu @ (o la palabra BORRAR si todavía no elegiste uno). Es una traba para que no se borre por un toque.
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
    where o.bucket_id in ('retratos', 'portadas', 'fotos') and (storage.foldername(o.name))[1] = yo::text;
  if quedan > 0 then raise exception 'Todavía quedan % imágenes tuyas en el depósito: volvé a intentar', quedan; end if;
  -- las denuncias contra esta cuenta guardan el @ que tenía (denunciada queda vacía al borrarse)
  update public.denuncias set copia = coalesce(copia, '{}'::jsonb) || jsonb_build_object('cuenta_borrada', mi_usuario)
    where denunciada = yo;
  delete from auth.users where id = yo;   -- de acá en cascada: perfil, loft, fotos, comentarios, amigos, lugar, llaves…
end $$;
revoke execute on function public.borrar_mi_cuenta(text) from public, anon;
grant execute on function public.borrar_mi_cuenta(text) to authenticated;

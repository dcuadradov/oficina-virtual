-- Si ya pegaste el SQL de listas, pega solo este archivo.
-- Caducar cierra la lista en curso aunque falten leads. Volver a llamar arranca de cero.

begin;

create or replace function public.fn_llamadas_lista_caducar(p_lista_id bigint)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := auth.email();
  v_lista public.llamadas_lista%rowtype;
  v_puede_todos boolean := false;
  v_pasada_id bigint;
begin
  if v_email is null then
    raise exception 'No autorizado';
  end if;

  if not public.fn_llamadas_lista_puede_ver(p_lista_id) then
    raise exception 'No autorizado';
  end if;

  select * into v_lista from public.llamadas_lista where id = p_lista_id;
  if not found then
    raise exception 'Lista no encontrada';
  end if;

  select coalesce(u.puede_ver_todos, false)
    into v_puede_todos
  from public.usuarios u
  where u.email = v_email;

  if v_lista.creado_por <> v_email and not v_puede_todos then
    raise exception 'No autorizado';
  end if;

  if v_lista.estado <> 'activa' then
    return v_lista.id;
  end if;

  select p.id
    into v_pasada_id
  from public.llamadas_lista_pasada p
  where p.lista_id = p_lista_id
    and p.numero = v_lista.pasada_actual;

  if v_pasada_id is not null then
    update public.llamadas_lista_pasada
    set estado = 'terminada',
        terminada_at = coalesce(terminada_at, now())
    where id = v_pasada_id;
  end if;

  update public.llamadas_lista
  set estado = 'terminada',
      terminada_at = coalesce(terminada_at, now()),
      updated_at = now()
  where id = p_lista_id;

  return p_lista_id;
end;
$$;

grant execute on function public.fn_llamadas_lista_caducar(bigint) to authenticated;

notify pgrst, 'reload schema';

commit;

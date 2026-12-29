-- Si ya pegaste el SQL de listas personalizadas, pega solo este archivo.
-- El intento de la lista devuelve la fila. Las tablas de listas avisan en tiempo real.

begin;

drop function if exists public.fn_llamadas_lista_registrar_intento(bigint, text, text, text);

create function public.fn_llamadas_lista_registrar_intento(
  p_lista_id bigint,
  p_lead_id text,
  p_resultado text,
  p_comentario_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg public.llamadas_config%rowtype;
  v_fila public.llamadas_lista_lead%rowtype;
  v_intentos smallint;
  v_lista_estado text;
begin
  if auth.email() is not null and not public.fn_llamadas_lista_puede_ver(p_lista_id) then
    raise exception 'No autorizado';
  end if;

  select * into v_cfg from public.llamadas_config where id = 1;

  select ll.*
    into v_fila
  from public.llamadas_lista l
  join public.llamadas_lista_pasada p
    on p.lista_id = l.id
   and p.numero = l.pasada_actual
  join public.llamadas_lista_lead ll
    on ll.pasada_id = p.id
  where l.id = p_lista_id
    and l.estado = 'activa'
    and ll.lead_id = p_lead_id;

  if not found then
    return null;
  end if;

  if v_fila.estado in ('llamado', 'contesto', 'numero_errado') then
    if p_comentario_id is not null then
      update public.llamadas_lista_lead
      set comentario_id = coalesce(p_comentario_id, comentario_id)
      where id = v_fila.id;
    end if;
    perform public.fn_llamadas_lista_cerrar_si_completa(p_lista_id);
  else
    v_intentos := v_fila.intentos + 1;

    if p_resultado = 'contesto' then
      update public.llamadas_lista_lead
      set estado = 'contesto',
          intentos = v_intentos,
          comentario_id = coalesce(p_comentario_id, comentario_id)
      where id = v_fila.id;
    elsif p_resultado = 'numero_errado' then
      update public.llamadas_lista_lead
      set estado = 'numero_errado',
          intentos = v_intentos,
          comentario_id = coalesce(p_comentario_id, comentario_id)
      where id = v_fila.id;
    elsif v_intentos < coalesce(v_cfg.intentos_por_contacto, 2) then
      update public.llamadas_lista_lead
      set estado = 'segundo',
          intentos = v_intentos,
          comentario_id = coalesce(p_comentario_id, comentario_id)
      where id = v_fila.id;
    else
      update public.llamadas_lista_lead
      set estado = 'llamado',
          intentos = v_intentos,
          comentario_id = coalesce(p_comentario_id, comentario_id)
      where id = v_fila.id;
    end if;

    update public.llamadas_lista
    set updated_at = now()
    where id = p_lista_id;

    perform public.fn_llamadas_lista_cerrar_si_completa(p_lista_id);
  end if;

  select * into v_fila
  from public.llamadas_lista_lead
  where id = v_fila.id;

  select estado into v_lista_estado
  from public.llamadas_lista
  where id = p_lista_id;

  return jsonb_build_object(
    'id', v_fila.id,
    'lista_id', v_fila.lista_id,
    'pasada_id', v_fila.pasada_id,
    'lead_id', v_fila.lead_id,
    'orden', v_fila.orden,
    'estado', v_fila.estado,
    'intentos', v_fila.intentos,
    'comentario_id', v_fila.comentario_id,
    'lista_estado', v_lista_estado
  );
end;
$$;

grant execute on function public.fn_llamadas_lista_registrar_intento(bigint, text, text, text) to authenticated;

alter table public.llamadas_lista replica identity full;
alter table public.llamadas_lista_pasada replica identity full;
alter table public.llamadas_lista_lead replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'llamadas_lista'
  ) then
    alter publication supabase_realtime add table public.llamadas_lista;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'llamadas_lista_pasada'
  ) then
    alter publication supabase_realtime add table public.llamadas_lista_pasada;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'llamadas_lista_lead'
  ) then
    alter publication supabase_realtime add table public.llamadas_lista_lead;
  end if;
end $$;

notify pgrst, 'reload schema';

commit;

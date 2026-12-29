-- Si ya pegaste 2026-12-29_llamadas_listas.sql, pega solo este archivo.
-- La lista personalizada deja fuera a quien sigue en el ciclo.

begin;

create or replace function public.fn_llamadas_lista_generar(
  p_comercial_email text,
  p_filtros jsonb,
  p_lead_ids text[]
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := auth.email();
  v_dueno text;
  v_puede_todos boolean := false;
  v_lista_id bigint;
  v_pasada_id bigint;
  v_lead_id text;
  v_orden integer := 0;
  v_tel text;
begin
  if v_email is null then
    raise exception 'No autorizado';
  end if;

  if p_lead_ids is null or array_length(p_lead_ids, 1) is null then
    raise exception 'La lista no tiene leads';
  end if;

  select coalesce(u.puede_ver_todos, false)
    into v_puede_todos
  from public.usuarios u
  where u.email = v_email;

  v_dueno := v_email;
  if v_puede_todos and nullif(p_comercial_email, '') is not null then
    v_dueno := p_comercial_email;
  end if;

  if exists (
    select 1 from public.llamadas_lista
    where creado_por = v_dueno and estado = 'activa'
  ) then
    raise exception 'Ya hay una lista personalizada en curso';
  end if;

  insert into public.llamadas_lista (creado_por, comercial_email, filtros, estado, pasada_actual)
  values (v_dueno, nullif(p_comercial_email, ''), coalesce(p_filtros, '{}'::jsonb), 'activa', 1)
  returning id into v_lista_id;

  insert into public.llamadas_lista_pasada (lista_id, numero, estado)
  values (v_lista_id, 1, 'activa')
  returning id into v_pasada_id;

  foreach v_lead_id in array p_lead_ids loop
    if not public.fn_llamadas_puede_ver_lead(v_lead_id) then
      raise exception 'No autorizado';
    end if;

    select telefono into v_tel from public.leads where card_id = v_lead_id;
    if v_tel is null or btrim(v_tel) = '' then
      continue;
    end if;

    if exists (
      select 1 from public.llamadas_ciclo c
      where c.lead_id = v_lead_id
        and c.estado <> 'terminado'
    ) then
      continue;
    end if;

    v_orden := v_orden + 1;
    insert into public.llamadas_lista_lead (lista_id, pasada_id, lead_id, orden)
    values (v_lista_id, v_pasada_id, v_lead_id, v_orden);
  end loop;

  if v_orden = 0 then
    raise exception 'La lista no tiene leads con teléfono fuera del ciclo';
  end if;

  update public.llamadas_lista
  set cantidad = v_orden,
      updated_at = now()
  where id = v_lista_id;

  return v_lista_id;
end;
$$;

create or replace function public.fn_llamadas_lista_reactivar(p_lista_id bigint)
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
  v_numero integer;
  v_cantidad integer := 0;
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

  if v_lista.estado = 'activa' then
    return v_lista.id;
  end if;

  if exists (
    select 1 from public.llamadas_lista
    where creado_por = v_lista.creado_por and estado = 'activa'
  ) then
    raise exception 'Ya hay una lista personalizada en curso';
  end if;

  v_numero := v_lista.pasada_actual + 1;

  insert into public.llamadas_lista_pasada (lista_id, numero, estado)
  values (p_lista_id, v_numero, 'activa')
  returning id into v_pasada_id;

  insert into public.llamadas_lista_lead (lista_id, pasada_id, lead_id, orden)
  select p_lista_id, v_pasada_id, lead_id, orden
  from public.llamadas_lista_lead
  where lista_id = p_lista_id
    and pasada_id = (
      select id from public.llamadas_lista_pasada
      where lista_id = p_lista_id and numero = v_lista.pasada_actual
    )
    and not exists (
      select 1 from public.llamadas_ciclo c
      where c.lead_id = llamadas_lista_lead.lead_id
        and c.estado <> 'terminado'
    )
  order by orden;

  get diagnostics v_cantidad = row_count;

  if v_cantidad = 0 then
    raise exception 'La lista no tiene leads fuera del ciclo';
  end if;

  update public.llamadas_lista
  set estado = 'activa',
      pasada_actual = v_numero,
      cantidad = v_cantidad,
      terminada_at = null,
      updated_at = now()
  where id = p_lista_id;

  return p_lista_id;
end;
$$;

notify pgrst, 'reload schema';

commit;

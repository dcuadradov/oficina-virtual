-- Si ya pegaste el SQL de listas, pega solo este archivo.
-- Cada lista queda de un comercial. Solo entran leads de esa persona.

begin;

alter table public.llamadas_lista
  add column if not exists nombre text;

drop function if exists public.fn_llamadas_lista_generar(text, jsonb, text[]);
drop function if exists public.fn_llamadas_lista_generar(text, jsonb, text[], text);

create function public.fn_llamadas_lista_generar(
  p_comercial_email text,
  p_filtros jsonb,
  p_lead_ids text[],
  p_nombre text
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
  v_lead_comercial text;
  v_nombre text := btrim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g'));
begin
  if v_email is null then
    raise exception 'No autorizado';
  end if;

  if v_nombre = '' then
    raise exception 'La lista necesita un nombre';
  end if;

  if char_length(v_nombre) > 80 then
    raise exception 'El nombre de la lista es demasiado largo';
  end if;

  if p_lead_ids is null or array_length(p_lead_ids, 1) is null then
    raise exception 'La lista no tiene leads';
  end if;

  select coalesce(u.puede_ver_todos, false)
    into v_puede_todos
  from public.usuarios u
  where u.email = v_email;

  if v_puede_todos then
    v_dueno := nullif(btrim(coalesce(p_comercial_email, '')), '');
    if v_dueno is null then
      raise exception 'Elige el comercial de la lista';
    end if;
  else
    v_dueno := v_email;
  end if;

  if exists (
    select 1 from public.llamadas_lista
    where creado_por = v_dueno and estado = 'activa'
  ) then
    raise exception 'Ya hay una lista personalizada en curso';
  end if;

  insert into public.llamadas_lista (creado_por, comercial_email, filtros, estado, pasada_actual, nombre)
  values (v_dueno, v_dueno, coalesce(p_filtros, '{}'::jsonb), 'activa', 1, v_nombre)
  returning id into v_lista_id;

  insert into public.llamadas_lista_pasada (lista_id, numero, estado)
  values (v_lista_id, 1, 'activa')
  returning id into v_pasada_id;

  foreach v_lead_id in array p_lead_ids loop
    if not public.fn_llamadas_puede_ver_lead(v_lead_id) then
      raise exception 'No autorizado';
    end if;

    select telefono, comercial_email
      into v_tel, v_lead_comercial
    from public.leads
    where card_id = v_lead_id;

    if v_tel is null or btrim(v_tel) = '' then
      continue;
    end if;

    if v_lead_comercial is distinct from v_dueno then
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

grant execute on function public.fn_llamadas_lista_generar(text, jsonb, text[], text) to authenticated;

notify pgrst, 'reload schema';

commit;

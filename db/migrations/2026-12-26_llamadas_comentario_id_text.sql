-- comentarios.id es text. El trigger del ciclo pasa ese id a
-- fn_llamadas_registrar_intento, que esperaba uuid. Guardar LC., LA. o LNE.
-- en un lead del ciclo abortaba el seguimiento.
--
-- Idempotente. Staging primero; prod después.

begin;

alter table public.llamadas_contacto
  alter column comentario_id type text
  using comentario_id::text;

drop function if exists public.fn_llamadas_registrar_intento(text, text, uuid);

create or replace function public.fn_llamadas_registrar_intento(
  p_lead_id text,
  p_resultado text,
  p_comentario_id text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg public.llamadas_config%rowtype;
  v_hoy date;
  v_min integer;
  v_ventana smallint;
  v_contacto public.llamadas_contacto%rowtype;
  v_intentos smallint;
begin
  if auth.email() is not null and not public.fn_llamadas_puede_ver_lead(p_lead_id) then
    raise exception 'No autorizado';
  end if;

  select * into v_cfg from public.llamadas_config where id = 1;
  v_hoy := public.fn_llamadas_hoy();
  v_min := extract(hour from public.fn_llamadas_ahora())::int * 60
        + extract(minute from public.fn_llamadas_ahora())::int;
  v_ventana := public.fn_llamadas_ventana_en(v_min);

  select *
    into v_contacto
  from public.llamadas_contacto
  where lead_id = p_lead_id
    and fecha = v_hoy
    and ventana_id = v_ventana
    and estado in ('pendiente', 'segundo')
  order by es_llegada desc, orden
  limit 1;

  if not found then
    if p_resultado = 'lnc' then
      update public.llamadas_nuevo_dia
      set tuvo_lnc = true
      where lead_id = p_lead_id;
    end if;
    return;
  end if;

  v_intentos := v_contacto.intentos + 1;

  if p_resultado = 'contesto' then
    update public.llamadas_contacto
    set estado = 'contesto',
        intentos = v_intentos,
        comentario_id = coalesce(p_comentario_id, comentario_id)
    where id = v_contacto.id;
    return;
  end if;

  if p_resultado = 'numero_errado' then
    update public.llamadas_contacto
    set estado = 'numero_errado',
        intentos = v_intentos,
        comentario_id = coalesce(p_comentario_id, comentario_id)
    where id = v_contacto.id;
    perform public.fn_llamadas_salir(p_lead_id, 'numero_errado');
    return;
  end if;

  if v_intentos < v_cfg.intentos_por_contacto then
    update public.llamadas_contacto
    set estado = 'segundo',
        intentos = v_intentos,
        comentario_id = coalesce(comentario_id, p_comentario_id)
    where id = v_contacto.id;
  else
    update public.llamadas_contacto
    set estado = 'llamado',
        intentos = v_intentos,
        comentario_id = coalesce(comentario_id, p_comentario_id)
    where id = v_contacto.id;
  end if;

  if p_resultado = 'lnc' then
    update public.llamadas_nuevo_dia
    set tuvo_lnc = true
    where lead_id = p_lead_id;
  end if;
end;
$$;

create or replace function public.fn_llamadas_trg_comentario()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sigla text;
begin
  v_sigla := upper(btrim(coalesce(new.llamada, '')));
  if v_sigla = '' then
    return new;
  end if;

  if v_sigla in ('LC.', 'LA.') then
    if exists (
      select 1 from public.llamadas_ciclo c
      where c.lead_id = new.lead_id
        and c.estado <> 'terminado'
    ) then
      perform public.fn_llamadas_registrar_intento(new.lead_id, 'contesto', new.id::text);
    end if;
  elsif v_sigla = 'LNE.' then
    if exists (
      select 1 from public.llamadas_ciclo c
      where c.lead_id = new.lead_id
        and c.estado <> 'terminado'
    ) then
      perform public.fn_llamadas_registrar_intento(new.lead_id, 'numero_errado', new.id::text);
    end if;
  elsif v_sigla = 'LNC.' then
    update public.llamadas_nuevo_dia
    set tuvo_lnc = true
    where lead_id = new.lead_id;
  end if;

  return new;
end;
$$;

revoke all on function public.fn_llamadas_registrar_intento(text, text, text) from public;
grant execute on function public.fn_llamadas_registrar_intento(text, text, text) to authenticated;

notify pgrst, 'reload schema';

commit;

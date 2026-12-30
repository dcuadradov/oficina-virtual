-- Los leads de hoy entran al ciclo al llegar, también si el teléfono o el
-- comercial se completan después. La oficina se entera sin recargar.
--
-- Pegar después de 2026-12-28_ciclo_llamadas_refactor.sql.
-- Idempotente. Staging primero; producción cuando se publique.

begin;

create or replace function public.fn_llamadas_trg_lead_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.fn_llamadas_abrir_nuevo(new.card_id);
  return new;
end;
$$;

drop trigger if exists trg_llamadas_lead_insert on public.leads;
create trigger trg_llamadas_lead_insert
after insert on public.leads
for each row
execute function public.fn_llamadas_trg_lead_insert();

create or replace function public.fn_llamadas_trg_lead_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.comercial_email is distinct from old.comercial_email then
    update public.llamadas_ciclo
    set comercial_email = new.comercial_email,
        updated_at = now()
    where lead_id = new.card_id;

    if exists (
      select 1 from public.llamadas_ciclo c
      where c.lead_id = new.card_id
        and c.estado <> 'terminado'
    ) and not public.fn_llamadas_comercial_en_ciclo(new.comercial_email) then
      perform public.fn_llamadas_salir(new.card_id, 'reasignado');
    end if;
  end if;

  if new.seguimiento_llamadas is null then
    perform public.fn_llamadas_abrir_nuevo(new.card_id);
  end if;

  return new;
end;
$$;

drop trigger if exists trg_llamadas_lead_update on public.leads;
create trigger trg_llamadas_lead_update
after update on public.leads
for each row
execute function public.fn_llamadas_trg_lead_update();

alter table public.llamadas_ciclo replica identity full;
alter table public.llamadas_contacto replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'llamadas_ciclo'
  ) then
    alter publication supabase_realtime add table public.llamadas_ciclo;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'llamadas_contacto'
  ) then
    alter publication supabase_realtime add table public.llamadas_contacto;
  end if;
end $$;

notify pgrst, 'reload schema';

commit;

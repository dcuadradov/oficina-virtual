-- =============================================================================
-- correo y asunto_correo en comentarios y recordatorios.
-- Sigla CE. (correo enviado), mismo formato que llamada y mensaje:
-- mayúsculas y punto final.
-- El asunto vive en asunto_correo; el cruce de "ya se envió" no lee el texto.
--
-- Idempotente. Ejecutar en staging y producción.
-- =============================================================================

begin;

alter table public.comentarios
  add column if not exists correo text,
  add column if not exists asunto_correo text;

alter table public.recordatorios
  add column if not exists correo text,
  add column if not exists asunto_correo text;

create or replace function public.normalizar_seguimiento_siglas()
returns trigger
language plpgsql
as $$
begin
  if new.llamada is not null then
    new.llamada := upper(btrim(new.llamada));
    new.llamada := rtrim(new.llamada, '.');
    if new.llamada = '' then
      new.llamada := null;
    else
      new.llamada := new.llamada || '.';
    end if;
  end if;

  if new.mensaje is not null then
    new.mensaje := upper(btrim(new.mensaje));
    new.mensaje := rtrim(new.mensaje, '.');
    if new.mensaje = '' then
      new.mensaje := null;
    else
      new.mensaje := new.mensaje || '.';
    end if;
  end if;

  if new.correo is not null then
    new.correo := upper(btrim(new.correo));
    new.correo := rtrim(new.correo, '.');
    if new.correo = '' then
      new.correo := null;
    else
      new.correo := new.correo || '.';
    end if;
  end if;

  if new.asunto_correo is not null then
    new.asunto_correo := btrim(new.asunto_correo);
    if new.asunto_correo = '' then
      new.asunto_correo := null;
    end if;
  end if;

  if new.correo is null then
    new.asunto_correo := null;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_normalizar_seguimiento_siglas on public.comentarios;
create trigger trg_normalizar_seguimiento_siglas
  before insert or update of llamada, mensaje, correo, asunto_correo
  on public.comentarios
  for each row
  execute function public.normalizar_seguimiento_siglas();

drop trigger if exists trg_normalizar_seguimiento_siglas on public.recordatorios;
create trigger trg_normalizar_seguimiento_siglas
  before insert or update of llamada, mensaje, correo, asunto_correo
  on public.recordatorios
  for each row
  execute function public.normalizar_seguimiento_siglas();

create or replace function public.fn_copiar_canal_recordatorio_a_comentario()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.llamada is null and new.mensaje is null and new.correo is null then
    return new;
  end if;

  update public.comentarios c
  set
    llamada = coalesce(new.llamada, c.llamada),
    mensaje = coalesce(new.mensaje, c.mensaje),
    correo = coalesce(new.correo, c.correo),
    asunto_correo = coalesce(new.asunto_correo, c.asunto_correo)
  where c.lead_id = new.lead_id
    and c.texto is not distinct from new.observacion
    and c.created_at >= coalesce(new.created_at, now()) - interval '1 minute'
    and c.created_at <= coalesce(new.created_at, now()) + interval '1 minute'
    and (
      c.origen ilike '%recordatorio%'
      or c.origen is null
    );

  return new;
end;
$$;

create index if not exists comentarios_correo_asunto_idx
  on public.comentarios (lead_id, lower(asunto_correo))
  where correo is not null and asunto_correo is not null;

comment on column public.comentarios.correo is
  'Etiqueta de correo (CE.). Se guarda en mayúsculas con punto.';
comment on column public.comentarios.asunto_correo is
  'Asunto del correo enviado. El cruce de ya enviado usa esta columna, no el texto.';
comment on column public.recordatorios.correo is
  'Etiqueta de correo (CE.). Se guarda en mayúsculas con punto.';
comment on column public.recordatorios.asunto_correo is
  'Asunto del correo. Se copia al comentario del recordatorio.';

notify pgrst, 'reload schema';

commit;

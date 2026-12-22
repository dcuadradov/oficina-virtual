-- =============================================================================
-- Credential Telnyx (WebRTC) por usuario.
-- telnyx_credential_id: id del telephony credential en Telnyx. Null = no llama.
--
-- Idempotente. Ejecutar en Supabase staging ahora; producción cuando se
-- publique Llamar. El UPDATE del email es solo de datos, no va en prod.
-- =============================================================================

begin;

alter table public.usuarios
  add column if not exists telnyx_credential_id text;

comment on column public.usuarios.telnyx_credential_id is
  'Id del telephony credential de Telnyx para este usuario. Null = no puede llamar desde el portal.';

notify pgrst, 'reload schema';

commit;

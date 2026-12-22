import { apiUrl, supabase } from '../../../supabaseClient.js';

export const TELNYX_TOKEN_URL = `${apiUrl}/webhook/telnyx-webrtc-token`;

export function payloadDelToken(body) {
  const fila = Array.isArray(body) ? body[0] : body;
  const token = fila?.token ? String(fila.token) : '';
  const callerNumber = fila?.caller_number || fila?.callerNumber || null;
  if (!token) return null;
  return { token, callerNumber };
}

export async function pedirTokenTelnyx(fetchFn = fetch) {
  const { data: { session } = {} } = await supabase.auth.getSession();
  if (!session?.access_token) {
    const err = new Error('sin_sesion');
    err.code = 'sin_sesion';
    throw err;
  }

  const res = await fetchFn(TELNYX_TOKEN_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.access_token}` },
  });

  if (res.status === 401) {
    const err = new Error('sin_sesion');
    err.code = 'sin_sesion';
    throw err;
  }
  if (res.status === 403) {
    const err = new Error('sin_credential');
    err.code = 'sin_credential';
    throw err;
  }
  if (!res.ok) {
    const err = new Error('token_fallo');
    err.code = 'token_fallo';
    throw err;
  }

  const parsed = payloadDelToken(await res.json());
  if (!parsed) {
    const err = new Error('token_fallo');
    err.code = 'token_fallo';
    throw err;
  }
  return parsed;
}

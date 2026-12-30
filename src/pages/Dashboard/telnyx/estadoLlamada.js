export function etiquetaEstado(status) {
  if (status === 'conectando') return 'Conectando…';
  if (status === 'marcando') return 'Marcando…';
  if (status === 'sonando') return 'Sonando…';
  if (status === 'activa') return 'En llamada';
  return '';
}

export function formatearDuracion(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = String(Math.floor(total / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function llamadaEnCurso(status) {
  return status === 'conectando' || status === 'marcando' || status === 'sonando' || status === 'activa';
}

export function llamadaVisible(status) {
  return llamadaEnCurso(status) || status === 'terminada';
}

export function estadoUiDesdeTelnyx(state) {
  if (state === 'requesting' || state === 'trying') return 'marcando';
  if (state === 'early' || state === 'ringing') return 'sonando';
  if (state === 'active') return 'activa';
  return null;
}

export function mostrarBotonBuzon(status, resultado) {
  if (resultado && resultado !== 'activa') return false;
  return llamadaEnCurso(status) || resultado === 'activa';
}

export function mismaLlamadaTelnyx(call, callActual) {
  if (!call || !callActual) return false;
  if (call === callActual) return true;
  const id = call.id ?? call.callId ?? null;
  const idActual = callActual.id ?? callActual.callId ?? null;
  return Boolean(id && idActual && String(id) === String(idActual));
}

export function eventoDeLlamadaActual(call, callActual) {
  if (!callActual) return false;
  if (!call) return true;
  return mismaLlamadaTelnyx(call, callActual);
}

export function puedeMarcarTerminada({
  cerradoManual = false,
  cierreNotificado = false,
  call = null,
  callActual = null,
} = {}) {
  if (cerradoManual || cierreNotificado) return false;
  // Colgar mientras conecta: Telnyx todavía no creó la llamada.
  if (!call && !callActual) return true;
  return eventoDeLlamadaActual(call, callActual);
}

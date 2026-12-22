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

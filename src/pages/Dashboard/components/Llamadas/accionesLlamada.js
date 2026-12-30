export function llamadaSigueEnCurso(status) {
  return status === 'conectando' || status === 'marcando' || status === 'sonando' || status === 'activa';
}

export function contestoPendienteDeReanudar({ ultimoFueContesto = false, resultado = null } = {}) {
  return Boolean(ultimoFueContesto) || resultado === 'contesto';
}

export function puedeCancelarModo({
  modoActivo = false,
} = {}) {
  return Boolean(modoActivo);
}

export function accionAlCerrarVentanita({
  modoActivo = false,
  puedeCancelar = false,
  llamadaEnCurso = false,
} = {}) {
  if (!modoActivo) return 'cerrar_widget';
  if (puedeCancelar) return 'cancelar_modo';
  // Después de Contestó, si la llamada sigue, la ventanita se queda para colgar.
  if (llamadaEnCurso) return 'dejar_widget';
  // Si ya colgó, cerrar no deja otra tarjeta. El modo sigue pausado para reanudar.
  return 'ocultar_widget';
}

export function puedeCerrarWidget({
  modoActivo = false,
  ultimoFueContesto = false,
  resultado = null,
  status,
} = {}) {
  if (!modoActivo) return true;
  if (!contestoPendienteDeReanudar({ ultimoFueContesto, resultado })) return true;
  return !llamadaSigueEnCurso(status);
}

export function puedeReanudarModo({ modoActivo = false, pausado = false, status } = {}) {
  return Boolean(modoActivo && pausado) && !llamadaSigueEnCurso(status);
}

export function puedeIntentarOtraVez({
  origen,
  status,
  intentosSesion = 0,
  maxIntentos = 2,
  bloqueado = false,
} = {}) {
  return origen === 'gestion'
    && status === 'terminada'
    && !bloqueado
    && intentosSesion > 0
    && intentosSesion < maxIntentos;
}

export function debeUnificarSeguimiento({ intento = 1, comentarioId = null } = {}) {
  return Number(intento) >= 2 && Boolean(comentarioId);
}

export function intentoAlRetomar(fila, maxIntentos = 2) {
  const hechos = Number(fila?.contacto?.intentos || 0);
  if (hechos <= 0 && fila?.estado !== 'segundo') return 1;
  return Math.min(Math.max(hechos, 1) + 1, maxIntentos);
}

export function comentarioAlRetomar(fila) {
  if (Number(fila?.contacto?.intentos || 0) < 1 && fila?.estado !== 'segundo') return null;
  return fila?.contacto?.comentario_id || null;
}

export function clasificacionCerrada({ resultado = null, alertaInexistente = false } = {}) {
  if (alertaInexistente) return false;
  return Boolean(resultado && resultado !== 'activa');
}

export function reanudarSigueLaCola({ ultimoFueLnc = false, resultado = null } = {}) {
  return Boolean(ultimoFueLnc)
    || resultado === 'numero_errado'
    || resultado === 'lnc'
    || resultado === 'colgo';
}

export function llamadaSigueEnCurso(status) {
  return status === 'conectando' || status === 'marcando' || status === 'sonando' || status === 'activa';
}

export function puedeCancelarModo({ modoActivo = false, status } = {}) {
  return Boolean(modoActivo) && !llamadaSigueEnCurso(status);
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

export function clasificacionCerrada({ resultado = null, alertaInexistente = false } = {}) {
  if (alertaInexistente) return false;
  return Boolean(resultado && resultado !== 'activa');
}

export function reanudarSigueLaCola({ ultimoFueLnc = false, resultado = null } = {}) {
  return Boolean(ultimoFueLnc)
    || resultado === 'contesto'
    || resultado === 'numero_errado'
    || resultado === 'lnc'
    || resultado === 'colgo';
}

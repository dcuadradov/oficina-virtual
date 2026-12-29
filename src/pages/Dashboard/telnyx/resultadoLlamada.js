export const CAUSAS = {
  USER_BUSY: 'USER_BUSY',
  CALL_REJECTED: 'CALL_REJECTED',
  NO_ANSWER: 'NO_ANSWER',
  UNALLOCATED_NUMBER: 'UNALLOCATED_NUMBER',
  NORMAL_CLEARING: 'NORMAL_CLEARING',
};

export const SIP_OCUPADO = '486';
export const SIP_INEXISTENTE = '404';
export const CAUSE_CODE_OCUPADO = 17;
export const CAUSE_CODE_INEXISTENTE = 1;
export const CAUSE_CODE_RECHAZO = 21;

function texto(valor) {
  return String(valor ?? '').trim().toUpperCase();
}

function sip(valor) {
  return String(valor ?? '').replace(/\D/g, '');
}

export function clasificarResultado({
  llegoActive = false,
  colgoApp = false,
  cause = '',
  causeCode = null,
  sipCode = '',
} = {}) {
  if (llegoActive) return 'activa';

  const causa = texto(cause);
  const codigoSip = sip(sipCode);
  const codigoCausa = Number(causeCode);

  if (
    causa === CAUSAS.UNALLOCATED_NUMBER
    || codigoCausa === CAUSE_CODE_INEXISTENTE
    || codigoSip === SIP_INEXISTENTE
  ) {
    return 'inexistente';
  }

  if (causa === CAUSAS.CALL_REJECTED || codigoCausa === CAUSE_CODE_RECHAZO) {
    return 'rechazada';
  }

  const pareceOcupado = causa === CAUSAS.USER_BUSY
    || codigoCausa === CAUSE_CODE_OCUPADO
    || codigoSip === SIP_OCUPADO;

  if (pareceOcupado && !colgoApp && codigoSip !== '403') {
    return 'ocupado';
  }

  return 'lnc';
}

export function textoDeResultado(codigo) {
  if (codigo === 'ocupado') return 'Ocupado';
  if (codigo === 'rechazada') return 'Llamada rechazada';
  if (codigo === 'buzon') return 'Buzón';
  if (codigo === 'no_contesto') return 'Timbró, pero el usuario no contestó';
  if (codigo === 'numero_errado') return 'El número está errado';
  if (codigo === 'cancelo_modo') return 'Se canceló el modo llamada';
  return '';
}

export function resultadoCreaLnc(codigo) {
  return codigo === 'lnc' || codigo === 'ocupado' || codigo === 'rechazada';
}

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

// Bloqueos de la cuenta, el perfil o el número saliente: ninguna llamada va a salir.
// D12, D13, D24 y D66 dependen del número marcado, así que no van aquí: pausar dejaría la cola pegada en ese lead.
const BLOQUEOS_CUENTA = new Set([
  'D1', 'D2', 'D3', 'D7', 'D15', 'D16', 'D17', 'D22', 'D25', 'D26', 'D29',
  'D35', 'D38', 'D39', 'D46', 'D51', 'D54', 'D60', 'D64', 'D70',
]);

export function bloqueoTelnyx({ sipCode = '', sipReason = '' } = {}) {
  if (sip(sipCode) !== '403') return null;
  const codigo = String(sipReason ?? '').match(/\bD\d{1,3}\b/)?.[0] || null;
  return BLOQUEOS_CUENTA.has(codigo) ? codigo : null;
}

export function avisoBloqueoTelnyx(cierre) {
  const codigo = bloqueoTelnyx(cierre);
  if (!codigo) return '';
  if (codigo === 'D7') return 'Telnyx llegó al límite de gasto diario. La llamada no salió y no se marcó nada en el lead.';
  if (codigo === 'D39') return 'Telnyx llegó al límite diario internacional. La llamada no salió y no se marcó nada.';
  return `Telnyx bloqueó la llamada y no se marcó nada: ${String(cierre.sipReason).trim()}`;
}

export function clasificarResultado({
  llegoActive = false,
  colgoApp = false,
  cause = '',
  causeCode = null,
  sipCode = '',
  sipReason = '',
} = {}) {
  if (llegoActive) return 'activa';
  if (bloqueoTelnyx({ sipCode, sipReason })) return 'bloqueada';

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

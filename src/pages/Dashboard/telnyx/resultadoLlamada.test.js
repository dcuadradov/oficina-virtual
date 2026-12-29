import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clasificarResultado, resultadoCreaLnc, textoDeResultado } from './resultadoLlamada.js';

test('si llegó a active, el comercial clasifica', () => {
  assert.equal(clasificarResultado({ llegoActive: true, cause: 'NORMAL_CLEARING' }), 'activa');
});

test('número inexistente no crea LNC', () => {
  assert.equal(clasificarResultado({ cause: 'UNALLOCATED_NUMBER', causeCode: 1, sipCode: '404' }), 'inexistente');
  assert.equal(resultadoCreaLnc('inexistente'), false);
});

test('rechazo de red queda como llamada rechazada', () => {
  assert.equal(clasificarResultado({ cause: 'CALL_REJECTED', causeCode: 21 }), 'rechazada');
  assert.equal(textoDeResultado('rechazada'), 'Llamada rechazada');
});

test('ocupado real pide USER_BUSY remoto y SIP 486', () => {
  assert.equal(clasificarResultado({
    cause: 'USER_BUSY',
    causeCode: 17,
    sipCode: '486',
    colgoApp: false,
  }), 'ocupado');
});

test('si colgamos nosotros antes de active, USER_BUSY cuenta como LNC', () => {
  assert.equal(clasificarResultado({
    cause: 'USER_BUSY',
    causeCode: 17,
    sipCode: '486',
    colgoApp: true,
  }), 'lnc');
});

test('USER_BUSY con SIP 403 no es ocupado', () => {
  assert.equal(clasificarResultado({
    cause: 'USER_BUSY',
    causeCode: 17,
    sipCode: '403',
    colgoApp: false,
  }), 'lnc');
});

test('sin active y sin causa especial, es LNC', () => {
  assert.equal(clasificarResultado({ cause: 'NO_ANSWER' }), 'lnc');
  assert.equal(resultadoCreaLnc('lnc'), true);
});

test('los textos manuales del widget quedan en el seguimiento', () => {
  assert.equal(textoDeResultado('no_contesto'), 'Timbró, pero el usuario no contestó');
  assert.equal(textoDeResultado('buzon'), 'Buzón');
  assert.equal(textoDeResultado('numero_errado'), 'El número está errado');
  assert.equal(textoDeResultado('cancelo_modo'), 'Se canceló el modo llamada');
});

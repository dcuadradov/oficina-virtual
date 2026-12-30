import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  estadoUiDesdeTelnyx,
  etiquetaEstado,
  formatearDuracion,
  eventoDeLlamadaActual,
  llamadaEnCurso,
  mismaLlamadaTelnyx,
  llamadaVisible,
  mostrarBotonBuzon,
  puedeMarcarTerminada,
} from './estadoLlamada.js';

test('etiqueta los estados visibles de la llamada', () => {
  assert.equal(etiquetaEstado('conectando'), 'Conectando…');
  assert.equal(etiquetaEstado('marcando'), 'Marcando…');
  assert.equal(etiquetaEstado('sonando'), 'Sonando…');
  assert.equal(etiquetaEstado('activa'), 'En llamada');
  assert.equal(etiquetaEstado('idle'), '');
});

test('formatea la duración en mm:ss', () => {
  assert.equal(formatearDuracion(0), '00:00');
  assert.equal(formatearDuracion(61000), '01:01');
  assert.equal(formatearDuracion(-20), '00:00');
});

test('en curso cubre desde que se pide el token hasta que cuelgan', () => {
  assert.equal(llamadaEnCurso('conectando'), true);
  assert.equal(llamadaEnCurso('activa'), true);
  assert.equal(llamadaEnCurso('idle'), false);
  assert.equal(llamadaEnCurso('error'), false);
});

test('el widget clasificado sigue visible cuando la llamada ya terminó', () => {
  assert.equal(llamadaVisible('terminada'), true);
  assert.equal(llamadaEnCurso('terminada'), false);
});

test('early de Telnyx se muestra como sonando', () => {
  assert.equal(estadoUiDesdeTelnyx('trying'), 'marcando');
  assert.equal(estadoUiDesdeTelnyx('early'), 'sonando');
  assert.equal(estadoUiDesdeTelnyx('active'), 'activa');
});

test('el hangup de la llamada anterior no cierra la siguiente', () => {
  const anterior = { id: 'a' };
  const siguiente = { id: 'b' };
  assert.equal(eventoDeLlamadaActual(anterior, siguiente), false);
  assert.equal(eventoDeLlamadaActual(siguiente, siguiente), true);
  assert.equal(eventoDeLlamadaActual(anterior, null), false);
  assert.equal(mismaLlamadaTelnyx({ id: 'a' }, { id: 'a' }), true);
  assert.equal(eventoDeLlamadaActual({ id: 'b' }, siguiente), true);
  assert.equal(puedeMarcarTerminada({
    call: anterior,
    callActual: siguiente,
  }), false);
  assert.equal(puedeMarcarTerminada({
    cierreNotificado: true,
    call: siguiente,
    callActual: siguiente,
  }), false);
  assert.equal(puedeMarcarTerminada({
    call: siguiente,
    callActual: siguiente,
  }), true);
});

test('Colgar mientras conecta sí cierra, aunque Telnyx no haya creado la llamada', () => {
  assert.equal(puedeMarcarTerminada({ call: null, callActual: null }), true);
  assert.equal(puedeMarcarTerminada({ call: { id: 'vieja' }, callActual: null }), false);
  assert.equal(puedeMarcarTerminada({ cierreNotificado: true }), false);
});

test('Buzón está disponible mientras suena y si Telnyx ya marcó active', () => {
  assert.equal(mostrarBotonBuzon('marcando', null), true);
  assert.equal(mostrarBotonBuzon('sonando', null), true);
  assert.equal(mostrarBotonBuzon('activa', null), true);
  assert.equal(mostrarBotonBuzon('terminada', 'activa'), true);
  assert.equal(mostrarBotonBuzon('terminada', 'lnc'), false);
  assert.equal(mostrarBotonBuzon('terminada', 'buzon'), false);
});

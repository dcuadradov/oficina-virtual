import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  VENTANAS_SEMILLA,
  cuentaJornada,
  estadoDeVentana,
  fijarCatalogoVentanas,
  puedeEntrarModo,
  textoRestante,
  ventanaPorMinutos,
} from './llamadasVentanas.js';

fijarCatalogoVentanas({ zona: 'America/Bogota', ventanas: VENTANAS_SEMILLA });

test('las 11:30 abren la jornada de la tarde', () => {
  assert.equal(ventanaPorMinutos(11 * 60 + 29).id, 1);
  assert.equal(ventanaPorMinutos(11 * 60 + 30).id, 2);
  assert.equal(ventanaPorMinutos(16 * 60 + 30).id, 2);
  assert.equal(ventanaPorMinutos(16 * 60 + 31).id, 3);
});

test('solo la ventana abierta de hoy deja entrar al modo llamada', () => {
  const ahora = new Date('2026-12-23T20:10:00-05:00');
  assert.equal(estadoDeVentana(3, '2026-12-23', ahora), 'abierta');
  assert.equal(estadoDeVentana(1, '2026-12-23', ahora), 'pasada');
  assert.equal(puedeEntrarModo(3, '2026-12-23', ahora), true);
  assert.equal(puedeEntrarModo(2, '2026-12-23', ahora), false);
  assert.equal(puedeEntrarModo(3, '2026-12-22', ahora), false);
});

test('el countdown de la jornada abierta baja con los segundos', () => {
  const ahora = new Date('2026-12-23T20:10:15-05:00');
  const cuenta = cuentaJornada(3, '2026-12-23', ahora);
  assert.equal(cuenta.estado, 'abierta');
  assert.equal(cuenta.cierra, '11:59 pm');
  assert.equal(cuenta.restante, '3 horas, 49 minutos, 45 segundos');
  assert.equal(textoRestante(45), '45 segundos');
  assert.equal(cuentaJornada(1, '2026-12-23', ahora).texto, 'Cerró a las 11:30 am');
});

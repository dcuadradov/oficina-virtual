import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  clasificacionCerrada,
  comentarioAlRetomar,
  debeUnificarSeguimiento,
  intentoAlRetomar,
  accionAlCerrarVentanita,
  puedeCerrarWidget,
  puedeCancelarModo,
  puedeIntentarOtraVez,
  puedeReanudarModo,
  contestoPendienteDeReanudar,
  reanudarSigueLaCola,
} from './accionesLlamada.js';

test('Cancelar modo llamada queda disponible mientras el modo está activo', () => {
  assert.equal(puedeCancelarModo({ modoActivo: true }), true);
  assert.equal(puedeCancelarModo({ modoActivo: false }), false);
});

test('después de Contestó, Cancelar modo llamada sigue disponible', () => {
  assert.equal(puedeCancelarModo({ modoActivo: true }), true);
});

test('cerrar la ventanita con la X cancela el modo y no deja otra tarjeta', () => {
  assert.equal(accionAlCerrarVentanita({ modoActivo: true, puedeCancelar: true }), 'cancelar_modo');
  assert.equal(accionAlCerrarVentanita({ modoActivo: false, puedeCancelar: false }), 'cerrar_widget');
  assert.equal(accionAlCerrarVentanita({
    modoActivo: true, puedeCancelar: false, llamadaEnCurso: true,
  }), 'dejar_widget');
});

test('después de Contestó, si ya colgó, cerrar el widget no deja otra tarjeta', () => {
  assert.equal(accionAlCerrarVentanita({
    modoActivo: true, puedeCancelar: false, llamadaEnCurso: false,
  }), 'ocultar_widget');
  assert.equal(puedeCerrarWidget({
    modoActivo: true, resultado: 'contesto', status: 'activa',
  }), false);
  assert.equal(puedeCerrarWidget({
    modoActivo: true, resultado: 'contesto', status: 'terminada',
  }), true);
  assert.equal(puedeCancelarModo({ modoActivo: true }), true);
});

test('Reanudar espera a que la llamada termine', () => {
  assert.equal(puedeReanudarModo({ modoActivo: true, pausado: true, status: 'activa' }), false);
  assert.equal(puedeReanudarModo({ modoActivo: true, pausado: true, status: 'terminada' }), true);
});

test('Intentar otra vez en Gestión solo queda activo una vez', () => {
  assert.equal(puedeIntentarOtraVez({
    origen: 'gestion', status: 'terminada', intentosSesion: 1,
  }), true);
  assert.equal(puedeIntentarOtraVez({
    origen: 'gestion', status: 'terminada', intentosSesion: 2,
  }), false);
  assert.equal(puedeIntentarOtraVez({
    origen: 'llamadas', status: 'terminada', intentosSesion: 1,
  }), false);
});

test('el segundo intento actualiza el seguimiento del primero', () => {
  assert.equal(debeUnificarSeguimiento({ intento: 1, comentarioId: 'a' }), false);
  assert.equal(debeUnificarSeguimiento({ intento: 2, comentarioId: 'a' }), true);
  assert.equal(debeUnificarSeguimiento({ intento: 2, comentarioId: null }), false);
});

test('si ya hubo un intento, el modo retoma desde el segundo', () => {
  assert.equal(intentoAlRetomar({ estado: 'pendiente', contacto: { intentos: 0 } }), 1);
  assert.equal(intentoAlRetomar({ estado: 'segundo', contacto: { intentos: 1, comentario_id: 'c1' } }), 2);
  assert.equal(comentarioAlRetomar({ estado: 'segundo', contacto: { intentos: 1, comentario_id: 'c1' } }), 'c1');
  assert.equal(comentarioAlRetomar({ estado: 'pendiente', contacto: { intentos: 0 } }), null);
});

test('Colgar cierra la clasificación y Reanudar sigue la cola', () => {
  assert.equal(clasificacionCerrada({ resultado: 'colgo' }), true);
  assert.equal(clasificacionCerrada({ resultado: 'activa' }), false);
  assert.equal(clasificacionCerrada({ resultado: null }), false);
  assert.equal(reanudarSigueLaCola({ ultimoFueLnc: true, resultado: 'colgo' }), true);
  assert.equal(reanudarSigueLaCola({ ultimoFueLnc: false, resultado: null }), false);
  assert.equal(reanudarSigueLaCola({ ultimoFueLnc: false, resultado: 'contesto' }), false);
});

test('si Telnyx bloquea la llamada, no se clasifica y Reanudar repite el mismo lead', () => {
  assert.equal(clasificacionCerrada({ resultado: 'bloqueada' }), true);
  assert.equal(reanudarSigueLaCola({ ultimoFueLnc: false, resultado: 'bloqueada' }), false);
  assert.equal(puedeCancelarModo({ modoActivo: true }), true);
});

test('si Contestó, Colgar lo conserva y Reanudar pasa al siguiente lead', () => {
  assert.equal(contestoPendienteDeReanudar({ resultado: 'contesto' }), true);
  assert.equal(contestoPendienteDeReanudar({ ultimoFueContesto: true }), true);
  assert.equal(contestoPendienteDeReanudar({ resultado: null }), false);
  assert.equal(contestoPendienteDeReanudar({ resultado: 'colgo' }), false);
  assert.equal(contestoPendienteDeReanudar({ resultado: 'lnc' }), false);
});

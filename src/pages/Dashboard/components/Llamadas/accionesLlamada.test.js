import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  clasificacionCerrada,
  debeUnificarSeguimiento,
  puedeCancelarModo,
  puedeIntentarOtraVez,
  puedeReanudarModo,
  reanudarSigueLaCola,
} from './accionesLlamada.js';

test('Cancelar modo llamada solo queda activo si no se está llamando', () => {
  assert.equal(puedeCancelarModo({ modoActivo: true, status: 'sonando' }), false);
  assert.equal(puedeCancelarModo({ modoActivo: true, status: 'activa' }), false);
  assert.equal(puedeCancelarModo({ modoActivo: true, status: 'terminada' }), true);
  assert.equal(puedeCancelarModo({ modoActivo: false, status: 'terminada' }), false);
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

test('Colgar cierra la clasificación y Reanudar sigue la cola', () => {
  assert.equal(clasificacionCerrada({ resultado: 'colgo' }), true);
  assert.equal(clasificacionCerrada({ resultado: 'activa' }), false);
  assert.equal(clasificacionCerrada({ resultado: null }), false);
  assert.equal(reanudarSigueLaCola({ ultimoFueLnc: true, resultado: 'colgo' }), true);
  assert.equal(reanudarSigueLaCola({ ultimoFueLnc: false, resultado: null }), false);
});

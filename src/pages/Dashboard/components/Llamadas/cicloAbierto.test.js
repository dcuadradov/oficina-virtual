import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cicloLlamadasAbierto } from './cicloAbierto.js';

test('el ciclo está abierto si el lead es nuevo o sigue en seguimiento', () => {
  assert.equal(cicloLlamadasAbierto({ estado: 'nuevo' }), true);
  assert.equal(cicloLlamadasAbierto({ estado: 'en_seguimiento' }), true);
});

test('el ciclo está cerrado si ya terminó o no hay fila', () => {
  assert.equal(cicloLlamadasAbierto({ estado: 'terminado' }), false);
  assert.equal(cicloLlamadasAbierto(null), false);
  assert.equal(cicloLlamadasAbierto(undefined), false);
});

test('el ciclo abierto solo cuenta si pertenece al lead abierto', () => {
  const ciclo = { lead_id: '111', estado: 'en_seguimiento' };
  assert.equal(cicloLlamadasAbierto(ciclo, '111'), true);
  assert.equal(cicloLlamadasAbierto(ciclo, 111), true);
  assert.equal(cicloLlamadasAbierto(ciclo, '222'), false);
});

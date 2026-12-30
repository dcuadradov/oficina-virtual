import assert from 'node:assert/strict';
import { test } from 'node:test';
import { comercialDeModo, fusionarColaModo } from './colaModo.js';

const d0 = (id, llegada) => ({
  card_id: id,
  esNuevo: true,
  ciclo: { llegada_at: llegada },
});
const ciclo = (id, dia, entrada) => ({
  card_id: id,
  esNuevo: false,
  ciclo: { dia_actual: dia, fecha_entrada: entrada },
});

test('un lead nuevo entra a la cola del modo sin mover al que se está llamando', () => {
  const cola = [
    d0('a', '2026-12-30T14:00:00Z'),
    d0('b', '2026-12-30T15:00:00Z'),
    ciclo('c', 1, '2026-12-29'),
  ];
  const fusion = fusionarColaModo(cola, 0, [d0('d', '2026-12-30T16:00:00Z')]);
  assert.deepEqual(fusion.map((fila) => fila.card_id), ['a', 'b', 'd', 'c']);
});

test('si ya van en el ciclo, el Día 0 que acaba de llegar queda antes de lo que falta', () => {
  const cola = [
    d0('a', '2026-12-30T14:00:00Z'),
    ciclo('c', 1, '2026-12-29'),
    ciclo('e', 2, '2026-12-28'),
  ];
  const fusion = fusionarColaModo(cola, 1, [d0('d', '2026-12-30T16:00:00Z')]);
  assert.deepEqual(fusion.map((fila) => fila.card_id), ['a', 'c', 'd', 'e']);
});

test('no duplica un lead que ya estaba en la cola', () => {
  const cola = [d0('a', '2026-12-30T14:00:00Z')];
  const fusion = fusionarColaModo(cola, 0, [d0('a', '2026-12-30T14:00:00Z')]);
  assert.equal(fusion, cola);
});

test('el modo respeta el comercial con el que se inició', () => {
  assert.equal(comercialDeModo({ comercialCola: 'ana@md', puedeVerTodos: true }), 'ana@md');
  assert.equal(comercialDeModo({ puedeVerTodos: false, userEmail: 'luis@md' }), 'luis@md');
  assert.equal(comercialDeModo({ puedeVerTodos: true, userEmail: 'admin@md' }), '');
});

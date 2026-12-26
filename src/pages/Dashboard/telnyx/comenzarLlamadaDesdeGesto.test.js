import assert from 'node:assert/strict';
import { test } from 'node:test';
import { comenzarLlamadaDesdeGesto } from './comenzarLlamadaDesdeGesto.js';

test('abre la ventanita en el mismo clic y después marca', () => {
  const orden = [];
  const ctx = {
    sacarVentana: (opts) => {
      orden.push(['pip', opts]);
    },
    llamar: (datos) => {
      orden.push(['llamar', datos]);
      return 'ok';
    },
  };
  const datos = { telefono: '+573001112233', nombre: 'Ana', cardId: 'abc' };

  const resultado = comenzarLlamadaDesdeGesto(ctx, datos);

  assert.equal(resultado, 'ok');
  assert.deepEqual(orden, [
    ['pip', { desdeGesto: true }],
    ['llamar', datos],
  ]);
});

test('si no hay contexto, no revienta', () => {
  assert.equal(comenzarLlamadaDesdeGesto(null, { telefono: '1' }), undefined);
});

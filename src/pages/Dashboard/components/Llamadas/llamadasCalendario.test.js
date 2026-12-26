import assert from 'node:assert/strict';
import { test } from 'node:test';
import { esDiaHabil, siguienteDiaHabil } from './llamadasVentanas.js';

const reglas = {
  diasLlamada: [1, 2, 3, 4, 5, 6],
};

test('el sábado es día hábil y el domingo no', () => {
  assert.equal(esDiaHabil('2026-12-26', reglas), true);
  assert.equal(esDiaHabil('2026-12-27', reglas), false);
});

test('un festivo de Colombia sí es día de llamada', () => {
  assert.equal(esDiaHabil('2026-12-25', reglas), true);
});

test('si el ciclo cae en domingo, pasa al lunes', () => {
  assert.equal(siguienteDiaHabil('2026-12-25', reglas), '2026-12-25');
  assert.equal(siguienteDiaHabil('2026-12-27', reglas), '2026-12-28');
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { etiquetaEstado, formatearDuracion, llamadaEnCurso } from './estadoLlamada.js';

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

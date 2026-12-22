import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aplicarBusquedaAQuery, digitosTelefono, esBusquedaSoloCortesia, filtroTextoLeads } from './busquedaLeads.js';
import { fijarLista } from '../../utils/fechaSeleccion.js';

test('un teléfono con espacios se busca por los dígitos pegados', () => {
  assert.equal(digitosTelefono('+57 317 358 8591'), '573173588591');
  const filtro = filtroTextoLeads('+57 317 358 8591');
  assert.match(filtro, /telefono\.ilike\.%573173588591%/);
  assert.match(filtro, /nombre\.ilike\.%\+57 317 358 8591%/);
});

test('el número ya pegado no duplica la cláusula', () => {
  const filtro = filtroTextoLeads('+573173588591');
  assert.equal(filtro.includes('573173588591%'), true);
  assert.equal((filtro.match(/telefono\.ilike/g) || []).length, 1);
});

test('un nombre no se trata como teléfono', () => {
  assert.equal(digitosTelefono('Ana María'), null);
  assert.equal(filtroTextoLeads('Ana').includes('telefono.ilike.%'), true);
  assert.equal(filtroTextoLeads('Ana').includes('%Ana%'), true);
});

test('la búsqueda de cortesía y el texto usan el mismo filtro en tabla, copia y totales', () => {
  assert.equal(esBusquedaSoloCortesia('Cortesía'), true);
  assert.equal(esBusquedaSoloCortesia('cortesia Ana'), false);

  const vacia = { eq() { throw new Error('no debía filtrar'); }, or() { throw new Error('no debía filtrar'); } };
  assert.equal(aplicarBusquedaAQuery(vacia, '   '), vacia);

  const cortesia = {
    eq(col, val) { this.llamada = ['eq', col, val]; return this; },
    or() { throw new Error('cortesía no usa or'); },
  };
  aplicarBusquedaAQuery(cortesia, 'Cortesía');
  assert.deepEqual(cortesia.llamada, ['eq', 'tiene_clase_de_cortesia', 'Si']);

  const texto = {
    eq() { throw new Error('un nombre no usa eq'); },
    or(expr) { this.llamada = ['or', expr]; return this; },
  };
  aplicarBusquedaAQuery(texto, 'David Cuadrado');
  assert.equal(texto.llamada[0], 'or');
  assert.equal(texto.llamada[1], filtroTextoLeads('David Cuadrado'));
});

test('Consultar guarda la lista completa, no un toggle', () => {
  assert.equal(fijarLista(null), null);
  assert.equal(fijarLista([]), null);
  assert.equal(fijarLista(['2026-06']), '2026-06');
  assert.deepEqual(fijarLista(['2026-06', '2026-08']), ['2026-06', '2026-08']);
});

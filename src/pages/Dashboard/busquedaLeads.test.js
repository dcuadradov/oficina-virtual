import assert from 'node:assert/strict';
import { test } from 'node:test';
import { digitosTelefono, filtroTextoLeads } from './busquedaLeads.js';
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

test('Consultar guarda la lista completa, no un toggle', () => {
  assert.equal(fijarLista(null), null);
  assert.equal(fijarLista([]), null);
  assert.equal(fijarLista(['2026-06']), '2026-06');
  assert.deepEqual(fijarLista(['2026-06', '2026-08']), ['2026-06', '2026-08']);
});

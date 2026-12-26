import assert from 'node:assert/strict';
import { test } from 'node:test';
import { armarFilasCola, estadoSiVentanaCerrada, filaVisible, historialDesdeContactos } from './colasLlamadas.js';

test('la cola de nuevos oculta a quien ya se marcó Ya intenté', () => {
  const filas = armarFilasCola({
    leads: [
      { card_id: 'a', nombre: 'Ana', telefono: '1', comercial_email: 'c@x' },
      { card_id: 'b', nombre: 'Luis', telefono: '2', comercial_email: 'c@x' },
    ],
    ciclos: [
      { lead_id: 'a', estado: 'nuevo', fecha_llegada: '2026-12-24', llegada_at: '2026-12-24T10:00:00Z' },
      { lead_id: 'b', estado: 'nuevo', fecha_llegada: '2026-12-24', llegada_at: '2026-12-24T11:00:00Z' },
    ],
    contactos: [
      { lead_id: 'a', fecha: '2026-12-24', ventana_id: 1, es_llegada: true, estado: 'pendiente', orden: 1 },
      { lead_id: 'b', fecha: '2026-12-24', ventana_id: 1, es_llegada: true, estado: 'pendiente', orden: 1 },
    ],
    nuevosDia: [
      { lead_id: 'a', ya_intentado: false },
      { lead_id: 'b', ya_intentado: true },
    ],
    cola: 'nuevos',
    fecha: '2026-12-24',
    ventanaId: 1,
  });
  assert.deepEqual(filas.map((fila) => fila.card_id), ['a']);
});

test('el filtro pendiente no incluye a quien falta el segundo intento', () => {
  const pendiente = { cola: 'nuevos', nombre: 'Ana', telefono: '+573001112233', estado: 'pendiente' };
  const segundo = { cola: 'nuevos', nombre: 'Luis', telefono: '+573004445566', estado: 'segundo' };
  assert.equal(filaVisible(pendiente, { cola: 'nuevos', busqueda: '', estadoFiltro: 'pendiente' }), true);
  assert.equal(filaVisible(segundo, { cola: 'nuevos', busqueda: '', estadoFiltro: 'pendiente' }), false);
  assert.equal(filaVisible(segundo, { cola: 'nuevos', busqueda: '', estadoFiltro: 'segundo' }), true);
});

test('el filtro pendientes muestra a quien todavía falta llamar', () => {
  const pendiente = { cola: 'regular', nombre: 'Ana', telefono: '+573001112233', estado: 'pendiente' };
  const segundo = { cola: 'regular', nombre: 'Luis', telefono: '+573004445566', estado: 'segundo' };
  const llamado = { cola: 'regular', nombre: 'Eva', telefono: '+573007778899', estado: 'llamado' };
  assert.equal(filaVisible(pendiente, { cola: 'regular', busqueda: '', estadoFiltro: 'pendientes' }), true);
  assert.equal(filaVisible(segundo, { cola: 'regular', busqueda: '', estadoFiltro: 'pendientes' }), true);
  assert.equal(filaVisible(llamado, { cola: 'regular', busqueda: '', estadoFiltro: 'pendientes' }), false);
});

test('si la jornada ya cerró, el pendiente queda como no se llamó', () => {
  assert.equal(estadoSiVentanaCerrada('pendiente', true), 'no_llamado');
  assert.equal(estadoSiVentanaCerrada('segundo', true), 'no_llamado');
  assert.equal(estadoSiVentanaCerrada('llamado', true), 'llamado');
  const filas = armarFilasCola({
    leads: [{ card_id: 'a', nombre: 'Ana', telefono: '1', comercial_email: 'c@x' }],
    ciclos: [{ lead_id: 'a', estado: 'nuevo', fecha_llegada: '2026-12-24', llegada_at: '2026-12-24T10:00:00Z' }],
    contactos: [{ lead_id: 'a', fecha: '2026-12-24', ventana_id: 1, es_llegada: true, estado: 'pendiente', orden: 1 }],
    nuevosDia: [{ lead_id: 'a', ya_intentado: false }],
    cola: 'nuevos',
    fecha: '2026-12-24',
    ventanaId: 1,
    ventanaCerrada: true,
  });
  assert.equal(filas[0].estado, 'no_llamado');
});

test('el historial pone Llegada antes de los días del ciclo', () => {
  const grupos = historialDesdeContactos([
    { es_llegada: true, dia: 0, orden: 1, fecha: '2026-12-23', estado: 'llamado' },
    { es_llegada: false, dia: 1, orden: 1, fecha: '2026-12-24', estado: 'pendiente' },
  ]);
  assert.equal(grupos[0].etiqueta, 'Llegada');
  assert.equal(grupos[1].etiqueta, 'Día 1');
});

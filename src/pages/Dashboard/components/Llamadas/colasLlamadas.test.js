import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  armarFilasCola,
  estadoSiVentanaCerrada,
  filaVisible,
  historialDesdeContactos,
} from './colasLlamadas.js';
import { fijarCatalogoVentanas, VENTANAS_SEMILLA } from './llamadasVentanas.js';

fijarCatalogoVentanas({ zona: 'America/Bogota', ventanas: VENTANAS_SEMILLA });

test('la cola pone primero a los del Día 0, del que llegó primero al que llegó después', () => {
  const filas = armarFilasCola({
    leads: [
      { card_id: 'n2', nombre: 'Luis', telefono: '2', comercial_email: 'c@x' },
      { card_id: 'n1', nombre: 'Ana', telefono: '1', comercial_email: 'c@x' },
      { card_id: 'r1', nombre: 'Eva', telefono: '3', comercial_email: 'c@x' },
    ],
    ciclos: [
      { lead_id: 'n2', estado: 'nuevo', fecha_llegada: '2026-12-24', llegada_at: '2026-12-24T15:00:00Z', comercial_email: 'c@x' },
      { lead_id: 'n1', estado: 'nuevo', fecha_llegada: '2026-12-24', llegada_at: '2026-12-24T14:00:00Z', comercial_email: 'c@x' },
      { lead_id: 'r1', estado: 'en_seguimiento', dia_actual: 1, fecha_entrada: '2026-12-24', comercial_email: 'c@x' },
    ],
    contactos: [
      { lead_id: 'n1', fecha: '2026-12-24', ventana_id: 1, es_llegada: true, estado: 'pendiente', orden: 1, intentos: 0 },
      { lead_id: 'n2', fecha: '2026-12-24', ventana_id: 1, es_llegada: true, estado: 'pendiente', orden: 1, intentos: 0 },
      { lead_id: 'r1', fecha: '2026-12-24', ventana_id: 1, es_llegada: false, estado: 'pendiente', orden: 1, intentos: 0 },
    ],
    fecha: '2026-12-24',
    ventanaId: 1,
  });
  assert.deepEqual(filas.map((fila) => fila.card_id), ['n1', 'n2', 'r1']);
});

test('el filtro pendiente no incluye a quien falta el segundo intento', () => {
  const pendiente = { nombre: 'Ana', telefono: '+573001112233', estado: 'pendiente' };
  const segundo = { nombre: 'Luis', telefono: '+573004445566', estado: 'segundo' };
  assert.equal(filaVisible(pendiente, { busqueda: '', estadoFiltro: 'pendiente' }), true);
  assert.equal(filaVisible(segundo, { busqueda: '', estadoFiltro: 'pendiente' }), false);
  assert.equal(filaVisible(segundo, { busqueda: '', estadoFiltro: 'segundo' }), true);
});

test('el filtro pendientes muestra a quien todavía falta llamar', () => {
  const pendiente = { nombre: 'Ana', telefono: '+573001112233', estado: 'pendiente' };
  const segundo = { nombre: 'Luis', telefono: '+573004445566', estado: 'segundo' };
  const llamado = { nombre: 'Eva', telefono: '+573007778899', estado: 'llamado' };
  assert.equal(filaVisible(pendiente, { busqueda: '', estadoFiltro: 'pendientes' }), true);
  assert.equal(filaVisible(segundo, { busqueda: '', estadoFiltro: 'pendientes' }), true);
  assert.equal(filaVisible(llamado, { busqueda: '', estadoFiltro: 'pendientes' }), false);
});

test('si la jornada ya cerró, el pendiente queda como no se llamó', () => {
  assert.equal(estadoSiVentanaCerrada('pendiente', true), 'no_llamado');
  assert.equal(estadoSiVentanaCerrada('segundo', true), 'no_llamado');
  assert.equal(estadoSiVentanaCerrada('llamado', true), 'llamado');
});

test('el Día 0 de quien llegó de noche queda Fuera de jornada si no se llamó', () => {
  const ciclo = { llegada_at: '2026-12-24T01:30:00Z', estado: 'nuevo' };
  const contacto = { es_llegada: true, intentos: 0, estado: 'pendiente' };
  assert.equal(
    estadoSiVentanaCerrada('pendiente', true, { ciclo, contacto, zona: 'America/Bogota' }),
    'fuera_de_jornada',
  );
  assert.equal(
    estadoSiVentanaCerrada('pendiente', true, {
      ciclo: { llegada_at: '2026-12-24T22:00:00Z' },
      contacto,
      zona: 'America/Bogota',
    }),
    'no_llamado',
  );
  assert.equal(
    estadoSiVentanaCerrada('segundo', true, {
      ciclo,
      contacto: { es_llegada: true, intentos: 1 },
      zona: 'America/Bogota',
    }),
    'no_llamado',
  );
});

test('el historial pone Día 0 antes de los días del ciclo', () => {
  const grupos = historialDesdeContactos([
    { es_llegada: true, dia: 0, orden: 1, fecha: '2026-12-23', estado: 'llamado' },
    { es_llegada: false, dia: 1, orden: 1, fecha: '2026-12-24', estado: 'pendiente' },
  ]);
  assert.equal(grupos[0].etiqueta, 'Día 0');
  assert.equal(grupos[1].etiqueta, 'Día 1');
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  faltaContactarLista,
  aplicarCambioLista,
  aplicarFilaLista,
  estadoTrasIntentoLista,
  filaListaVisible,
  filaListaParaModo,
  leadTieneTelefono,
  leadEnCicloAbierto,
  excluirLeadsEnCiclo,
  listaTerminada,
  ordenarLeadsLista,
  listaActivaDe,
  colaLeadsVisible,
  puedeCrearLista,
  puedeVolverALlamar,
  resumenFiltrosLista,
  resumenLista,
  filtrosListaVacios,
} from './listasLlamadas.js';

test('solo entra a la lista quien tiene teléfono', () => {
  assert.equal(leadTieneTelefono({ telefono: '+573001112233' }), true);
  assert.equal(leadTieneTelefono({ telefono: '  ' }), false);
  assert.equal(leadTieneTelefono({}), false);
});

test('la lista personalizada deja fuera a quien sigue en el ciclo', () => {
  assert.equal(leadEnCicloAbierto({ estado: 'nuevo' }), true);
  assert.equal(leadEnCicloAbierto({ estado: 'en_seguimiento' }), true);
  assert.equal(leadEnCicloAbierto({ estado: 'terminado' }), false);
  assert.equal(leadEnCicloAbierto(null), false);
  assert.deepEqual(
    excluirLeadsEnCiclo(
      [{ card_id: 'a' }, { card_id: 'b' }, { card_id: 'c' }],
      new Set(['b']),
    ).map((lead) => lead.card_id),
    ['a', 'c'],
  );
});

test('la lista se ordena por fecha de entrada, del más antiguo al más reciente', () => {
  const orden = ordenarLeadsLista([
    { card_id: 'b', created_at: '2026-12-20T10:00:00Z' },
    { card_id: 'a', created_at: '2026-12-19T10:00:00Z' },
  ]);
  assert.deepEqual(orden.map((lead) => lead.card_id), ['a', 'b']);
});

test('la lista termina cuando nadie queda pendiente ni en segundo intento', () => {
  assert.equal(faltaContactarLista({ estado: 'pendiente' }), true);
  assert.equal(faltaContactarLista({ estado: 'segundo' }), true);
  assert.equal(listaTerminada([{ estado: 'llamado' }, { estado: 'contesto' }]), true);
  assert.equal(listaTerminada([{ estado: 'llamado' }, { estado: 'segundo' }]), false);
  assert.deepEqual(resumenLista([
    { estado: 'pendiente' },
    { estado: 'llamado' },
    { estado: 'segundo' },
  ]), { total: 3, faltan: 2, hechos: 1 });
});

test('Crear lista vuelve cuando no hay lista activa, y Volver a llamar espera a que termine la actual', () => {
  assert.equal(puedeCrearLista({ listaActiva: null }), true);
  assert.equal(puedeCrearLista({ listaActiva: { id: 1 } }), false);
  assert.equal(puedeVolverALlamar({ lista: { estado: 'terminada' }, listaActiva: null }), true);
  assert.equal(puedeVolverALlamar({ lista: { estado: 'terminada' }, listaActiva: { id: 2 } }), false);
  assert.equal(puedeVolverALlamar({ lista: { estado: 'activa' }, listaActiva: null }), false);
});

test('el modo de la lista retoma en el segundo intento si ya hubo uno', () => {
  const fila = filaListaParaModo({
    lead_id: 'c1',
    estado: 'segundo',
    intentos: 1,
    comentario_id: '99',
    lead: { card_id: 'c1', nombre: 'Ana', telefono: '+57300' },
  });
  assert.equal(fila.contacto.intentos, 1);
  assert.equal(fila.estado, 'segundo');
});

test('la lista activa se elige por comercial o por el usuario', () => {
  const listas = [
    { id: 1, estado: 'terminada', creado_por: 'ana@md' },
    { id: 2, estado: 'activa', creado_por: 'ana@md' },
    { id: 3, estado: 'activa', creado_por: 'luis@md' },
  ];
  assert.equal(listaActivaDe(listas, { userEmail: 'ana@md' }).id, 2);
  assert.equal(listaActivaDe(listas, { puedeVerTodos: true, comercial: 'luis@md', userEmail: 'admin@md' }).id, 3);
});

test('el resumen de filtros nombra lo que se usó al generar', () => {
  assert.equal(resumenFiltrosLista({}), 'Todos los leads con teléfono fuera del ciclo');
  assert.match(resumenFiltrosLista({ tags: ['Hot'], filtroHot: true }), /Tags: Hot/);
  assert.match(resumenFiltrosLista({ selectedMes: '2026-12' }), /Diciembre 2026/);
});

test('el intento de la lista cambia a segundo y luego sale de pendientes', () => {
  const filas = [
    { lead_id: 'a', estado: 'pendiente', intentos: 0, lead: { nombre: 'Ana', telefono: '+57300' } },
    { lead_id: 'b', estado: 'pendiente', intentos: 0, lead: { nombre: 'Luis', telefono: '+57301' } },
  ];
  const primero = aplicarCambioLista(filas, { leadId: 'a', resultado: 'lnc' });
  assert.deepEqual(estadoTrasIntentoLista({ estado: 'pendiente', intentos: 0, resultado: 'lnc' }), {
    estado: 'segundo',
    intentos: 1,
  });
  assert.equal(primero.find((fila) => fila.lead_id === 'a').estado, 'segundo');
  assert.equal(filaListaVisible(primero[0], { estadoFiltro: 'pendientes', coincideBusqueda: () => true }), true);
  const segundo = aplicarCambioLista(primero, { leadId: 'a', resultado: 'lnc' });
  assert.equal(segundo.find((fila) => fila.lead_id === 'a').estado, 'llamado');
  assert.equal(filaListaVisible(segundo[0], { estadoFiltro: 'pendientes', coincideBusqueda: () => true }), false);
  const confirmo = aplicarFilaLista(segundo, { lead_id: 'a', estado: 'llamado', intentos: 2 });
  assert.equal(confirmo.find((fila) => fila.lead_id === 'a').intentos, 2);
  assert.equal(filaListaVisible(filas[1], { busqueda: 'luis', estadoFiltro: 'pendientes', coincideBusqueda: (fila, texto) => String(fila.nombre).toLowerCase().includes(texto) }), true);
});

test('al elegir una tarjeta se listan solo los leads de esa cola', () => {
  assert.equal(colaLeadsVisible('regular', { id: 1 }), 'regular');
  assert.equal(colaLeadsVisible('lista', { id: 1 }), 'lista');
  assert.equal(colaLeadsVisible('lista', null), 'regular');
});

test('cada apertura del modal arranca con filtros vacíos e independientes', () => {
  const a = filtrosListaVacios();
  const b = filtrosListaVacios();
  a.tags.push('Hot');
  assert.deepEqual(b.tags, []);
  assert.equal(b.comercial, '');
  assert.equal(b.selectedMes, null);
});

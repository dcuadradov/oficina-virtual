import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aInstante, BOTONES_LISTA, filtrarLista, prepararLead } from './filtrosLista.js';
import { filtrosListaVacios } from './listasLlamadas.js';

const AHORA = Date.parse('2026-12-29T15:00:00Z');
const filtros = (cambio = {}) => ({ ...filtrosListaVacios('ana@md'), ...cambio });
const lead = (card_id, extra = {}) => prepararLead({
  card_id, telefono: '+57300', created_at: '2026-12-10T15:00:00+00:00', etapa_funnel: 'Lead', ...extra,
});
const ids = (resultado) => resultado.leads.map((fila) => fila.card_id);
const pares = (opciones) => opciones.map(({ value, count }) => `${value} ${count}`);
const boton = (resultado, texto) => resultado.botones[BOTONES_LISTA.findIndex((item) => item.texto === texto)];

const LEADS = [
  lead('a', { pais: 'Colombia', label: 'Beca', is_hot: true }),
  lead('b', { pais: 'Colombia', label: 'VIP' }),
  lead('c', { pais: 'México', label: 'Beca' }),
  lead('d', { pais: 'Perú', label: null }),
];

test('sin filtros salen todas las opciones, de mayor a menor', () => {
  const resultado = filtrarLista(LEADS, filtros(), { ahora: AHORA });
  assert.deepEqual(ids(resultado), ['a', 'b', 'c', 'd']);
  assert.deepEqual(pares(resultado.opciones.paises), ['Colombia 2', 'México 1', 'Perú 1']);
  assert.deepEqual(pares(resultado.opciones.tags), ['Beca 2', 'VIP 1']);
  assert.equal(boton(resultado, 'Hot'), 1);
});

test('un filtro recorta los demás menús, pero no el suyo', () => {
  const resultado = filtrarLista(LEADS, filtros({ tags: ['Beca'] }), { ahora: AHORA });
  assert.deepEqual(ids(resultado), ['a', 'c']);
  assert.deepEqual(pares(resultado.opciones.paises), ['Colombia 1', 'México 1']);
  assert.deepEqual(pares(resultado.opciones.tags), ['Beca 2', 'VIP 1']);
});

test('se pueden marcar varias opciones de un mismo menú', () => {
  const resultado = filtrarLista(LEADS, filtros({ paises: ['México', 'Perú'] }), { ahora: AHORA });
  assert.deepEqual(ids(resultado), ['c', 'd']);
});

test('lo elegido no desaparece aunque quede en cero', () => {
  const resultado = filtrarLista(LEADS, filtros({ tags: ['VIP'], paises: ['Perú'] }), { ahora: AHORA });
  assert.deepEqual(ids(resultado), []);
  assert.deepEqual(pares(resultado.opciones.paises), ['Colombia 1', 'Perú 0']);
});

test('la cantidad de cada opción es la que queda al elegirla', () => {
  const base = filtros({ filtroHot: null, tags: ['Beca'] });
  const { opciones } = filtrarLista(LEADS, base, { ahora: AHORA });
  for (const { value, count } of opciones.paises) {
    assert.equal(filtrarLista(LEADS, { ...base, paises: [value] }, { ahora: AHORA }).leads.length, count, value);
  }
});

test('WhatsApp, Emdi y Gestión WA cuentan igual que en Gestión', () => {
  const emdi = { fase_id_pipefy: '340832804' };
  const resultado = filtrarLista([
    lead('abierto', { timestamp_ultimo_mensaje_whatsapp: '2026-12-29T10:00:00+00:00', gestion_whatsapp_personal: true }),
    lead('vencido', { timestamp_ultimo_mensaje_whatsapp: '2026-12-20T10:00:00+00:00', gestion_whatsapp_personal: false }),
    lead('emdi-on', { ...emdi, fecha_recordatorio_automatico: '2026-12-30T10:00:00+00:00' }),
    lead('emdi-off', emdi),
  ], filtros(), { ahora: AHORA });
  assert.deepEqual(resultado.botones, [0, 1, 3, 1, 1, 3, 1]);
});

test('los meses se cuentan por creación y se pueden sumar', () => {
  const mes = (valor, inicio, fin) => ({ valor, rangos: [{ fechaInicio: `${inicio} 05:00:00+00`, fechaFin: `${fin} 05:00:00+00` }] });
  const nov = mes('2026-11', '2026-11-01', '2026-12-01');
  const dic = mes('2026-12', '2026-12-01', '2027-01-01');
  const leads = [
    lead('nov', { created_at: '2026-11-15T12:00:00+00:00' }),
    lead('dic', { created_at: '2026-12-15T12:00:00+00:00' }),
    lead('oct', { created_at: '2026-10-15T12:00:00+00:00' }),
  ];
  const opcionesFecha = [nov, dic];
  const uno = filtrarLista(leads, filtros(), { rangos: nov.rangos, opcionesFecha, ahora: AHORA });
  assert.deepEqual(ids(uno), ['nov']);
  assert.deepEqual([...uno.fechas], [['2026-11', 1], ['2026-12', 1]]);
  const dos = filtrarLista(leads, filtros(), { rangos: [...nov.rangos, ...dic.rangos], opcionesFecha, ahora: AHORA });
  assert.deepEqual(ids(dos), ['nov', 'dic']);
});

test('por actualización, la matrícula usa el historial y los meses no llevan cantidad', () => {
  const rangos = [{ fechaInicio: '2026-12-01 05:00:00+00', fechaFin: '2027-01-01 05:00:00+00' }];
  const enRango = { updated_at: '2026-12-15T12:00:00+00:00' };
  const resultado = filtrarLista([
    lead('lead', enRango),
    lead('matricula-del-mes', { etapa_funnel: 'Matrícula', updated_at: '2026-08-01T12:00:00+00:00' }),
    lead('matricula-vieja', { etapa_funnel: 'Matrícula', ...enRango }),
    lead('sin-etapa', { etapa_funnel: null, ...enRango }),
  ], filtros({ dateFilterField: 'updated_at' }), {
    rangos, idsMatricula: new Set(['matricula-del-mes']), ahora: AHORA,
  });
  assert.deepEqual(ids(resultado), ['lead', 'matricula-del-mes']);
  assert.equal(resultado.fechas, null);
});

test('aInstante entiende los formatos de la base y de los rangos', () => {
  const esperado = Date.UTC(2026, 7, 1, 5);
  for (const texto of ['2026-08-01 05:00:00+00', '2026-08-01T05:00:00+00:00', '2026-08-01T05:00:00', '2026-08-01T00:00:00-05:00']) {
    assert.equal(aInstante(texto), esperado, texto);
  }
  assert.equal(aInstante('2026-08-01'), Date.UTC(2026, 7, 1));
  assert.equal(Number.isNaN(aInstante(null)), true);
});

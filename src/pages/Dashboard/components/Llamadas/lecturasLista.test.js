import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  enTandas,
  idsEnCicloAbierto,
  leadsDeComercial,
  leerTodo,
} from './lecturasLista.js';

const TOPE = 1000;

// Cliente de mentira que, como Supabase, nunca entrega más de 1000 filas.
function clienteFalso(tablas, { fallas = [] } = {}) {
  const pedidos = [];
  return {
    pedidos,
    from(tabla) {
      let filas = [...(tablas[tabla] || [])];
      let conteo = false;
      let desde = 0;
      let hasta = TOPE - 1;
      const consulta = {
        select(_columnas, opciones) {
          conteo = opciones?.count === 'exact';
          return consulta;
        },
        eq(campo, valor) { filas = filas.filter((fila) => fila[campo] === valor); return consulta; },
        neq(campo, valor) { filas = filas.filter((fila) => fila[campo] !== valor); return consulta; },
        or() { return consulta; },
        order() { return consulta; },
        range(a, b) { desde = a; hasta = b; return consulta; },
        then(ok, mal) {
          pedidos.push(tabla);
          const error = fallas.shift() || null;
          return Promise.resolve(error
            ? { data: null, error, count: null }
            : {
              data: filas.slice(desde, Math.min(hasta + 1, desde + TOPE)),
              error: null,
              count: conteo ? filas.length : null,
            }).then(ok, mal);
        },
      };
      return consulta;
    },
  };
}

const serie = (total, armar) => Array.from({ length: total }, (_, i) => armar(i));

test('leerTodo trae todas las filas aunque pasen de 1000', async () => {
  const supabase = clienteFalso({ leads: serie(2350, (i) => ({ card_id: i })) });
  const filas = await leerTodo((opciones) => supabase.from('leads').select('card_id', opciones));
  assert.equal(filas.length, 2350);
  assert.equal(new Set(filas.map((fila) => fila.card_id)).size, 2350);
  assert.equal(supabase.pedidos.length, 3);
});

test('leerTodo hace una sola petición si todo cabe en la primera página', async () => {
  for (const total of [0, 40, 1000]) {
    const supabase = clienteFalso({ leads: serie(total, (i) => ({ card_id: i })) });
    const filas = await leerTodo((opciones) => supabase.from('leads').select('card_id', opciones));
    assert.equal(filas.length, total);
    assert.equal(supabase.pedidos.length, 1);
  }
});

test('enTandas respeta el orden y el máximo a la vez', async () => {
  let activas = 0;
  let pico = 0;
  const salida = await enTandas([1, 2, 3, 4, 5], async (n) => {
    activas += 1;
    pico = Math.max(pico, activas);
    await new Promise((listo) => { setTimeout(listo, 6 - n); });
    activas -= 1;
    return n * 10;
  }, 2);
  assert.deepEqual(salida, [10, 20, 30, 40, 50]);
  assert.equal(pico, 2);
});

test('el ciclo se lee una vez por apertura del modal', async () => {
  const supabase = clienteFalso({
    llamadas_ciclo: [{ lead_id: 'a', estado: 'nuevo' }, { lead_id: 'b', estado: 'terminado' }],
  });
  const memoria = new Map();
  assert.deepEqual([...await idsEnCicloAbierto(supabase, memoria)], ['a']);
  await idsEnCicloAbierto(supabase, memoria);
  assert.equal(supabase.pedidos.length, 1);

  await idsEnCicloAbierto(supabase, new Map());
  assert.equal(supabase.pedidos.length, 2);
});

test('si una lectura falla, la siguiente vez se vuelve a intentar', async () => {
  const supabase = clienteFalso(
    { llamadas_ciclo: [{ lead_id: 'a', estado: 'nuevo' }] },
    { fallas: [{ message: 'sin red' }] },
  );
  const memoria = new Map();
  await assert.rejects(idsEnCicloAbierto(supabase, memoria));
  assert.deepEqual([...await idsEnCicloAbierto(supabase, memoria)], ['a']);
});

test('del comercial entran sus leads con teléfono y fuera del ciclo, del más antiguo al más reciente', async () => {
  const lead = (card_id, created_at, extra = {}) => ({
    card_id, created_at, telefono: '+57300', comercial_email: 'ana@md', ...extra,
  });
  const supabase = clienteFalso({
    leads: [
      lead('nuevo', '2026-12-20T10:00:00Z'),
      lead('viejo', '2026-12-01T10:00:00Z'),
      lead('sin-telefono', '2026-12-01T10:00:00Z', { telefono: ' ' }),
      lead('en-ciclo', '2026-12-01T10:00:00Z'),
      lead('de-luis', '2026-12-01T10:00:00Z', { comercial_email: 'luis@md' }),
    ],
    llamadas_ciclo: [{ lead_id: 'en-ciclo', estado: 'en_seguimiento' }],
  });
  const memoria = new Map();
  const leads = await leadsDeComercial(supabase, 'ana@md', memoria);
  assert.deepEqual(leads.map((fila) => fila.card_id), ['viejo', 'nuevo']);

  // Volver al mismo comercial no pide nada; otro comercial pide solo sus leads.
  const antes = supabase.pedidos.length;
  await leadsDeComercial(supabase, 'ana@md', memoria);
  assert.equal(supabase.pedidos.length, antes);
  await leadsDeComercial(supabase, 'luis@md', memoria);
  assert.deepEqual(supabase.pedidos.slice(antes), ['leads']);
});

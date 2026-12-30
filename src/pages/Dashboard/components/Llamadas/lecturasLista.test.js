import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  crearMemoriaLista,
  enTandas,
  idsEnCicloAbierto,
  idsPorCategoria,
  leadsSinSeguimiento,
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
      const pedido = { tabla, ids: null };
      const consulta = {
        select(_columnas, opciones) {
          conteo = opciones?.count === 'exact';
          return consulta;
        },
        eq(campo, valor) { filas = filas.filter((fila) => fila[campo] === valor); return consulta; },
        neq(campo, valor) { filas = filas.filter((fila) => fila[campo] !== valor); return consulta; },
        in(campo, valores) {
          pedido.ids = valores;
          filas = filas.filter((fila) => valores.includes(fila[campo]));
          return consulta;
        },
        order() { return consulta; },
        limit(n) { hasta = n - 1; return consulta; },
        range(a, b) { desde = a; hasta = b; return consulta; },
        abortSignal() { return consulta; },
        then(ok, mal) {
          pedidos.push(pedido);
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

test('la categoría encuentra leads más allá de los primeros 1000 comentarios', async () => {
  const supabase = clienteFalso({
    comentarios: serie(1500, (i) => ({ id: i, lead_id: `l${i}`, categoria: 'Rezagado' })),
  });
  const ids = await idsPorCategoria(supabase, 'Rezagado', crearMemoriaLista());
  assert.equal(ids.size, 1500);
  assert.equal(ids.has('l1499'), true);
});

test('el ciclo y la categoría se leen una vez por apertura del modal', async () => {
  const supabase = clienteFalso({
    llamadas_ciclo: [{ lead_id: 'a', estado: 'nuevo' }, { lead_id: 'b', estado: 'terminado' }],
    comentarios: [{ id: 1, lead_id: 'a', categoria: 'X' }, { id: 2, lead_id: 'b', categoria: 'Y' }],
  });
  const memoria = crearMemoriaLista();
  assert.deepEqual([...await idsEnCicloAbierto(supabase, memoria)], ['a']);
  await idsEnCicloAbierto(supabase, memoria);
  assert.deepEqual([...await idsPorCategoria(supabase, 'X', memoria)], ['a']);
  assert.deepEqual([...await idsPorCategoria(supabase, 'Y', memoria)], ['b']);
  await idsPorCategoria(supabase, 'X', memoria);
  assert.equal(supabase.pedidos.length, 3);

  await idsEnCicloAbierto(supabase, crearMemoriaLista());
  assert.equal(supabase.pedidos.length, 4);
});

test('si una lectura falla, el siguiente filtro la vuelve a intentar', async () => {
  const supabase = clienteFalso(
    { llamadas_ciclo: [{ lead_id: 'a', estado: 'nuevo' }] },
    { fallas: [{ message: 'sin red' }] },
  );
  const memoria = crearMemoriaLista();
  await assert.rejects(idsEnCicloAbierto(supabase, memoria));
  assert.deepEqual([...await idsEnCicloAbierto(supabase, memoria)], ['a']);
});

test('sin seguimiento pregunta solo por esos leads y no repite los que ya sabe', async () => {
  const supabase = clienteFalso({
    comentarios: [{ id: 1, lead_id: 'l1' }, { id: 2, lead_id: 'l1' }, { id: 3, lead_id: 'otro' }],
  });
  const memoria = crearMemoriaLista();
  const leads = serie(150, (i) => ({ card_id: `l${i}` }));
  const sin = await leadsSinSeguimiento(supabase, leads, { memoria });
  assert.equal(sin.length, 149);
  assert.equal(sin.some((lead) => lead.card_id === 'l1'), false);
  assert.deepEqual(supabase.pedidos.map((pedido) => pedido.ids.length), [100, 50]);

  const otra = await leadsSinSeguimiento(supabase, [...leads.slice(0, 3), { card_id: 'nuevo' }], { memoria });
  assert.deepEqual(otra.map((lead) => lead.card_id), ['l0', 'l2', 'nuevo']);
  assert.deepEqual(supabase.pedidos.at(-1).ids, ['nuevo']);
});

test('un lead con miles de comentarios no esconde a los demás del lote', async () => {
  const supabase = clienteFalso({
    comentarios: [
      ...serie(2500, (i) => ({ id: i, lead_id: 'a' })),
      { id: 9000, lead_id: 'b' },
    ],
  });
  const sin = await leadsSinSeguimiento(
    supabase,
    [{ card_id: 'a' }, { card_id: 'b' }, { card_id: 'c' }],
    { memoria: crearMemoriaLista() },
  );
  assert.deepEqual(sin.map((lead) => lead.card_id), ['c']);
});

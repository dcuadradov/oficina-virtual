import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  asuntoCorreoParaGuardar,
  asuntosUnicos,
  comentariosDeCorreo,
  correosParaPortapapeles,
  leadsQueYaRecibieron,
  partirLeadsPorAsunto,
  textoAvisoCorreoExistente,
  textoCorreoEnviado,
  textoCorreoVisible,
} from './correoSeguimiento.js';

test('el texto del seguimiento lleva el asunto', () => {
  assert.equal(
    textoCorreoEnviado('  Promo diciembre  '),
    'Se envió correo con el asunto "Promo diciembre"',
  );
  assert.equal(
    textoCorreoVisible('Se envió correo con asunto Promo diciembre'),
    'Se envió correo con el asunto "Promo diciembre"',
  );
  assert.equal(
    textoCorreoVisible('Se envió correo con el asunto "Promo diciembre"'),
    'Se envió correo con el asunto "Promo diciembre"',
  );
  assert.equal(textoCorreoVisible('Llamar mañana'), 'Llamar mañana');
  assert.equal(asuntoCorreoParaGuardar('CE.', '  Promo diciembre  '), 'Promo diciembre');
  assert.equal(asuntoCorreoParaGuardar(null, 'Promo'), null);
  assert.equal(asuntoCorreoParaGuardar('CE.', '   '), null);
});

test('los asuntos no se repiten aunque cambie la mayúscula', () => {
  assert.deepEqual(
    asuntosUnicos(['Promo', 'promo', ' Otro ', '', null]),
    ['Promo', 'Otro'],
  );
});

test('un lead que ya tiene ese asunto no vuelve a entrar', () => {
  const ids = leadsQueYaRecibieron([
    { lead_id: 'a', correo: 'CE.', asunto_correo: 'Promo', texto: 'otro detalle' },
    { lead_id: 'b', correo: 'CE.', asunto_correo: 'Otro', texto: 'Se envió correo con asunto Promo' },
    { lead_id: 'c', correo: null, asunto_correo: 'Promo', texto: 'Se envió correo con asunto Promo' },
    { lead_id: 'd', correo: 'CE.', asunto_correo: null, texto: 'Se envió correo con asunto Promo' },
  ], 'promo');
  assert.deepEqual([...ids], ['a']);

  const { pendientes, repetidos } = partirLeadsPorAsunto([
    { card_id: 'a', email: 'a@mdenglish.us' },
    { card_id: 'b', email: 'b@mdenglish.us' },
    { card_id: 'd', email: 'notiene@mail.com' },
  ], ids);
  assert.deepEqual(pendientes.map((l) => l.card_id), ['b']);
  assert.deepEqual(repetidos.map((l) => l.card_id), ['a']);
  assert.equal(correosParaPortapapeles(pendientes), 'b@mdenglish.us');
});

test('el aviso de asunto ya enviado habla de Generar seguimiento y separa correos de leads', () => {
  assert.equal(
    textoAvisoCorreoExistente({
      totalFiltrados: 41,
      leadsConCorreo: 41,
      repetidos: 8,
      pendientes: 33,
      correosPendientes: 11,
    }),
    'Tu búsqueda filtró 41 leads, pero hay 8 a los que ya les enviaste este correo. Entonces, al seleccionar "Generar seguimiento", los vamos a excluir para que no se los envíes nuevamente. Es decir que se copiarán 11 correos únicos y se creará el seguimiento en 33 leads.',
  );
  assert.equal(
    textoAvisoCorreoExistente({
      totalFiltrados: 50,
      leadsConCorreo: 41,
      repetidos: 8,
      pendientes: 33,
      correosPendientes: 11,
    }),
    'Tu búsqueda filtró 50 leads. 41 tienen correo, pero hay 8 a los que ya les enviaste este correo. Entonces, al seleccionar "Generar seguimiento", los vamos a excluir para que no se los envíes nuevamente. Es decir que se copiarán 11 correos únicos y se creará el seguimiento en 33 leads.',
  );
  assert.equal(
    textoAvisoCorreoExistente({
      totalFiltrados: 2,
      leadsConCorreo: 2,
      repetidos: 1,
      pendientes: 1,
      correosPendientes: 1,
    }),
    'Tu búsqueda filtró 2 leads, pero hay 1 al que ya le enviaste este correo. Entonces, al seleccionar "Generar seguimiento", lo vamos a excluir para que no se lo envíes nuevamente. Es decir que se copiará el correo y se creará el seguimiento en 1 lead.',
  );
  assert.equal(
    textoAvisoCorreoExistente({
      totalFiltrados: 8,
      leadsConCorreo: 8,
      repetidos: 8,
      pendientes: 0,
      correosPendientes: 0,
    }),
    'Tu búsqueda filtró 8 leads, pero hay 8 a los que ya les enviaste este correo. Todos los leads con correo de este filtro ya lo recibieron.',
  );
});

test('el comentario de cada lead pendiente queda en CE. con el asunto aparte', () => {
  const filas = comentariosDeCorreo(
    [{ card_id: 'b', email: 'b@mdenglish.us', fase: 'Pitch', etapa_funnel: 'Pitch' }],
    'Promo',
    'ana@mdenglish.us',
  );
  assert.equal(filas.length, 1);
  assert.equal(filas[0].correo, 'CE.');
  assert.equal(filas[0].asunto_correo, 'Promo');
  assert.equal(filas[0].texto, 'Se envió correo con el asunto "Promo"');
  assert.equal(filas[0].lead_id, 'b');
  assert.equal(filas[0].llamada, null);
});

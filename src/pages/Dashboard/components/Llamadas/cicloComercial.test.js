import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cicloAplicaAUsuario, comercialEnListaCiclo } from './cicloComercial.js';

test('con el ciclo apagado nadie entra', () => {
  assert.equal(cicloAplicaAUsuario({ activo: false, comerciales: [] }, 'kgaleano@mdenglish.us'), false);
});

test('si la lista está vacía el ciclo aplica a todo el equipo', () => {
  assert.equal(cicloAplicaAUsuario({ activo: true, comerciales: [] }, 'dcuadrado@mdenglish.us'), true);
});

test('si hay lista solo entran esas comerciales y quien ve todos', () => {
  const config = {
    activo: true,
    comerciales: [
      'rosnely.navaja@mdenglish.us',
      'kgaleano@mdenglish.us',
      'linasalguedo@mdenglish.us',
      'ventas@mdenglish.us',
    ],
  };
  assert.equal(cicloAplicaAUsuario(config, 'kgaleano@mdenglish.us'), true);
  assert.equal(cicloAplicaAUsuario(config, 'VENTAS@mdenglish.us'), true);
  assert.equal(cicloAplicaAUsuario(config, 'dcuadrado@mdenglish.us'), false);
  assert.equal(cicloAplicaAUsuario(config, 'dcuadrado@mdenglish.us', true), true);
  assert.equal(cicloAplicaAUsuario(config, 'ntello.director@mdenglish.us'), false);
  assert.equal(comercialEnListaCiclo(config, 'linasalguedo@mdenglish.us'), true);
  assert.equal(comercialEnListaCiclo(config, 'admon@mdenglish.us'), false);
});

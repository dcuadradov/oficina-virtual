import assert from 'node:assert/strict';
import { test } from 'node:test';
import { copiarEstilos } from './estilosPip.js';

function crearDoc() {
  const nodos = [];
  return {
    head: {
      appendChild(node) {
        nodos.push(node);
      },
    },
    createElement(tag) {
      return { tag, rel: '', href: '', textContent: '' };
    },
    documentElement: { className: '' },
    body: { className: '' },
    nodos,
  };
}

test('copia reglas CSS cuando se pueden leer', () => {
  const origen = crearDoc();
  origen.styleSheets = [{ cssRules: [{ cssText: '.a{color:red}' }] }];
  origen.documentElement.className = 'tema';
  origen.body.className = 'fondo';
  const destino = crearDoc();

  copiarEstilos(origen, destino);

  assert.equal(destino.nodos.length, 1);
  assert.equal(destino.nodos[0].tag, 'style');
  assert.equal(destino.nodos[0].textContent, '.a{color:red}');
  assert.equal(destino.documentElement.className, 'tema');
  assert.equal(destino.body.className, 'fondo');
});

test('si la hoja es de otro origen, vuelve a enlazarla', () => {
  const origen = crearDoc();
  origen.styleSheets = [{
    get cssRules() {
      throw new Error('cssRules');
    },
    ownerNode: { href: 'https://oficina.example/app.css' },
  }];
  const destino = crearDoc();

  copiarEstilos(origen, destino);

  assert.equal(destino.nodos.length, 1);
  assert.equal(destino.nodos[0].tag, 'link');
  assert.equal(destino.nodos[0].href, 'https://oficina.example/app.css');
});

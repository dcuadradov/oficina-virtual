import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  abrirVentanaPip,
  ajustarVentanaPipAlContenido,
  TAMANO_PIP_CLASIFICADO,
  TAMANO_PIP_LLAMADA,
} from './pipLlamada.js';

function instalarPip({ innerWidth = 296, innerHeight = 131, card } = {}) {
  const pedidos = [];
  let raiz = null;
  const pipWindow = {
    innerWidth,
    innerHeight,
    outerWidth: innerWidth,
    outerHeight: innerHeight + 32,
    document: {
      title: '',
      documentElement: { style: {}, className: '' },
      body: {
        style: {},
        className: '',
        appendChild(node) {
          raiz = node;
        },
      },
      head: { appendChild() {} },
      createElement() {
        return { id: '', style: {}, firstElementChild: card || null };
      },
      getElementById() {
        return raiz;
      },
      styleSheets: [],
    },
    resizeTo(width, height) {
      pipWindow.resized = { width, height };
    },
    close() {},
  };

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      isSecureContext: true,
      documentPictureInPicture: {
        window: null,
        async requestWindow(opts) {
          pedidos.push(opts);
          this.window = pipWindow;
          return pipWindow;
        },
      },
    },
  });

  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      styleSheets: [],
      documentElement: { className: '' },
      body: { className: '' },
    },
  });

  return { pedidos, pipWindow };
}

test('la ventanita normal abre del tamaño de la tarjeta compacta', async () => {
  const { pedidos } = instalarPip();

  await abrirVentanaPip();

  assert.deepEqual(pedidos[0], {
    width: TAMANO_PIP_LLAMADA.width,
    height: TAMANO_PIP_LLAMADA.height,
    preferInitialWindowPlacement: true,
    disallowReturnToOpener: true,
  });
  assert.equal(TAMANO_PIP_LLAMADA.width, 296);
  assert.equal(TAMANO_PIP_LLAMADA.height, 131);
});

test('la ventanita del ciclo abre del tamaño de la tarjeta completa', async () => {
  const { pedidos } = instalarPip({
    innerWidth: TAMANO_PIP_CLASIFICADO.width,
    innerHeight: TAMANO_PIP_CLASIFICADO.height,
  });

  await abrirVentanaPip(TAMANO_PIP_CLASIFICADO);

  assert.equal(pedidos[0].width, 352);
  assert.equal(pedidos[0].height, 360);
  assert.equal(pedidos[0].disallowReturnToOpener, true);
});

test('si la tarjeta crece, la ventanita se ajusta a ese alto', () => {
  const card = {
    getBoundingClientRect() {
      return { width: 352, height: 213 };
    },
  };
  const { pipWindow } = instalarPip({
    innerWidth: 352,
    innerHeight: 173,
    card,
  });
  window.documentPictureInPicture.window = pipWindow;
  pipWindow.document.createElement = () => ({
    id: '',
    style: {},
    firstElementChild: card,
  });
  const raiz = pipWindow.document.createElement();
  raiz.firstElementChild = card;
  pipWindow.document.body.appendChild(raiz);
  pipWindow.document.getElementById = () => raiz;

  ajustarVentanaPipAlContenido();

  assert.deepEqual(pipWindow.resized, { width: 352, height: 245 });
});

test('si la tarjeta cabe, la ventanita no se achica', () => {
  const card = {
    getBoundingClientRect() {
      return { width: 352, height: 233 };
    },
  };
  const { pipWindow } = instalarPip({
    innerWidth: 352,
    innerHeight: 360,
    card,
  });
  window.documentPictureInPicture.window = pipWindow;
  pipWindow.document.createElement = () => ({
    id: '',
    style: {},
    firstElementChild: card,
  });
  const raiz = pipWindow.document.createElement();
  raiz.firstElementChild = card;
  pipWindow.document.body.appendChild(raiz);
  pipWindow.document.getElementById = () => raiz;

  ajustarVentanaPipAlContenido();

  assert.equal(pipWindow.resized, undefined);
});

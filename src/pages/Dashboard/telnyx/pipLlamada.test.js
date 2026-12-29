import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  abrirVentanaPip,
  TAMANO_PIP_CLASIFICADO,
  TAMANO_PIP_LLAMADA,
} from './pipLlamada.js';

function instalarPip({ innerWidth = 296, innerHeight = 131 } = {}) {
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
        return { id: '', style: {} };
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

test('la ventanita del ciclo abre de un tamaño fijo', async () => {
  const { pedidos, pipWindow } = instalarPip({
    innerWidth: TAMANO_PIP_CLASIFICADO.width,
    innerHeight: TAMANO_PIP_CLASIFICADO.height,
  });

  const { raiz } = await abrirVentanaPip(TAMANO_PIP_CLASIFICADO);

  assert.equal(pedidos[0].width, 352);
  assert.equal(pedidos[0].height, 376);
  assert.equal(pedidos[0].disallowReturnToOpener, true);
  assert.equal(raiz.style.width, '100%');
  assert.equal(raiz.style.height, '100%');
  assert.equal(pipWindow.resized, undefined);
});

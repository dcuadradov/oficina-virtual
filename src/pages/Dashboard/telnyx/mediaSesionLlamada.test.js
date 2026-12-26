import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  activarMediaSesionLlamada,
  limpiarMediaSesionLlamada,
} from './mediaSesionLlamada.js';

function instalarMediaSession() {
  const handlers = new Map();
  const mediaSession = {
    metadata: null,
    playbackState: 'none',
    setActionHandler(accion, handler) {
      if (handler) handlers.set(accion, handler);
      else handlers.delete(accion);
    },
    setMicrophoneActive() {},
  };

  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { mediaSession },
  });

  return { handlers, mediaSession };
}

test('el aviso de Chrome para sacar la ventana espera a que se abra', async () => {
  const { handlers } = instalarMediaSession();
  let abierta = false;

  activarMediaSesionLlamada({
    nombre: 'Ana',
    muted: false,
    onPip: async () => {
      await Promise.resolve();
      abierta = true;
    },
    onColgar() {},
    onMute() {},
  });

  const handler = handlers.get('enterpictureinpicture');
  assert.equal(typeof handler, 'function');

  const resultado = handler();
  assert.equal(typeof resultado?.then, 'function');
  await resultado;
  assert.equal(abierta, true);

  limpiarMediaSesionLlamada();
  assert.equal(handlers.has('enterpictureinpicture'), false);
});

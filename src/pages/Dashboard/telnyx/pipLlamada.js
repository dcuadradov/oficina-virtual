import { copiarEstilos } from './estilosPip.js';

export const TAMANO_PIP_LLAMADA = { width: 296, height: 131 };
export const TAMANO_PIP_CLASIFICADO = { width: 352, height: 376 };

export function soportaPipDocumento() {
  return typeof window !== 'undefined'
    && window.isSecureContext
    && 'documentPictureInPicture' in window;
}

export function ventanaPipAbierta() {
  return soportaPipDocumento() ? window.documentPictureInPicture.window : null;
}

export async function abrirVentanaPip({
  width = TAMANO_PIP_LLAMADA.width,
  height = TAMANO_PIP_LLAMADA.height,
} = {}) {
  if (!soportaPipDocumento()) {
    const err = new Error('pip_no_soportado');
    err.code = 'pip_no_soportado';
    throw err;
  }

  const pipWindow = await window.documentPictureInPicture.requestWindow({
    width,
    height,
    preferInitialWindowPlacement: true,
    disallowReturnToOpener: true,
  });

  pipWindow.document.title = 'Llamada';
  pipWindow.document.documentElement.style.height = '100%';
  pipWindow.document.documentElement.style.overflow = 'hidden';
  pipWindow.document.body.style.margin = '0';
  pipWindow.document.body.style.height = '100%';
  pipWindow.document.body.style.overflow = 'hidden';
  pipWindow.document.body.style.background = '#ffffff';
  copiarEstilos(document, pipWindow.document);

  const raiz = pipWindow.document.createElement('div');
  raiz.id = 'ov-pip-llamada';
  raiz.style.width = '100%';
  raiz.style.height = '100%';
  pipWindow.document.body.appendChild(raiz);
  return { pipWindow, raiz };
}

export function cerrarVentanaPip() {
  const pipWindow = ventanaPipAbierta();
  if (!pipWindow) return;
  try {
    pipWindow.close();
  } catch {
    // Chrome ya la cerró al volver a la pestaña.
  }
}

function mediaSessionDisponible() {
  return typeof navigator !== 'undefined' && 'mediaSession' in navigator;
}

function setHandler(accion, handler) {
  if (!mediaSessionDisponible()) return;
  try {
    navigator.mediaSession.setActionHandler(accion, handler);
  } catch {
    // Chrome puede no exponer todas las acciones.
  }
}

export function actualizarMediaSesionLlamada({ nombre, muted }) {
  if (!mediaSessionDisponible()) return;

  try {
    if (typeof MediaMetadata === 'function') {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: nombre || 'Llamada',
        artist: 'Oficina Virtual',
      });
    }
    navigator.mediaSession.playbackState = 'playing';
    if (typeof navigator.mediaSession.setMicrophoneActive === 'function') {
      navigator.mediaSession.setMicrophoneActive(!muted);
    }
  } catch {
    // metadata opcional
  }
}

export function activarMediaSesionLlamada({
  nombre,
  muted,
  onPip,
  onColgar,
  onMute,
}) {
  actualizarMediaSesionLlamada({ nombre, muted });
  setHandler('enterpictureinpicture', () => Promise.resolve(onPip?.()));
  setHandler('hangup', () => onColgar?.());
  setHandler('togglemicrophone', () => onMute?.());
}

export function limpiarMediaSesionLlamada() {
  if (!mediaSessionDisponible()) return;
  setHandler('enterpictureinpicture', null);
  setHandler('hangup', null);
  setHandler('togglemicrophone', null);
  try {
    navigator.mediaSession.metadata = null;
    navigator.mediaSession.playbackState = 'none';
  } catch {
    // ignore
  }
}

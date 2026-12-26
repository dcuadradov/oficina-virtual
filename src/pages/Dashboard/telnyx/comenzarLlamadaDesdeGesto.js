export function comenzarLlamadaDesdeGesto(ctx, datos) {
  ctx?.sacarVentana?.({ desdeGesto: true });
  return ctx?.llamar?.(datos);
}

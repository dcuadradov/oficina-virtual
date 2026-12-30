export function ordenColaLlamadas(a, b) {
  const aNuevo = Boolean(a?.esNuevo);
  const bNuevo = Boolean(b?.esNuevo);
  if (aNuevo !== bNuevo) return aNuevo ? -1 : 1;
  if (aNuevo) {
    return String(a?.ciclo?.llegada_at || a?.llegada_at || '')
      .localeCompare(String(b?.ciclo?.llegada_at || b?.llegada_at || ''));
  }
  const dia = (a?.ciclo?.dia_actual || 0) - (b?.ciclo?.dia_actual || 0);
  if (dia !== 0) return dia;
  return String(a?.ciclo?.fecha_entrada || '').localeCompare(String(b?.ciclo?.fecha_entrada || ''));
}

export function fusionarColaModo(cola, indice, candidatos) {
  const actual = Array.isArray(cola) ? cola : [];
  const corte = Math.max(0, Number(indice) || 0);
  const vistos = new Set(actual.map((item) => String(item?.card_id || '')));
  const nuevos = (candidatos || []).filter((item) => {
    const id = String(item?.card_id || '');
    return id && !vistos.has(id);
  });
  if (nuevos.length === 0) return actual;
  const cabeza = actual.slice(0, corte + 1);
  const resto = [...actual.slice(corte + 1), ...nuevos].sort(ordenColaLlamadas);
  return [...cabeza, ...resto];
}

export function comercialDeModo({
  comercialCola = '',
  puedeVerTodos = false,
  userEmail = '',
} = {}) {
  if (comercialCola) return comercialCola;
  if (!puedeVerTodos) return userEmail || '';
  return '';
}

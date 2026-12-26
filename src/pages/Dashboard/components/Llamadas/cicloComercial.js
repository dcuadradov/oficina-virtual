export function comercialEnListaCiclo(config, email) {
  const lista = config?.comerciales || [];
  if (lista.length === 0) return true;
  const correo = String(email || '').trim().toLowerCase();
  return lista.includes(correo);
}

export function cicloAplicaAUsuario(config, email, puedeVerTodos = false) {
  if (!config?.activo) return false;
  if (puedeVerTodos) return true;
  return comercialEnListaCiclo(config, email);
}

export function cicloLlamadasAbierto(ciclo, leadId) {
  if (!ciclo || !ciclo.estado || ciclo.estado === 'terminado') return false;
  if (leadId == null || leadId === '') return true;
  return String(ciclo.lead_id) === String(leadId);
}

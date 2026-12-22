// El teléfono guardado va pegado (+573173588591). La búsqueda puede traer
// espacios, guiones o paréntesis. Si el texto es un número, también se busca
// por los dígitos solos para que "+57 317 358 8591" encuentre ese lead.

const CAMPOS = ['nombre', 'email', 'telefono', 'pais', 'fase_nombre_pipefy', 'card_id'];

export function digitosTelefono(query) {
  const raw = (query || '').trim();
  if (!raw) return null;
  const sinTildes = raw.normalize('NFD').replace(/\p{M}/gu, '');
  if (/[a-z]/i.test(sinTildes)) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 5) return null;
  return digits;
}

export function filtroTextoLeads(query) {
  const raw = (query || '').trim();
  const term = `%${raw}%`;
  const parts = CAMPOS.map((campo) => `${campo}.ilike.${term}`);
  const digits = digitosTelefono(raw);
  if (digits && !raw.includes(digits)) parts.push(`telefono.ilike.%${digits}%`);
  return parts.join(',');
}

const CORTESIA_SEARCH_KEYWORD = 'cortesia';

function normalizeSearchKeyword(value) {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim();
}

export function esBusquedaSoloCortesia(query) {
  const norm = normalizeSearchKeyword(query);
  if (!norm.includes(CORTESIA_SEARCH_KEYWORD)) return false;
  return norm.replace(new RegExp(CORTESIA_SEARCH_KEYWORD, 'g'), '').trim() === '';
}

export function aplicarBusquedaAQuery(consulta, searchQuery) {
  if (!searchQuery || !String(searchQuery).trim()) return consulta;
  if (esBusquedaSoloCortesia(searchQuery)) {
    return consulta.eq('tiene_clase_de_cortesia', 'Si');
  }
  return consulta.or(filtroTextoLeads(searchQuery));
}

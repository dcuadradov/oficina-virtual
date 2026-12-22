/**
 * Contactos para copiar desde Gestión.
 * El teléfono en leads a veces llega como +57.3173588591; al portapapeles
 * sale internacional, todo pegado: +573173588591.
 * Los correos van separados por coma, listos para el campo Para de Gmail.
 */

export const CONTACT_PAGE_SIZE = 1000;
export const MAX_CONTACT_ROWS = 15000;

export function nextContactPage(from, pageLength, pageSize = CONTACT_PAGE_SIZE, maxRows = MAX_CONTACT_ROWS) {
  const loaded = from + pageLength;
  if (!pageLength || pageLength < pageSize) {
    return { done: true, truncated: false, nextFrom: from };
  }
  if (loaded >= maxRows) {
    return { done: true, truncated: true, nextFrom: from };
  }
  return { done: false, truncated: false, nextFrom: from + pageSize };
}

export function formatPhone(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  let digits = trimmed.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (!digits) return null;
  return `+${digits}`;
}

export function prefersWhatsAppApp(userAgent) {
  const ua = userAgent ?? (typeof navigator === 'undefined' ? '' : navigator.userAgent || '');
  return /Android|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
}

export function whatsappWebUrl(raw, { mobile = true } = {}) {
  const phone = formatPhone(raw);
  if (!phone) return null;
  const digits = phone.slice(1);
  if (mobile) return `https://wa.me/${digits}`;
  return `https://web.whatsapp.com/send?phone=${digits}`;
}

export function formatEmail(raw) {
  const value = String(raw || '').trim();
  if (!value || !value.includes('@')) return null;
  if (value.toLowerCase() === 'notiene@mail.com') return null;
  return value;
}

export function collectContacts(pages) {
  const phones = [];
  const emails = [];
  const leadsCorreo = [];
  const seenPhones = new Set();
  const seenEmails = new Set();
  const seenLeads = new Set();
  const seenLeadsTelefono = new Set();
  const seenLeadsFiltro = new Set();

  for (const page of pages) {
    for (const row of page || []) {
      if (row?.card_id && !seenLeadsFiltro.has(row.card_id)) {
        seenLeadsFiltro.add(row.card_id);
      }
      const phone = formatPhone(row?.telefono);
      if (phone && !seenPhones.has(phone)) {
        seenPhones.add(phone);
        phones.push(phone);
      }
      if (phone && row?.card_id && !seenLeadsTelefono.has(row.card_id)) {
        seenLeadsTelefono.add(row.card_id);
      }
      const email = formatEmail(row?.email);
      if (email) {
        const key = email.toLowerCase();
        if (!seenEmails.has(key)) {
          seenEmails.add(key);
          emails.push(email);
        }
        if (row?.card_id && !seenLeads.has(row.card_id)) {
          seenLeads.add(row.card_id);
          leadsCorreo.push({
            card_id: row.card_id,
            email,
            fase: row.fase_nombre_pipefy || null,
            etapa_funnel: row.etapa_funnel || null,
          });
        }
      }
    }
  }

  return {
    phones,
    emails,
    leadsCorreo,
    totalLeads: seenLeadsFiltro.size,
    leadsConTelefono: seenLeadsTelefono.size,
  };
}

export function detalleCanalContactos({ contactos, leads, tipo }) {
  const nContactos = Number(contactos) || 0;
  const nLeads = Number(leads) || 0;
  const unidad = tipo === 'phone'
    ? `${nContactos} número${nContactos === 1 ? '' : 's'}`
    : `${nContactos} correo${nContactos === 1 ? '' : 's'}`;
  return `${unidad} · ${nLeads} lead${nLeads === 1 ? '' : 's'}`;
}

export function joinForClipboard(values) {
  return (values || []).join(', ');
}

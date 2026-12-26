import { supabase } from '../../../../supabaseClient';

export async function sacarDelCicloLlamadas(cardId) {
  if (!cardId) throw new Error('Falta el lead');
  const { error } = await supabase.rpc('fn_llamadas_sacar_manual', { p_lead_id: cardId });
  if (error) throw error;
}

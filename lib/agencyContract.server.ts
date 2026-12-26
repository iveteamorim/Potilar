import { createAdminClient } from './supabase/admin';

export type AgencyContract = {
  owner_id: string;
  slots: number;
  monthly_cents: number;
  highlights: number;
  days: number;
  valid_until: string;
  enabled: boolean;
  version: string;
  used_month: string | null;
  used: number;
};

export function localDay() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Fortaleza' }).format(new Date());
}

export function remainingHighlights(contract: AgencyContract) {
  const used = contract.used_month?.slice(0,7) === localDay().slice(0,7) ? contract.used : 0;
  return Math.max(0, contract.highlights - used);
}

export async function readContract(owner: string): Promise<AgencyContract | null> {
  const { data, error } = await createAdminClient().from('agency_contracts')
    .select('owner_id,slots,monthly_cents,highlights,days,valid_until,enabled,version,used_month,used')
    .eq('owner_id',owner).maybeSingle();
  if (error) throw new Error('Não foi possível consultar o plano personalizado.');
  return data;
}

export async function activeContract(owner: string, type?: string | null, plan?: string | null) {
  if (type !== 'imobiliaria' || plan) return null;
  const contract = await readContract(owner);
  return contract?.enabled && contract.valid_until >= localDay() ? contract : null;
}

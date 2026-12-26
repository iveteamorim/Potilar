import Link from 'next/link';
import { adminOnly } from '../vincular-xml/access';
import { createAdminClient } from '@/lib/supabase/admin';
import { localDay, readContract, remainingHighlights } from '@/lib/agencyContract.server';
import { saveContract } from './actions';

export const metadata = { title:'Planos personalizados | PotiLar', robots:{index:false,follow:false} };
const messages: Record<string,string> = {
  ok:'Condições salvas. Nenhuma cobrança foi enviada.',
  invalid:'Confira o limite, o valor, os destaques e a validade.',
  conflict:'Confira a assinatura atual. Não é possível sobrepor um plano padrão ativo ou pendente.',
  error:'Não foi possível salvar. Recarregue a página para conferir a última versão.',
};
const control = 'mt-1 block w-full rounded-xl border border-slate-300 bg-white p-3 font-normal dark:bg-slate-950';
export default async function Contracts({searchParams}:{searchParams?:{owner?:string; result?:string}}) {
  await adminOnly('/admin/planos-personalizados');
  const {data,error} = await createAdminClient().from('profiles').select('id,company_name,full_name,email')
    .eq('account_type','imobiliaria').order('company_name');
  const selected = data?.find(item=>item.id===searchParams?.owner);
  const c = selected ? await readContract(selected.id) : null;
  const active = c?.enabled && c.valid_until >= localDay();
  const message = messages[searchParams?.result || ''];
  return <main className="section-padding">
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/admin" className="text-ocean-700 underline">Voltar ao painel</Link>
      <h1 className="text-3xl font-bold">Planos personalizados</h1>
      {error ? <p role="alert">Não foi possível consultar as imobiliárias.</p> :
      <form className="flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 font-semibold">Imobiliária
          <select className={control} name="owner" defaultValue={selected?.id || ''} required>
            <option value="">Selecione a conta</option>
            {data?.map(a=><option key={a.id} value={a.id}>{a.company_name || a.full_name} · {a.email}</option>)}
          </select>
        </label>
        <button className="rounded-xl bg-ocean-700 px-5 py-3 font-bold text-white">Consultar</button>
      </form>}
      {typeof message==='string' && <p role="status" className="font-semibold">{message}</p>}
      {selected && <form key={selected.id} action={saveContract} className="space-y-5 rounded-2xl border border-slate-200 p-5">
        <input type="hidden" name="owner" value={selected.id}/>
        <input type="hidden" name="version" value={c?.version || ''}/>
        <h2 className="text-xl font-bold">{selected.company_name || selected.full_name} · {active?'Ativo':c?.enabled?'Vencido':c?'Inativo':'Novo plano'}</h2>
        <p>15 fotos por anúncio do plano e integração XML compatível. Cobrança e renovação manuais.</p>
        <div className="grid gap-4 font-semibold sm:grid-cols-2">
          <label>Imóveis ativos
            <input name="slots" className={control} required type="number" min={81} max={100000} list="slots" defaultValue={c?.slots} placeholder="Ex.: 500"/>
            <datalist id="slots">{[100,200,500,1000].map(n=><option value={n} key={n}/>)}</datalist>
          </label>
          <label>Mensalidade (R$)<input name="price" className={control} required inputMode="decimal" placeholder="0,00" defaultValue={c && (c.monthly_cents/100).toFixed(2).replace('.',',') || ''}/></label>
          <label>Destaques por mês<input className={control} type="number" name="highlights" required min={0} defaultValue={c?.highlights ?? 0}/></label>
          <label>Duração de cada destaque<select className={control} name="days" defaultValue={c?.days || 7}>
            {[7,15,30].map(n=><option key={n} value={n}>{n} dias</option>)}</select></label>
          <label>Válido até (horário de Natal)<input className={control} type="date" name="valid_until" required defaultValue={c?.valid_until}/></label>
          <label>Situação<select className={control} name="state" defaultValue={active?'active':'inactive'}>
            <option value="inactive">Inativo</option><option value="active">Ativo</option>
          </select></label>
        </div>
        {active && c && <p>{remainingHighlights(c)} destaques disponíveis neste mês.</p>}
        <p className="text-sm">Para renovar, altere a validade e mantenha o plano ativo. Ao vencer, a cota padrão volta a valer para novas publicações. Os anúncios existentes são preservados.</p>
        <button className="rounded-xl bg-ocean-700 px-5 py-3 font-bold text-white">Salvar condições</button>
      </form>}
    </div>
  </main>;
}

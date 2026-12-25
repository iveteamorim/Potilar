'use client';

import { parseSpreadsheet } from '@/lib/listingSpreadsheet';
import { useMemo, useState } from 'react';
import { FileDown, Table2, Upload } from 'lucide-react';
import type { importListingsFromCsv } from './actions';

const SPREADSHEET_PLACEHOLDER = `Cole aqui (Ctrl + V) a planilha copiada do Excel, Google Sheets ou CSV.

Exemplo

Titulo    Tipo         Operacao    Preco     Cidade       Quartos
Casa      Casa         Venda       350000    Natal        3
Apartamento Apartamento Aluguel    1800      Parnamirim   2`;

const EXAMPLE_FILE = `titulo;tipo;operacao;preco;cidade;bairro;quartos;banheiros;vagas;area;descricao;fotos
Casa com quintal;Casa;Venda;350000;Natal;Lagoa Nova;3;2;2;120;Casa ampla perto de servicos;https://site.com/foto1.jpg
Apartamento mobiliado;Apartamento;Aluguel;1800;Parnamirim;Nova Parnamirim;2;1;1;68;Apartamento pronto para morar;`;

type ImportListingsAction = typeof importListingsFromCsv;

export function SpreadsheetImportForm({
  action,
  photoLimit,
  canRepair,
  slots,
  disabled = false
}: {
  action: ImportListingsAction;
  photoLimit: number;
  canRepair: boolean;
  slots: number;
  disabled?: boolean;
}) {
  const [value, setValue] = useState('');
  const unlimited = slots === Infinity;
  const preview = useMemo(() => parseSpreadsheet(value, unlimited), [value, unlimited]);
  const total = preview.rows.length;
  const count = Math.min(total, slots);
  const hasRows = total > 0;

  return (
    <form action={action} className="mt-5 grid gap-4 lg:grid-cols-[200px_minmax(0,1fr)] lg:items-start">
      <div className="rounded-2xl border border-dashed border-ocean-200 bg-ocean-50/60 p-4 text-sm text-ocean-900 dark:border-ocean-900 dark:bg-ocean-950/30 dark:text-ocean-100">
        <Table2 className="h-7 w-7" />
        <p className="mt-3 font-semibold">Como importar</p>
        <ol className="mt-3 space-y-1.5 text-xs leading-5">
          <li>1. Abra sua planilha</li>
          <li>2. Selecione as linhas</li>
          <li>3. Copie com Ctrl + C</li>
          <li>4. Cole aqui com Ctrl + V</li>
        </ol>
        <div className="mt-3 rounded-xl bg-white/70 p-3 text-xs leading-5 text-ocean-800 dark:bg-slate-950/50 dark:text-ocean-100">
          <p className="font-semibold">Aceitamos</p>
          <p className="mt-1">Excel, Google Sheets, LibreOffice e CSV.</p>
          <p>Na coluna de preço, informe o valor ou escreva <strong>Sob consulta</strong>.</p>
        </div>
        <a
          href={`data:text/csv;charset=utf-8,${encodeURIComponent(EXAMPLE_FILE)}`}
          download="modelo-importacao-potilar.csv"
          className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-ocean-800 underline-offset-4 hover:underline dark:text-ocean-100"
        >
          <FileDown className="h-4 w-4" />
          Baixar modelo CSV
        </a>
      </div>

      <div className="min-w-0">
        <label className="block text-sm font-semibold text-slate-800 dark:text-slate-100" htmlFor="csv">
          Cole os dados da planilha
        </label>
        <textarea
          id="csv"
          name="csv"
          required
          rows={8}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={SPREADSHEET_PLACEHOLDER}
          className="mt-2 w-full rounded-2xl border border-sand-200 bg-white px-4 py-3 font-mono text-xs text-slate-800 outline-none transition placeholder:text-slate-300 focus:border-ocean-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-600"
        />

        <p className="mt-2 text-sm" role="status">{unlimited ? "Admin · Importação sem limite de imóveis." : (slots ? slots + " vaga(s) disponíveis" : "Sem vagas disponíveis no plano atual.")}</p>
        {preview.error && <p role="alert" className="mt-2 text-sm text-red-700">{preview.error}</p>}
        {hasRows && <div className="mt-3 text-sm">
          <p>{total} imóvel(is) na planilha. {preview.rows.filter(r => !r.listing.images.length).length} sem foto.</p>
          {!preview.error && count < total && <p className="font-semibold text-amber-800">Somente os primeiros {count} serão importados. {total - count} ficarão de fora.</p>}
          <ol className="mt-2 max-h-64 divide-y overflow-auto rounded-xl border px-3">
            {preview.rows.map(({id, listing, errors}) => <li className="py-2" key={id}>
              <strong>{id}. {listing.title}</strong>
              {errors.length ? <p className="text-red-700">{errors.join(" · ")}</p> : <p>{listing.propertyType} · {listing.transaction === "Compra" ? "Venda" : listing.transaction} · {listing.city} · {listing.price === 0 ? "Sob consulta" : "R$ " + listing.price.toLocaleString("pt-BR")} · {Math.min(new Set(listing.images).size, photoLimit)} foto(s) {new Set(listing.images).size > photoLimit && "(fotos excedentes ignoradas)"} {id > count && "· Fora do limite"}</p>}
            </li>)}
          </ol>
        </div>}
        <div className={`mt-4 grid items-start gap-3 ${canRepair ? 'sm:grid-cols-2' : 'sm:max-w-xs'}`}>
          <div>
            <button
              type="submit"
              disabled={disabled || !count || !!preview.error}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
            >
              <Upload className="h-4 w-4" />
              {count && !preview.error ? `Importar ${count}`.trim() : 'Importar planilha'}
            </button>
            {unlimited && <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">Cria novos anúncios sem aplicar o limite do plano.</p>}
          </div>
          {canRepair && (
            <div className="text-xs text-slate-600 dark:text-slate-300">
              <button type="submit" name="mode" value="repair" disabled={!hasRows || !!preview.error || disabled}
                className="mb-2 min-h-12 w-full rounded-2xl border px-3 py-2 text-sm font-semibold disabled:opacity-50">
                Corrigir importação anterior
              </button>
              Admin · Corrige anúncios pendentes sem fotos cuja descrição foi cortada na primeira vírgula. Restaura as fotos, a descrição e o tipo de operação sem usar vagas.
            </div>
          )}
        </div>
      </div>
    </form>
  );
}

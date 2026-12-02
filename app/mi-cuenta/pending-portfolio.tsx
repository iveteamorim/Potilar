import { ProfessionalOverviewHeader, ProfessionalOverviewStats } from './professional-overview';
import ProfessionalDashboard from './professional-dashboard';
﻿import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireBrokerAdmin } from '@/lib/brokerPortfolio.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getPublicProfilePath } from '@/lib/publicProfile';
import PortfolioUpload from '../admin/vitrines/upload';
import { editPendingListing, editPendingPortfolio } from '../admin/vitrines/actions';
import type { parseBrokerPortfolio } from '@/lib/brokerPortfolio';

const fieldClass = 'block w-full rounded-lg border border-sand-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900';


import PropertyCard from '@/components/PropertyCard';
import ProfessionalProfilePanelCard from '@/components/ProfessionalProfilePanelCard';
import type { Property } from '@/data/properties';
import { createHash } from 'node:crypto';
import { BarChart3, Home, Pencil, FileSpreadsheet, Send } from 'lucide-react';

type Draft = ReturnType<typeof parseBrokerPortfolio>['rows'][number];

function draftProperty(row: Draft): Property {
  const slug = createHash('sha256').update(row.sourceUrl).digest('hex').slice(0, 16);
  return { id: 'user-' + slug, slug, title: row.title, propertyType: row.propertyType, transaction: row.transaction,
    price: row.price, bedrooms: row.bedrooms, bathrooms: row.bathrooms, parking: row.parking,
    images: row.images, description: row.description, location: row.city, neighborhood: row.neighborhood ?? undefined,
    areaSqm: row.areaSqm ?? undefined, lat: 0, lng: 0, isPetFriendly: false, features: [] };
}

export default async function PendingPortfolioPanel({ slug, section, editDraft }: { slug: string; section?: string; editDraft?: string }) {
  await requireBrokerAdmin();
  const admin = createAdminClient();
    const { data: portfolio, error } = await admin.from('broker_portfolios')
      .select('slug,display_name,creci,photo_url,draft_rows,owner_id,expires_at')
      .eq('slug', slug).maybeSingle();
    if (error) throw new Error(error.message);
    if (!portfolio) notFound();

    const rows = portfolio.draft_rows as ReturnType<typeof parseBrokerPortfolio>['rows'];
    const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });


  const path = '/mi-cuenta?vitrine=' + encodeURIComponent(slug);
  const current = section ?? 'visao-geral';
  const importPath = '/mi-cuenta/importar?vitrine=' + encodeURIComponent(slug);
  const navigation = [
    ['visao-geral', 'Vis\u00e3o geral', BarChart3],
    ['anuncios', 'Meus an\u00fancios', Home],
    ['perfil-publico', 'Editar perfil p\u00fablico', Pencil],
    ['importar', 'Importar carteira', FileSpreadsheet],
    ['convite', 'Convite privado', Send]
  ] as const;

  return <ProfessionalDashboard
    displayName={portfolio.display_name}
    planLabel="Corretor"
    usageLabel={portfolio.owner_id ? 'Vitrine vinculada' : 'Cadastro profissional pendente'}
    items={navigation.map(([key, label, Icon]) => [label, Icon, key === 'importar' ? importPath : path + '&secao=' + key, 'default'])}
    activeHref={path + '&secao=' + current}
    footer={<Link className="text-sm underline" href="/admin/vitrines">Voltar para vitrines</Link>}
  >
        <p className="rounded-lg bg-ocean-50 p-3 text-sm text-ocean-800 dark:bg-ocean-950 dark:text-ocean-200">
          Modo administrador &middot; {portfolio.owner_id ? 'Vitrine vinculada' : 'Aguardando ativa&ccedil;&atilde;o pelo corretor'}
        </p>
        {current === 'perfil-publico' && !portfolio.owner_id && (
          <ProfessionalProfilePanelCard displayName={portfolio.display_name} accountLabel="Corretor" roleLabel="Corretor de imóveis"
            profileImageUrl={portfolio.photo_url ?? '/og-home.svg'} creci={portfolio.creci} creciVerified={false} languages={[]} bio=""
            updateAction={editPendingPortfolio.bind(null, slug)} pendingPortfolioPhoto={portfolio.photo_url ?? ''} />
        )}
        {current === 'anuncios' && (
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{rows.length} {portfolio.owner_id ? 'fichas do lote original' : 'fichas em rascunho'}</h2>
        {rows.map((row) => (
          <div key={row.sourceUrl} className="space-y-2"><PropertyCard variant="horizontal" panelPreview unoptimizedImages property={draftProperty(row)} panelActions={<a className="rounded-lg border px-3 py-2 text-sm font-semibold" href={path + '&secao=anuncios&editar=' + draftProperty(row).slug + '#editar-' + draftProperty(row).slug}>Editar</a>} /><details id={'editar-' + draftProperty(row).slug} open={editDraft === draftProperty(row).slug || undefined} className="rounded-lg border p-4 open:scroll-mt-24">
            <summary className="cursor-pointer font-semibold">{row.title} &middot; {row.city} &middot; {row.images.length} fotos</summary>
            <p className="mt-3">{row.propertyType} &middot; {row.transaction} &middot; {currency.format(row.price)}</p>
            <p className="my-3 whitespace-pre-wrap">{row.description}</p>
            {row.notes.map((note, index) => <p key={index} className="mb-2 text-amber-800 dark:text-amber-200">{note}</p>)}
            <div className="my-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {row.images.map((image, index) => <img key={index} src={image} alt={'Foto ' + (index + 1)} loading="lazy" className="aspect-video w-full rounded object-cover" />)}
            </div>
            {!portfolio.owner_id && (
              <form action={editPendingListing.bind(null, slug, row.sourceUrl)} className="mb-3 space-y-3 border-t pt-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label>T&iacute;tulo<input name="title" className={fieldClass} defaultValue={row.title} required /></label>
                  <label>Munic&iacute;pio<input name="city" className={fieldClass} defaultValue={row.city} required /></label>
                  <label>Bairro<input name="neighborhood" className={fieldClass} defaultValue={row.neighborhood ?? ''} /></label>
                  <label>Pre&ccedil;o em reais<input name="price" type="number" min="1" className={fieldClass} defaultValue={row.price} required /></label>
                  <label>Finalidade<select name="transaction" className={fieldClass} defaultValue={row.transaction}>
                    {['Compra', 'Aluguel', 'Temporada'].map((option) => <option key={option}>{option}</option>)}
                  </select></label>
                  <label>Tipo de im&oacute;vel<select name="propertyType" className={fieldClass} defaultValue={row.propertyType}>
                    {['Casa', 'Terreno', 'Apartamento', 'Kitnet/Conjugado', 'Ponto comercial'].map((option) => <option key={option}>{option}</option>)}
                  </select></label>
                  {([[ 'bedrooms', 'Quartos' ], [ 'bathrooms', 'Banheiros' ], [ 'parking', 'Vagas' ], [ 'areaSqm', 'Área (m²)' ]] as const).map(([name, label]) => (
                    <label key={name}>{label}<input name={name} type="number" min="0" step={name === 'areaSqm' ? 'any' : '1'} className={fieldClass} defaultValue={row[name] ?? ''} /></label>
                  ))}
                </div>
                <label className="block">Descri&ccedil;&atilde;o<textarea name="description" className={fieldClass} defaultValue={row.description} rows={4} required /></label>
                <label className="block">Fotos (uma URL HTTPS por linha)<textarea name="images" className={fieldClass} defaultValue={row.images.join('\n')} rows={4} /></label>
                <button className="btn-primary">Salvar rascunho</button>
              </form>
            )}
            {row.sourceUrl.startsWith('https://wimobr.com/') && <a href={row.sourceUrl} className="underline" rel="noreferrer">Ficha de origem</a>}
          </details></div>
        ))}
      </section>

        )}
        {!portfolio.owner_id && current === 'convite' &&
          <PortfolioUpload key={current} portfolioSlug={slug} inviteExpiresAt={portfolio.expires_at} mode="invite" />}
        {current === 'visao-geral' && (
          <>
            <ProfessionalOverviewHeader accountLabel="Corretor" publicPath={getPublicProfilePath(slug)} listingsPath={path + '&secao=anuncios'} />
            <ProfessionalOverviewStats activeCount={0} totalPortfolio={rows.reduce((total, row) => total + row.price, 0)} aiCreditBalance={0} />
          </>
        )}
  </ProfessionalDashboard>;
}

import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight, Building2, Check, ChevronDown, House, Layers,
  PanelsTopLeft, RefreshCw, Star, Sun
} from 'lucide-react';
import { professionalCards } from '@/components/ProfessionalPlanCards';
import ProfessionalPlanCheckoutButton from '@/components/ProfessionalPlanCheckoutButton';
import { PLANS, formatPlanPrice, getFreeListingLimit } from '@/lib/plans';
import { getFreeActiveLimit } from '@/lib/listingCapacity';
import styles from './plans.module.css';

export const metadata: Metadata = {
  title: 'Planos para Corretores e Imobiliárias | PotiLar',
  description: 'Comece grátis na PotiLar. Corretores e imobiliárias anunciam no Rio Grande do Norte e só pagam quando precisam de mais capacidade.',
  alternates: {
    canonical: '/planos'
  }
};

const contactHref = '/contato';

const particularPlans = [
  {
    name: `Até ${getFreeListingLimit()} anúncios grátis`,
    price: 'R$ 0',
    details: `Cada anúncio grátis fica ativo por ${PLANS.listing.standardDurationDays} dias.`
  },
  {
    name: 'Anúncio comum adicional',
    price: formatPlanPrice(PLANS.listing.additionalPrice),
    details: `${PLANS.listing.additionalDurationDays} dias para compra ou aluguel.`
  }
];

const comparison = [
  [
    'Mensalidade',
    `${formatPlanPrice(PLANS.professional.corretor.price)} /mês`,
    `${formatPlanPrice(PLANS.professional.imobiliaria.price)} /mês`,
    `${formatPlanPrice(PLANS.professional.plus.price)} /mês`
  ],
  [
    'Vagas incluídas',
    String(PLANS.professional.corretor.listingLimit),
    String(PLANS.professional.imobiliaria.listingLimit),
    String(PLANS.professional.plus.listingLimit)
  ],
  [
    'Créditos de IA por mês',
    String(PLANS.professional.corretor.aiCredits),
    String(PLANS.professional.imobiliaria.aiCredits),
    String(PLANS.professional.plus.aiCredits)
  ],
  ['Página profissional', 'Incluída', 'Incluída', 'Em destaque'],
  ['Destaques incluídos', '—', '—', '3/mês'],
  ['Suporte', 'Padrão', 'Padrão', 'Prioritário']
];

const extras = [
  {
    title: `Temporada ${PLANS.listing.seasonalDurationDays} dias`,
    text: 'Anúncio para aluguel por temporada.',
    price: formatPlanPrice(PLANS.listing.seasonalPrice)
  },
  {
    title: `Renovação ${PLANS.listing.seasonalRenewal30DurationDays} dias`,
    text: 'Renove apenas pelo período que precisa.',
    price: formatPlanPrice(PLANS.listing.seasonalRenewal30Price)
  },
  {
    title: `Renovação ${PLANS.listing.seasonalRenewal60DurationDays} dias`,
    text: 'Mais tempo por R$ 5 a mais que a renovação curta.',
    price: formatPlanPrice(PLANS.listing.seasonalRenewal60Price)
  },
  {
    title: PLANS.highlights['7_days'].label,
    price: formatPlanPrice(PLANS.highlights['7_days'].price)
  },
  {
    title: PLANS.highlights['15_days'].label,
    price: formatPlanPrice(PLANS.highlights['15_days'].price)
  },
  {
    title: PLANS.highlights['30_days'].label,
    price: formatPlanPrice(PLANS.highlights['30_days'].price)
  }
];

const faqs = [
  [
    'Preciso pagar comissão para a PotiLar?',
    'Não. A PotiLar funciona como plataforma de divulgação. A conversa e a negociação acontecem diretamente com você.'
  ],
  [
    'Preciso pagar para criar conta de Corretor ou Imobiliária?',
    `Não. A conta é grátis. Corretor começa com ${getFreeActiveLimit('corretor')} imóveis ativos grátis. Imobiliária começa com ${getFreeActiveLimit('imobiliaria')}. O plano mensal só entra quando você quiser mais capacidade.`
  ],
  [
    'O plano tem fidelidade?',
    'Não. Você pode cancelar quando quiser. Sua carteira continua ativa até o fim do período pago.'
  ],
  [
    'Destaques podem ser contratados depois?',
    'Sim. Você pode publicar primeiro e destacar os imóveis que precisam de mais visibilidade.'
  ]
];

const providers = ['Kenlo', 'Loft CRM', 'Vista', 'Jetimob', 'Imobzi', 'Tecimob', 'ImobiBrasil'];

function Pricing() {
  const icons = [House, Building2, Layers];
  return (
    <section id="planos" aria-labelledby="plan-heading">
      <div className={styles.row}>
        <h2 id="plan-heading">Planos profissionais</h2>
        <Link href="#comparar" className={styles.link}>Comparar recursos <ChevronDown size={16} /></Link>
      </div>
      <div className={styles.cards}>
        {professionalCards.map(({ id, range, benefits }, index) => {
          const plan = PLANS.professional[id];
          const Icon = icons[index];
          const name = 'Profissional ' + plan.listingLimit;
          const recommended = id === 'imobiliaria';
          return (
            <article key={id} className={recommended ? styles.recommended : undefined}>
              <div className={styles.cardHead}>
                <Icon size={24} aria-hidden="true" />
                {recommended && <span>Recomendado</span>}
              </div>
              <h3>{name}</h3>
              <p>Para carteiras de {range} imóveis</p>
              <div className={styles.price}><strong>{formatPlanPrice(plan.price)}</strong> /mês</div>
              <ul>
                {[`${plan.listingLimit} vagas incluídas`, `${plan.aiCredits} créditos de IA por mês`, 'Kit de divulgação profissional', ...benefits].map(text => (
                  <li key={text}><Check size={17} aria-hidden="true" />{text}</li>
                ))}
              </ul>
              <ProfessionalPlanCheckoutButton planId={id} fallbackHref={contactHref} className={styles.subscribe} showRepeatIcon={false} showArrow={false}>
                {'Assinar ' + name}
              </ProfessionalPlanCheckoutButton>
            </article>
          );
        })}
      </div>
      <p className={styles.terms}>Vaga adicional por {formatPlanPrice(PLANS.listing.avulsoPrice)} por {PLANS.listing.avulsoDurationDays} dias. Sem fidelidade. Cancele quando quiser.</p>
      <article id="grandes-carteiras" className={styles.enterprise}>
        <svg className={styles.skyline} aria-hidden="true" viewBox="0 0 360 230" fill="none" stroke="white" strokeWidth="1.2">
          {[[18, 123, 48], [94, 54, 68], [196, 16, 66], [284, 104, 45]].map(([x, y, w]) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              <path d={`M0 230V12L${w} 0l20 12v218M${w} 0v230`} />
              {Array.from({ length: Math.floor((222 - y) / 15) }, (_, i) => (
                <path key={i} d={`M0 ${22 + i * 15}l${w} ${-10 + i * 0.9}l20 ${10 - i * 0.9}`} />
              ))}
              <path d={`M${w * .25} 9v222M${w * .63} 5v225`} />
            </g>
          ))}
        </svg>
        <div>
          <p className={styles.label}>A partir de 81 imóveis</p>
          <h3>Plano personalizado para grandes carteiras</h3>
          <p>Defina com nossa equipe o número de vagas e as opções de divulgação para sua imobiliária.</p>
        </div>
        <div className={styles.offer}>
          <strong>Sob consulta</strong>
          <Link className={styles.action} href={contactHref}>Solicitar proposta <ArrowRight size={17} /></Link>
        </div>
      </article>
    </section>
  );
}

function Integration() {
  return (
    <section id="integracao-crm" className={styles.crm} aria-labelledby="crm-heading">
      <div>
        <p className={styles.label}>Integração com seu CRM imobiliário</p>
        <h2 id="crm-heading">Publique sem recadastrar cada imóvel</h2>
        <p>Importe sua carteira por planilha ou sincronize preços, fotos e disponibilidade com um XML compatível.</p>
        <Link href="/contato#formulario" className={styles.action}>Consultar integração <ArrowRight size={17} /></Link>
      </div>
      <div>
        <ol className={styles.flow}>
          <li><span><PanelsTopLeft /></span>Seu CRM</li>
          <li><span><RefreshCw /></span>Integração XML</li>
          <li><span><House /></span>PotiLar</li>
        </ol>
        <ul className={styles.providers}>
          {providers.map(name => <li key={name}>{name}</li>)}
        </ul>
        <p className={styles.note}>A compatibilidade com esses e outros sistemas depende da análise do formato de exportação.</p>
      </div>
    </section>
  );
}

export default function PlanosPage() {
  return (
    <main className={styles.page}>
      <header className={styles.hero}>
        <p className={styles.label}>Corretores e imobiliárias</p>
        <h1>Planos para anunciar <span>no RN</span></h1>
        <p>Comece com até {getFreeActiveLimit('corretor')} imóveis ativos grátis. Negocie diretamente com os interessados, sem comissão para a PotiLar.</p>
        <div className={styles.actions}>
          <Link className={styles.action} href="/login?mode=signup">Começar grátis <ArrowRight size={17} /></Link>
          <Link className={styles.link} href="#grandes-carteiras">Tenho mais de 80 imóveis <ArrowRight size={16} /></Link>
        </div>
        <nav className={styles.nav} aria-label="Nesta página">
          <Link href="#planos">Ver planos</Link>
          <Link href="#integracao-crm">Integração com CRM</Link>
          <Link href="#particular">Sou particular</Link>
          <Link href="#extras">Destaques e temporada</Link>
        </nav>
      </header>

      <Pricing />
      <Integration />

      <section id="comparar" aria-label="Comparação de planos">
        <h2>Compare os planos profissionais</h2>
        <table className={styles.table}>
          <thead><tr>
            <th scope="col">Recurso</th>
            {professionalCards.map(({ id }) => (
              <th key={id} scope="col"><span>Profissional </span>{PLANS.professional[id].listingLimit}</th>
            ))}
          </tr></thead>
          <tbody>
            {comparison.map(([resource, ...values]) => (
              <tr key={resource}>
                <th scope="row">{resource}</th>
                {values.map((value, i) => <td key={i}>{value}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className={styles.split} id="particular">
        <div>
          <p className={styles.label}>Particulares</p>
          <h2>Anuncie seu próprio imóvel</h2>
          <p>Para venda ou aluguel de casas, apartamentos e terrenos.</p>
          <Link href="/anunciar" className={styles.link}>Anunciar imóvel <ArrowRight size={17} /></Link>
        </div>
        <dl>{particularPlans.map(plan => (
          <div className={styles.item} key={plan.name}>
            <dt>{plan.name}<small>{plan.details}</small></dt><dd>{plan.price}</dd>
          </div>
        ))}</dl>
      </section>

      <section id="extras">
        <h2>Destaques e temporada</h2>
        <div className={styles.columns}>
          {['Destaques opcionais', 'Aluguel por temporada'].map((title, i) => (
            <div key={title}>
              <h3>{i ? <Sun size={20} /> : <Star size={20} />}{title}</h3>
              <dl>{(i ? extras.slice(0, 3) : extras.slice(3)).map(extra => (
                <div className={styles.item} key={extra.title}>
                  <dt>{extra.title}{i === 1 && <small>{extra.text}</small>}</dt>
                  <dd>{extra.price}</dd>
                </div>
              ))}</dl>
            </div>
          ))}
        </div>
      </section>

      <section className={styles.split}>
        <div>
          <h2>Perguntas frequentes</h2>
          <Link href={contactHref} className={styles.link}>Falar com a PotiLar <ArrowRight size={17} /></Link>
        </div>
        <div>{faqs.map(([question, answer]) => (
          <details key={question}>
            <summary>{question}<ChevronDown size={18} aria-hidden="true" /></summary>
            <p>{answer}</p>
          </details>
        ))}</div>
      </section>
    </main>
  );
}

import type { Metadata } from 'next';
import styles from './contact.module.css';
import { Mail } from 'lucide-react';
import AdvertiserLeadForm from '@/components/advertiser-leads/AdvertiserLeadForm';

export const metadata: Metadata = {
  title: 'Contato',
  description: 'Fale com a equipe Potilar para atendimento sobre anúncios e imóveis no Rio Grande do Norte.',
  alternates: {
    canonical: '/contato'
  }
};

export default function ContatoPage() {
  return (
    <main className={styles.contact}>
      <h1>Vamos conversar</h1>
      <a className={styles.email} href="mailto:contato@potilar.com.br">
        <Mail aria-hidden="true" />
        contato@potilar.com.br
      </a>
      <div id="formulario">
        <AdvertiserLeadForm />
      </div>
    </main>
  );
}

import Link from 'next/link';

export default function BackToPanel({ className = '' }: { className?: string }) {
  return (
    <Link href="/mi-cuenta" className={'inline-flex text-sm font-semibold text-ocean-700 dark:text-ocean-200 ' + className}>
      Voltar ao painel
    </Link>
  );
}

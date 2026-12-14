'use client';

import { useState } from 'react';
import { ArrowRight, Repeat } from 'lucide-react';
import type { ProfessionalPlanId } from '@/lib/plans';

type Props = {
  planId: ProfessionalPlanId;
  children: string;
  fallbackHref: string;
  className?: string;
  showRepeatIcon?: boolean;
  showArrow?: boolean;
  showMessage?: boolean;
  loadingLabel?: string;
};

export default function ProfessionalPlanCheckoutButton({
  planId,
  children,
  fallbackHref,
  className,
  showRepeatIcon = true,
  showArrow = true,
  showMessage = true,
  loadingLabel = 'Abrindo checkout...'
}: Props) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const [nextStep, setNextStep] = useState<'account' | 'documents' | null>(null);
  const accountType = planId === 'corretor' ? 'corretor' : 'imobiliaria';
  const next = encodeURIComponent('/planos?plan=' + planId + '#planos');
  const signupHref = '/login?mode=signup&account=' + accountType + '&plan=' + planId + '&next=' + next;

  async function handleClick() {
    setNextStep(null);
    setLoading(true);
    setMessage('');

    try {
      const response = await fetch('/api/professional-plans/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId })
      });
      const payload = await response.json();

      if (response.status === 401 || ((response.status === 400 || response.status === 403) && !showMessage)) {
        window.location.href = signupHref;
        return;
      }

      if (response.status === 409) {
        window.location.href = '/mi-cuenta/perfil#assinatura';
        return;
      }

      if (response.status === 403) {
        setNextStep('account');
        setMessage('Para assinar este plano, entre com uma conta de ' + (accountType === 'corretor' ? 'corretor' : 'imobiliária') + '.');
        return;
      }

      if (response.status === 400 && payload.code === 'documents') {
        setNextStep('documents');
        setMessage(payload.error);
        return;
      }

      if (response.status === 400 || payload.code === 'profile_unavailable') {
        setMessage(payload.error || 'Confira os dados da sua conta.');
        return;
      }

      if (!response.ok || !payload.initPoint) {
        if (showMessage) {
          setMessage('Não foi possível iniciar o checkout agora.');
        }
        return;
      }

      window.location.href = payload.initPoint;
    } catch {
      if (showMessage) {
        setMessage('Não foi possível iniciar o checkout agora.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        className={
          className ??
          'inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-ocean-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-ocean-800 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-60'
        }
      >
        {showRepeatIcon ? <Repeat className="h-4 w-4" /> : null}
        {loading ? loadingLabel : children}
        {showArrow ? <ArrowRight className="h-4 w-4" /> : null}
      </button>
      {showMessage && message && (
        <p role="status" className="text-xs font-semibold text-slate-600 dark:text-slate-300">
          {message}{' '}
          {nextStep === 'documents' ? (
            <a href="/mi-cuenta/perfil#documentos" className="text-ocean-700 underline dark:text-ocean-200">Completar dados da conta</a>
          ) : nextStep === 'account' ? <a href={signupHref} className="text-ocean-700 underline dark:text-ocean-200">Entrar ou criar conta</a> : <a href={fallbackHref} target="_blank" rel="noreferrer" className="text-ocean-700 underline">
            Falar com a Potilar
          </a>}
        </p>
      )}
    </div>
  );
}

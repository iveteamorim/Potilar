import { readAdminReturnSession } from '@/lib/adminReturnSession';
import { returnToAdmin } from '@/app/admin/corretores/actions';

export default function AdminReturnBanner() {
  const session = readAdminReturnSession();
  if (!session) return null;

  return (
    <>
      <div className="h-16" aria-hidden="true" />
      <div className="fixed inset-x-0 bottom-0 z-[60] border-t border-amber-300 bg-amber-50 px-4 py-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-semibold text-amber-950">
            Preparando a conta de {session.name}. O que você editar fica no painel desse corretor.
          </p>
          <form action={returnToAdmin}>
            <button type="submit" className="h-10 rounded-2xl bg-[#07194A] px-4 text-sm font-semibold text-white">
              Voltar ao admin
            </button>
          </form>
        </div>
      </div>
    </>
  );
}

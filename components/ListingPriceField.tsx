import { canRequestPrice } from '@/lib/listingPrice';

export default function ListingPriceField({ accountType, price, setPrice, onRequest, setOnRequest }: {
  accountType: string; price: string; setPrice: (value: string) => void;
  onRequest: boolean; setOnRequest: (value: boolean) => void;
}) {
  const professional = canRequestPrice(accountType);
  const field = 'w-full min-w-0 rounded-2xl border border-sand-200 bg-white px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-900';
  return <div className="min-w-0 space-y-1.5">
    {professional && <select aria-label="Tipo de preço" className={field}
      value={onRequest ? 'request' : 'amount'} onChange={event => setOnRequest(event.target.value === 'request')}>
      <option value="amount">Informar preço</option>
      <option value="request">Sob consulta</option>
    </select>}
    {(!professional || !onRequest) && <input aria-label="Preço em reais" inputMode="numeric"
      value={price} onChange={event => setPrice(event.target.value)} placeholder="Preço (R$)" className={field} />}
  </div>;
}

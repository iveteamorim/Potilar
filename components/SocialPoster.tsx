import type { ListingMaterialPayload } from '@/lib/listingMaterial';
import ListingQrCode from './ListingQrCode';

type Props = { agency?: boolean; material: ListingMaterialPayload; image: string; position: number };

export default function SocialPoster({ agency, material, image, position }: Props) {
  const title = agency ? material.headline : material.neighborhood || material.headline;
  const intent = material.intent === 'VENDE-SE' ? 'VENDA' : material.intent === 'ALUGA-SE' ? 'ALUGUEL' : material.intent;
  const details = material.specs.slice(0, 3).map(({ value, label }) => [value, label].filter(Boolean).join(' ')).join('  •  ');
  const price = material.price === 'CONSULTE' ? 'Sob consulta' : material.price.replace(/^R\$\s*/, 'R$ ');
  const registration = material.creci?.replace(/^creci\s*/i, '');
  const place = agency
    ? [material.neighborhood, material.location.replace(/ - RN$/, '/RN')].filter(Boolean).join(' · ')
    : material.location.replace(/ - RN$/, ' · RN');

  return (
    <div className={agency ? "social-art social-agency" : "social-art"}>
      <div className="social-photo">
        {image && <img src={image} alt="" style={{ objectPosition: `${position}% center` }} />}
        {!agency && <span className="social-badge">{intent}</span>}
        <div className="social-place">
          <strong style={{ fontSize: Math.min(46, Math.max(22, 810 / title.length)) }}>{title}</strong>
          <span style={{ fontSize: Math.min(15, 790 / place.length) }}>{place}</span>
        </div>
      </div>
      <div className="social-strip">
        <div className="social-info">
          <strong style={{ fontSize: Math.min(47, 490 / price.length) }}>{price}</strong>
          {details && <div style={{ fontSize: Math.min(16, 562 / details.length) }}>{details}</div>}
          {agency && (material.advertiserName || registration) && (
            <section className="social-agent">
              {material.advertiserName && <b style={{ fontSize: Math.min(21, Math.max(10, (registration ? 255 : 440) / material.advertiserName.length)) }}>{material.advertiserName}</b>}
              {registration && <span>CRECI {registration}</span>}
            </section>
          )}
        </div>
        <div className="social-link">
          {agency && <small>Publicado em</small>}
          <div className="social-code">
            <ListingQrCode value={material.publicUrl} size={420} logoSrc="" />
          </div>
          <span>Veja o imóvel</span>
          <svg width="132" height="30" viewBox="0 0 264 60" aria-label="PotiLar" role="img">
            <path d="M6 33a22 22 0 0 1 43-7" stroke="#ffb400" strokeWidth="4" fill="none" />
            <path fill="white" d="M0 39 28 16l12 10v-6h5v10l12 9h-8L28 23 8 39zm23-6h4v4h-4zm6 0h4v4h-4zm-6 6h4v4h-4zm6 0h4v4h-4zM1 43q12-4 27 2t28 0q-10 10-29 4T1 43" />
            <path fill="#79c82b" d="M29 45q16-10 29-3-7-1-14 3t-15 0" />
            <text x="66" y="41" fill="white" fontFamily="Arial, sans-serif" fontSize="42" fontWeight="900" textLength="196" lengthAdjust="spacingAndGlyphs">POTI<tspan fill="#79c82b">LAR</tspan></text>
            <text x="68" y="55" fill="white" fontFamily="Arial, sans-serif" fontSize="7" fontWeight="700" textLength="192" lengthAdjust="spacingAndGlyphs">IMÓVEIS NO RIO GRANDE DO NORTE</text>
          </svg>
        </div>
      </div>
    </div>
  );
}

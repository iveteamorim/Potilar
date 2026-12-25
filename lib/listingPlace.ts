// Require explicit city and beach in the address, never infer from a nearby landmark.
export function listingPlace(location: string, neighborhood?: string | null) {
  if (/^(Natal|N[ií]sia Floresta)(?:,?\s*RN)?$/i.test(location.trim()) &&
      /^Praia de Barreta,\s*N[ií]sia Floresta(?:\s*[/,-]\s*RN)?\.?$/i.test(neighborhood?.trim() || '')) {
    return { location: 'Nísia Floresta', neighborhood: 'Praia de Barreta' };
  }
  return { location, neighborhood };
}

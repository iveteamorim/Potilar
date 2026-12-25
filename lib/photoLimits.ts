export const FREE_PHOTO_LIMIT = 10;
export const PROFESSIONAL_PHOTO_LIMIT = 15;

export function photoLimitFor(accountType?: string | null, kind?: string | null) {
  const professional = accountType === 'corretor' || accountType === 'imobiliaria';
  return professional && (kind === 'plan' || kind === 'avulso')
    ? PROFESSIONAL_PHOTO_LIMIT : FREE_PHOTO_LIMIT;
}

// Existing galleries may be reordered or reduced without losing photos.
export function validGallery(next: string[], previous: string[], limit: number) {
  if (next.length <= limit) return true;
  const remaining = previous.slice();
  return next.every(url => {
    const index = remaining.indexOf(url);
    if (index < 0) return false;
    remaining.splice(index, 1);
    return true;
  });
}

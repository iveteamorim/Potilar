import { redirect } from 'next/navigation';
import { getPublicProfilePath } from '@/lib/publicProfile';

export default async function BrokerShowcaseAlias({ params }: { params: { slug: string } }) {
  const { slug } = await params;
  redirect(getPublicProfilePath(slug));
}

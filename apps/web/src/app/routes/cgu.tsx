import { createFileRoute } from '@tanstack/react-router';
import { TermsOfUse } from '@/features/legal/components/TermsOfUse';
import { seo } from '@/lib/seo';

export const Route = createFileRoute('/cgu')({
  head: () => seo({ title: 'Conditions générales d’utilisation', path: '/cgu' }),
  component: TermsOfUse,
});

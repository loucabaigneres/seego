import { createFileRoute } from '@tanstack/react-router';
import { EmailsPage } from '@/features/emails/components/EmailsPage';
import { type EmailTab, isEmailTab } from '@/features/emails/lib/labels';

export const Route = createFileRoute('/_authed/emails')({
  validateSearch: (search: Record<string, unknown>): { onglet?: EmailTab } =>
    isEmailTab(search.onglet) ? { onglet: search.onglet } : {},
  component: EmailsRoute,
});

function EmailsRoute() {
  const { onglet = 'templates' } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <EmailsPage
      tab={onglet}
      onTabChange={(tab) =>
        void navigate({ search: tab === 'templates' ? {} : { onglet: tab }, replace: true })
      }
    />
  );
}

import { BarChart3, CircleAlert, FileText, Megaphone, Users, Vote } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AudienceCard } from '@/features/emails/components/AudienceCard';
import { BroadcastsCard } from '@/features/emails/components/BroadcastsCard';
import { NewsletterDataCard } from '@/features/emails/components/NewsletterDataCard';
import { PollsCard } from '@/features/emails/components/PollsCard';
import { TemplatesCard } from '@/features/emails/components/TemplatesCard';
import { useAudience } from '@/features/emails/hooks/useAudience';
import { EMAIL_TABS, type EmailTab } from '@/features/emails/lib/labels';

const TAB_ICONS = {
  templates: FileText,
  campagnes: Megaphone,
  audience: Users,
  sondages: Vote,
  donnees: BarChart3,
} satisfies Record<EmailTab, unknown>;

/** Newsletter back-office, one tab per sub-section (the open tab lives in the URL). */
export function EmailsPage({
  tab,
  onTabChange,
}: {
  tab: EmailTab;
  onTabChange: (tab: EmailTab) => void;
}) {
  const { overview } = useAudience();
  const campaignsEnabled = overview.data?.syncEnabled ?? false;
  const recipients = overview.data?.audience?.subscribed ?? null;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="type-section">Emails</h1>
        <p className="text-sm text-muted-foreground">
          Newsletter de la waitlist
          {recipients !== null && ` · ${recipients} abonné${recipients > 1 ? 's' : ''}`}
        </p>
      </div>

      {!campaignsEnabled && overview.isSuccess && (
        <Alert>
          <CircleAlert />
          <AlertDescription>
            Campagnes désactivées sur cet environnement (RESEND_WAITLIST_SEGMENT_ID absent) : tu
            peux préparer des mails et t’envoyer des tests.
          </AlertDescription>
        </Alert>
      )}

      <Tabs value={tab} onValueChange={(value) => onTabChange(value as EmailTab)}>
        <TabsList variant="line">
          {EMAIL_TABS.map(({ value, label }) => {
            const Icon = TAB_ICONS[value];
            return (
              <TabsTrigger key={value} value={value}>
                <Icon data-icon="inline-start" />
                {label}
              </TabsTrigger>
            );
          })}
        </TabsList>
        <TabsContent value="templates" className="pt-4">
          <TemplatesCard campaignsEnabled={campaignsEnabled} />
        </TabsContent>
        <TabsContent value="campagnes" className="pt-4">
          <BroadcastsCard campaignsEnabled={campaignsEnabled} recipients={recipients} />
        </TabsContent>
        <TabsContent value="audience" className="pt-4">
          <AudienceCard />
        </TabsContent>
        <TabsContent value="sondages" className="pt-4">
          <PollsCard />
        </TabsContent>
        <TabsContent value="donnees" className="pt-4">
          <NewsletterDataCard />
        </TabsContent>
      </Tabs>
    </div>
  );
}

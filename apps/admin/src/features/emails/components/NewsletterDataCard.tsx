import { ErrorState } from '@/components/QueryState';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useLeaderboard, useWeekData } from '@/features/emails/hooks/useNewsletter';
import { plural } from '@/features/emails/lib/labels';

function WeekData() {
  const query = useWeekData();
  if (query.isPending) return <Skeleton className="h-32" />;
  if (query.isError) {
    return (
      <ErrorState
        description="Impossible de charger les données de la semaine."
        onRetry={() => void query.refetch()}
      />
    );
  }
  const { top5, figures } = query.data;
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="flex flex-col gap-2">
        <h3 className="font-medium">Top 5 des 7 derniers jours</h3>
        {top5.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun like cette semaine.</p>
        ) : (
          <ol className="flex flex-col gap-1 text-sm">
            {top5.map((place, i) => (
              <li key={`${place.name}-${i}`}>
                {i + 1}. <span className="font-medium">{place.name}</span>
                {place.city && <span className="text-muted-foreground"> · {place.city}</span>}
                <span className="text-muted-foreground"> · {plural(place.likes, 'like')}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="font-medium">Idées de chiffre de la semaine</h3>
        <ul className="flex flex-col gap-1 text-sm">
          {figures.map((figure) => (
            <li key={figure.label}>
              <span className="font-medium">{figure.value}</span> {figure.label}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Leaderboard() {
  const query = useLeaderboard();
  if (query.isPending) return <Skeleton className="h-32" />;
  if (query.isError) {
    return (
      <ErrorState
        description="Impossible de charger le classement."
        onRetry={() => void query.refetch()}
      />
    );
  }
  const { members, referrers, referrals, top } = query.data;
  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-medium">Classement du parrainage</h3>
      <p className="text-sm text-muted-foreground">
        {plural(referrals, 'compte')} créé{referrals > 1 ? 's' : ''} via un lien perso, par{' '}
        {plural(referrers, 'parrain')} sur {plural(members, 'inscrit')}. Chaque mail montre à
        l’abonné son rang ({'{{{contact.referral_summary}}}'}) et son lien (
        {'{{{contact.referral_url}}}'}), mis à jour à chaque création de campagne.
      </p>
      {top.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">Rang</TableHead>
              <TableHead>Inscrit</TableHead>
              <TableHead className="text-right">Comptes créés</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {top.map((entry) => (
              <TableRow key={entry.email}>
                <TableCell>{entry.rank}</TableCell>
                <TableCell>{entry.email}</TableCell>
                <TableCell className="text-right">{entry.referrals}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

/** What the newsletters are built from: data of the week and the referral leaderboard. */
export function NewsletterDataCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Données de la newsletter</CardTitle>
        <CardDescription>
          Calculées sur les swipes de l’app (invités compris). Elles sont injectées dans les mails
          quand tu rédiges une newsletter.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-8">
        <WeekData />
        <Leaderboard />
      </CardContent>
    </Card>
  );
}

import { CircleAlert, CircleCheck, RefreshCw } from 'lucide-react';
import { ErrorState } from '@/components/QueryState';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { useCatalog } from '@/features/catalog/hooks/useCatalog';
import { formatDateTime } from '@/lib/format';

/** The places shown in the app: what the API has in memory, and a button to read them again. */
export function CatalogPage() {
  const { status, refresh } = useCatalog();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="type-section">Catalogue</h1>
        <p className="text-sm text-muted-foreground">Lieux proposés dans l’app</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Lieux en mémoire</CardTitle>
          <CardDescription>
            L’API garde le catalogue en mémoire pendant 24 h. Après un ajout de lieux en base,
            actualise-le pour les voir tout de suite dans l’app.
          </CardDescription>
          <CardAction>
            <Button
              variant="outline"
              size="sm"
              disabled={refresh.isPending}
              onClick={() => refresh.mutate()}
            >
              {refresh.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <RefreshCw data-icon="inline-start" />
              )}
              Actualiser le catalogue
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {refresh.isSuccess && (
            <Alert>
              <CircleCheck />
              <AlertDescription>Catalogue actualisé.</AlertDescription>
            </Alert>
          )}
          {refresh.isError && (
            <Alert variant="destructive">
              <CircleAlert />
              <AlertDescription>
                L’actualisation a échoué, l’app garde le catalogue précédent. Réessaie dans un
                instant.
              </AlertDescription>
            </Alert>
          )}

          {status.isPending ? (
            <Skeleton className="h-12" />
          ) : status.isError ? (
            <ErrorState
              description="Impossible de charger l’état du catalogue."
              onRetry={() => void status.refetch()}
            />
          ) : status.data ? (
            <dl className="flex flex-wrap gap-x-12 gap-y-4">
              <div className="flex flex-col gap-1">
                <dt className="text-xs text-muted-foreground">Lieux</dt>
                <dd className="text-2xl font-semibold tabular-nums">
                  {status.data.places.toLocaleString('fr-FR')}
                </dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-xs text-muted-foreground">Dernière lecture en base</dt>
                <dd className="text-2xl font-semibold tabular-nums">
                  {formatDateTime(status.data.loadedAt)}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">
              Rien en mémoire pour l’instant : le catalogue sera lu à la prochaine visite de l’app.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

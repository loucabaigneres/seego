import { ErrorState } from '@/components/QueryState';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { AddCreatorDialog } from '@/features/creators/components/AddCreatorDialog';
import { ApproveApplicationDialog } from '@/features/creators/components/ApproveApplicationDialog';
import { RejectApplicationDialog } from '@/features/creators/components/RejectApplicationDialog';
import { RevokeCreatorDialog } from '@/features/creators/components/RevokeCreatorDialog';
import { useCreators } from '@/features/creators/hooks/useCreators';
import { socialLinkList } from '@/features/creators/lib/creators';
import { formatDateTime } from '@/lib/format';

function LoadingRows() {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-9" />
      ))}
    </div>
  );
}

function NothingYet({ title, description }: { title: string; description: string }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

export function CreatorsPage() {
  const { list, applications, approve, reject, grant, revoke } = useCreators();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="type-section">Créateurs</h1>
          <p className="text-sm text-muted-foreground">
            Candidatures à traiter et comptes ayant l’espace créateur
          </p>
        </div>
        <AddCreatorDialog grant={grant} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Candidatures à traiter</CardTitle>
          <CardDescription>Envoyées depuis l’onglet Profil de l’app, les plus anciennes d’abord</CardDescription>
        </CardHeader>
        <CardContent>
          {applications.isPending ? (
            <LoadingRows />
          ) : applications.isError ? (
            <ErrorState
              description="Impossible de charger les candidatures."
              onRetry={() => void applications.refetch()}
            />
          ) : applications.data.length === 0 ? (
            <NothingYet title="Aucune candidature" description="Tout est traité pour l’instant." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reçue</TableHead>
                  <TableHead>Compte</TableHead>
                  <TableHead>Handle</TableHead>
                  <TableHead>Réseaux</TableHead>
                  <TableHead>Message</TableHead>
                  <TableHead className="w-0" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {applications.data.map((application) => (
                  <TableRow key={application.id}>
                    <TableCell className="whitespace-nowrap">
                      {formatDateTime(application.createdAt)}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{application.name}</div>
                      <div className="text-muted-foreground">{application.email}</div>
                    </TableCell>
                    <TableCell>@{application.handle}</TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        {socialLinkList(application.socialLinks).map((link) => (
                          <a
                            key={link.label}
                            href={link.url}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="underline underline-offset-2"
                          >
                            {link.label}
                          </a>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-sm whitespace-pre-wrap">{application.message}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-2">
                        <RejectApplicationDialog application={application} reject={reject} />
                        <ApproveApplicationDialog application={application} approve={approve} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Créateurs</CardTitle>
          <CardDescription>Comptes ayant l’espace créateur</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {list.isPending ? (
            <LoadingRows />
          ) : list.isError ? (
            <ErrorState
              description="Impossible de charger les créateurs."
              onRetry={() => void list.refetch()}
            />
          ) : (
            <>
              {list.data.creators.length === 0 ? (
                <NothingYet
                  title="Aucun créateur"
                  description="Valide une candidature ou ajoute un créateur directement."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Handle</TableHead>
                      <TableHead>Compte</TableHead>
                      <TableHead>Depuis</TableHead>
                      <TableHead className="w-0" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {list.data.creators.map((creator) => (
                      <TableRow key={creator.userId}>
                        <TableCell className="font-medium">@{creator.handle}</TableCell>
                        <TableCell>
                          <div>{creator.name}</div>
                          <div className="text-muted-foreground">{creator.email}</div>
                        </TableCell>
                        <TableCell>{formatDateTime(creator.since)}</TableCell>
                        <TableCell className="text-right">
                          <RevokeCreatorDialog creator={creator} revoke={revoke} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}

              <div className="flex flex-col gap-2">
                <h2 className="type-label">Historique</h2>
                {list.data.events.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucun changement enregistré.</p>
                ) : (
                  <ul className="flex flex-col gap-2 text-sm">
                    {list.data.events.map((event) => (
                      <li key={event.id} className="flex flex-wrap items-center gap-2">
                        <span className="text-muted-foreground">{formatDateTime(event.createdAt)}</span>
                        {event.action === 'grant' ? (
                          <Badge variant="success">Ajout</Badge>
                        ) : (
                          <Badge variant="secondary">Retrait</Badge>
                        )}
                        <span className="font-medium">{event.targetEmail}</span>
                        <span className="text-muted-foreground">par {event.actorEmail ?? '—'}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

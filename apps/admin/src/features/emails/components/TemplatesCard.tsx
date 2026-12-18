import { Link, useNavigate } from '@tanstack/react-router';
import {
  CircleAlert,
  CircleCheck,
  ExternalLink,
  PenLine,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { ErrorState } from '@/components/QueryState';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { CreateBroadcastDialog } from '@/features/emails/components/CreateBroadcastDialog';
import { useEmailTemplates } from '@/features/emails/hooks/useEmailTemplates';
import { useCreateEdition, useRemoveEdition } from '@/features/emails/hooks/useNewsletter';
import {
  BLOCK_LABELS,
  type EmailTemplate,
  friendlyName,
  MODELS,
  resendTemplateUrl,
  TEMPLATE_FOLDERS,
  TEMPLATE_STATUS,
  type TemplateFolder,
} from '@/features/emails/lib/labels';
import { formatDateTime } from '@/lib/format';

type FolderFilter = 'tous' | TemplateFolder;
type StateFilter = 'tous' | 'prets' | 'a-completer' | 'programmes';

const STATE_OPTIONS: { value: StateFilter; label: string }[] = [
  { value: 'tous', label: 'Tous les états' },
  { value: 'prets', label: 'Prêts à envoyer' },
  { value: 'a-completer', label: 'À compléter' },
  { value: 'programmes', label: 'Programmés' },
];

const FOLDER_BADGE: Record<TemplateFolder, 'default' | 'secondary' | 'outline' | 'success'> = {
  'a-envoyer': 'default',
  modele: 'outline',
  envoye: 'secondary',
  automatique: 'outline',
};

const folderLabel = (folder: TemplateFolder) =>
  TEMPLATE_FOLDERS.find((f) => f.folder === folder)?.label ?? folder;

const today = () => new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });

/** Copies a model into a new draft and opens it in the editor. */
function PrepareEdition({ template }: { template: EmailTemplate }) {
  const navigate = useNavigate();
  const create = useCreateEdition();
  const short = MODELS[template.title]?.short ?? template.title;
  return (
    <Button
      size="sm"
      disabled={create.isPending}
      title={create.isError ? create.error.message : undefined}
      onClick={() =>
        create.mutate(
          { modelId: template.id, title: `${short} · ${today()}` },
          {
            onSuccess: ({ id }) =>
              void navigate({ to: '/emails/$templateId', params: { templateId: id } }),
          },
        )
      }
    >
      {create.isPending ? (
        <Spinner data-icon="inline-start" />
      ) : (
        <PenLine data-icon="inline-start" />
      )}
      Préparer une édition
    </Button>
  );
}

function DeleteDraft({ template }: { template: EmailTemplate }) {
  const remove = useRemoveEdition();
  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button variant="ghost" size="icon-sm" aria-label={`Supprimer ${template.title}`} />
        }
      >
        <Trash2 />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Supprimer ce brouillon ?</DialogTitle>
          <DialogDescription>
            « {friendlyName(template.title)} » sera effacé de Resend. Rien n’a été envoyé.
          </DialogDescription>
        </DialogHeader>
        {remove.isError && (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>{remove.error.message}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Garder</DialogClose>
          <Button
            variant="destructive"
            disabled={remove.isPending}
            onClick={() => remove.mutate({ templateId: template.id })}
          >
            {remove.isPending && <Spinner data-icon="inline-start" />}
            Supprimer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Every Resend template, filtered by folder, state and text. */
export function TemplatesCard({ campaignsEnabled }: { campaignsEnabled: boolean }) {
  const { query, sendTest, createBroadcast } = useEmailTemplates();
  const testingId = sendTest.isPending ? sendTest.variables.templateId : null;

  const [folder, setFolder] = useState<FolderFilter>('tous');
  const [state, setState] = useState<StateFilter>('tous');
  const [search, setSearch] = useState('');

  const all = query.data?.templates ?? [];
  const count = (f: FolderFilter) =>
    f === 'tous' ? all.length : all.filter((t) => t.folder === f).length;
  const needle = search.trim().toLowerCase();
  const visible = all
    .filter((t) => folder === 'tous' || t.folder === folder)
    .filter((t) => {
      if (state === 'tous') return true;
      if (state === 'programmes') return t.scheduledAt !== null;
      // Ready or not only makes sense for what is still to send.
      if (t.folder !== 'a-envoyer' || t.scheduledAt) return false;
      return (t.broadcastIssues.length === 0) === (state === 'prets');
    })
    .filter(
      (t) =>
        !needle ||
        `${t.title} ${friendlyName(t.title)} ${t.subject ?? ''}`.toLowerCase().includes(needle),
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Templates</CardTitle>
        <CardDescription>
          Tous les mails de Resend. Prépare une édition depuis un modèle, complète-la dans
          l’éditeur, puis envoie-la ou programme-la.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            variant="outline"
            size="sm"
            spacing={0}
            value={[folder]}
            onValueChange={(value) => {
              const next = value[0] as FolderFilter | undefined;
              if (next) setFolder(next);
            }}
            aria-label="Filtrer par dossier"
          >
            <ToggleGroupItem value="tous">Tous ({count('tous')})</ToggleGroupItem>
            {TEMPLATE_FOLDERS.map(({ folder: f, label }) => (
              <ToggleGroupItem key={f} value={f}>
                {label} ({count(f)})
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Select
            items={STATE_OPTIONS}
            value={state}
            onValueChange={(value) => value !== null && setState(value)}
          >
            <SelectTrigger aria-label="Filtrer par état" size="sm" className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {STATE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <InputGroup className="w-56">
            <InputGroupInput
              type="search"
              placeholder="Rechercher un mail"
              aria-label="Rechercher un mail"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
          </InputGroup>
        </div>

        {folder !== 'tous' && (
          <p className="text-sm text-muted-foreground">
            {TEMPLATE_FOLDERS.find((f) => f.folder === folder)?.description}
          </p>
        )}

        {sendTest.isSuccess && (
          <Alert>
            <CircleCheck />
            <AlertDescription>
              Test envoyé à {sendTest.data.to}. Le rang et les liens perso ne sont remplis que dans
              une vraie campagne.
            </AlertDescription>
          </Alert>
        )}
        {sendTest.isError && (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>{sendTest.error.message}</AlertDescription>
          </Alert>
        )}

        {query.isPending ? (
          <div className="flex flex-col gap-2">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : query.isError ? (
          <ErrorState
            description="Impossible de charger les templates Resend."
            onRetry={() => void query.refetch()}
          />
        ) : visible.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyTitle>Aucun mail</EmptyTitle>
              <EmptyDescription>Aucun template ne correspond à ces filtres.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mail</TableHead>
                <TableHead>Dossier</TableHead>
                <TableHead>État</TableHead>
                <TableHead>Modifié</TableHead>
                <TableHead className="w-0" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((template) => {
                const ready = template.broadcastIssues.length === 0;
                const disabledReason = !campaignsEnabled
                  ? 'Campagnes désactivées sur cet environnement'
                  : ready
                    ? null
                    : template.broadcastIssues.join(' · ');
                return (
                  <TableRow key={template.id}>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-medium">{friendlyName(template.title)}</span>
                        <span className="text-xs text-muted-foreground">
                          {template.subject ?? 'Pas d’objet'}
                        </span>
                        {template.blocks.length > 0 && (
                          <span className="text-xs text-muted-foreground">
                            Données : {template.blocks.map((b) => BLOCK_LABELS[b]).join(', ')}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={FOLDER_BADGE[template.folder]}>
                        {folderLabel(template.folder)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {template.folder === 'a-envoyer' ? (
                        template.scheduledAt ? (
                          <Badge variant="secondary">
                            Programmé · {formatDateTime(template.scheduledAt)}
                          </Badge>
                        ) : ready ? (
                          <Badge variant="success">Prêt</Badge>
                        ) : (
                          <Badge variant="outline" title={template.broadcastIssues.join(' · ')}>
                            À compléter
                          </Badge>
                        )
                      ) : (
                        <Badge variant={TEMPLATE_STATUS[template.status].variant}>
                          {TEMPLATE_STATUS[template.status].label}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDateTime(template.updatedAt)}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        {template.folder === 'modele' && <PrepareEdition template={template} />}
                        {template.folder === 'a-envoyer' && (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              nativeButton={false}
                              render={
                                <Link
                                  to="/emails/$templateId"
                                  params={{ templateId: template.id }}
                                />
                              }
                            >
                              <PenLine data-icon="inline-start" />
                              {template.scheduledAt ? 'Voir' : 'Modifier'}
                            </Button>
                            {!template.scheduledAt && (
                              <CreateBroadcastDialog
                                template={template}
                                createBroadcast={createBroadcast}
                                disabledReason={disabledReason}
                              />
                            )}
                          </>
                        )}
                        {template.folder !== 'modele' && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            disabled={template.status !== 'published' || sendTest.isPending}
                            aria-label="M’envoyer un test"
                            title={
                              template.status !== 'published'
                                ? 'Publie le mail pour l’envoyer en test'
                                : 'M’envoyer un test'
                            }
                            onClick={() => sendTest.mutate({ templateId: template.id })}
                          >
                            {testingId === template.id ? <Spinner /> : <Send />}
                          </Button>
                        )}
                        {template.folder === 'a-envoyer' && !template.scheduledAt && (
                          <DeleteDraft template={template} />
                        )}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          nativeButton={false}
                          aria-label={`Ouvrir ${template.title} sur Resend`}
                          render={
                            <a
                              href={resendTemplateUrl(template.id)}
                              target="_blank"
                              rel="noreferrer"
                            />
                          }
                        >
                          <ExternalLink />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

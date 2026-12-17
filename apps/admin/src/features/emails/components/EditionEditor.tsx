import { Link, useNavigate } from '@tanstack/react-router';
import {
  ArrowLeft,
  CalendarClock,
  CircleAlert,
  CircleCheck,
  Plus,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { type SubmitEvent, useEffect, useRef, useState } from 'react';
import { ErrorState } from '@/components/QueryState';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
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
import { Textarea } from '@/components/ui/textarea';
import { CancelScheduleDialog } from '@/features/emails/components/CancelScheduleDialog';
import { ScheduleDialog } from '@/features/emails/components/ScheduleDialog';
import { useAudience } from '@/features/emails/hooks/useAudience';
import { useEdition, usePolls, useWeekData } from '@/features/emails/hooks/useNewsletter';
import {
  BROADCAST_CONFIRMATION_WORD,
  type Edition,
  type EditionField,
  FIELD_GUIDE,
  friendlyName,
} from '@/features/emails/lib/labels';
import { formatFullDateTime } from '@/lib/format';

const TODO = '[À compléter';
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

type Mutations = Omit<ReturnType<typeof useEdition>, 'query'>;
type Figure = { value: string; label: string };

/** One thing to write, as a question with an example. */
function Question({
  id,
  label,
  example,
  hint,
  multiline,
  value,
  onChange,
  optional,
}: {
  id: string;
  label: string;
  example?: string;
  hint?: string;
  multiline: boolean;
  value: string;
  onChange: (value: string) => void;
  optional?: boolean;
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>
        {label}
        {optional && <span className="font-normal text-muted-foreground">(si tu veux)</span>}
      </FieldLabel>
      {multiline ? (
        <Textarea
          id={id}
          rows={4}
          placeholder={example}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <Input
          id={id}
          placeholder={example}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      <div className="flex flex-wrap items-center gap-x-3">
        {hint && <FieldDescription>{hint}</FieldDescription>}
        {example && !value && (
          <Button
            type="button"
            variant="link"
            size="xs"
            className="px-0"
            onClick={() => onChange(example)}
          >
            <Sparkles data-icon="inline-start" />
            Utiliser l’exemple
          </Button>
        )}
      </div>
    </Field>
  );
}

function FieldQuestion({
  field,
  value,
  onChange,
}: {
  field: EditionField;
  value: string;
  onChange: (value: string) => void;
}) {
  const guide = FIELD_GUIDE[field.hint];
  // A long expected answer gets a text area, a name or a city a single line.
  const multiline = field.kind === 'text' && (guide?.example ?? field.hint).length > 40;
  return (
    <Question
      id={`field-${field.index}`}
      label={guide?.label ?? capitalize(field.hint)}
      example={guide?.example}
      hint={
        field.kind === 'image'
          ? 'Adresse d’une image en ligne (https://…).'
          : field.kind === 'url'
            ? 'Adresse complète (https://…).'
            : field.optional
              ? 'Laisse vide pour ne pas en parler.'
              : multiline
                ? 'Entrée pour aller à la ligne.'
                : undefined
      }
      multiline={multiline}
      optional={field.optional}
      value={value}
      onChange={onChange}
    />
  );
}

/** A group of questions, titled like the part of the e-mail it fills. */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h2>
      <FieldGroup>{children}</FieldGroup>
    </section>
  );
}

function SendDialog({
  title,
  disabledReason,
  recipients,
  send,
  onSend,
}: {
  title: string;
  disabledReason: string | null;
  recipients: number | null;
  send: Mutations['send'];
  onSend: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState('');
  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    setWord('');
    send.reset();
  };
  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSend();
  };
  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={<Button disabled={disabledReason !== null} title={disabledReason ?? undefined} />}
      >
        <Send data-icon="inline-start" />
        Envoyer à tous
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Envoyer pour de vrai ?</DialogTitle>
          <DialogDescription>
            « {title} » part tout de suite
            {recipients !== null && ` à ${recipients} abonné${recipients > 1 ? 's' : ''}`}. Un mail
            envoyé ne peut pas être annulé.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <FieldGroup>
            {send.isError && (
              <Alert variant="destructive">
                <CircleAlert />
                <AlertDescription>{send.error.message}</AlertDescription>
              </Alert>
            )}
            <Field>
              <FieldLabel htmlFor="send-word">
                Pour confirmer, tape {BROADCAST_CONFIRMATION_WORD}
              </FieldLabel>
              <Input
                id="send-word"
                autoComplete="off"
                value={word}
                onChange={(e) => setWord(e.target.value)}
              />
            </Field>
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>Annuler</DialogClose>
              <Button
                type="submit"
                disabled={word !== BROADCAST_CONFIRMATION_WORD || send.isPending}
              >
                {send.isPending && <Spinner data-icon="inline-start" />}
                Envoyer maintenant
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditionForm({ edition, mutations }: { edition: Edition; mutations: Mutations }) {
  const { preview, save, test, send, schedule } = mutations;
  const navigate = useNavigate();
  const weekData = useWeekData();
  const polls = usePolls();
  const { overview } = useAudience();
  const campaignsEnabled = overview.data?.syncEnabled ?? false;
  const recipients = overview.data?.audience?.subscribed ?? null;

  const [view, setView] = useState<'write' | 'preview'>('write');
  const [subject, setSubject] = useState(edition.subjectTodo ? '' : edition.subject);
  const [values, setValues] = useState<Record<number, string>>(() =>
    Object.fromEntries(edition.fields.map((f) => [f.index, f.value ?? ''])),
  );
  const [mascotWords, setMascotWords] = useState(edition.mascotWords);
  const [figure, setFigure] = useState<Figure | null>(null);
  const [question, setQuestion] = useState(edition.poll?.question ?? '');
  const [answers, setAnswers] = useState(edition.poll?.options ?? ['', '']);
  const [resultsPollId, setResultsPollId] = useState<string | null>(null);

  const has = (key: Edition['blocks'][number]['key']) => edition.blocks.find((b) => b.key === key);
  const chiffre = has('chiffre');
  const sondage = has('sondage');
  const resultat = has('resultat-sondage');

  // Sensible defaults, changed with one click: the first figure idea, the last poll with votes.
  // Decided from the e-mail as it was opened, so an automatic save does not reset them.
  const [openedFilled] = useState(() => ({
    chiffre: Boolean(chiffre?.filled),
    resultat: Boolean(resultat?.filled),
  }));
  const chosenFigure =
    figure ?? (chiffre && !openedFilled.chiffre ? weekData.data?.figures[0] : undefined);
  const lastVoted = polls.query.data?.find((p) => p.total > 0);
  const chosenResults =
    resultsPollId ?? (resultat && !openedFilled.resultat ? lastVoted?.id : undefined);
  const filledAnswers = answers.filter((a) => a.trim());

  const draft = {
    templateId: edition.id,
    ...(subject.trim() ? { subject: subject.trim() } : {}),
    fields: edition.fields.map((f) => ({
      index: f.index,
      hint: f.hint,
      value: values[f.index] ?? '',
    })),
    ...(chosenFigure ? { figure: chosenFigure } : {}),
    ...(sondage && question.trim()
      ? { poll: { question: question.trim(), options: answers } }
      : {}),
    ...(chosenResults ? { resultsPollId: chosenResults } : {}),
    ...(has('wrapped') ? { wrappedYear: new Date().getFullYear() } : {}),
    ...(edition.mascot ? { mascotWords } : {}),
  };
  const draftKey = JSON.stringify(draft);

  // Live preview shortly after each change, automatic save a little later.
  const { mutate: refreshPreview } = preview;
  const { mutate: autosave } = save;
  const savedKey = useRef(draftKey);
  useEffect(() => {
    const draftNow = JSON.parse(draftKey) as typeof draft;
    const previewTimer = setTimeout(() => refreshPreview(draftNow), 500);
    const saveTimer = setTimeout(() => {
      if (savedKey.current === draftKey) return;
      savedKey.current = draftKey;
      autosave(draftNow);
    }, 2000);
    return () => {
      clearTimeout(previewTimer);
      clearTimeout(saveTimer);
    };
  }, [draftKey, refreshPreview, autosave]);

  // Everything to fill, to show progress and block the send until it is done.
  const todo: { label: string; done: boolean }[] = [
    { label: 'l’objet', done: Boolean(subject.trim()) && !subject.includes(TODO) },
    ...edition.fields
      .filter((f) => !f.optional)
      .map((f) => ({
        label: FIELD_GUIDE[f.hint]?.label.toLowerCase() ?? f.hint,
        done: Boolean((values[f.index] ?? '').trim()),
      })),
  ];
  if (chiffre) todo.push({ label: 'le chiffre', done: chiffre.filled || Boolean(chosenFigure) });
  if (sondage) {
    todo.push({
      label: 'le sondage',
      done: sondage.filled || (question.trim().length >= 3 && filledAnswers.length >= 2),
    });
  }
  if (resultat)
    todo.push({ label: 'le résultat du vote', done: resultat.filled || Boolean(chosenResults) });
  const done = todo.filter((t) => t.done).length;
  const missing = todo.filter((t) => !t.done).map((t) => t.label);

  const busy = test.isPending || send.isPending || schedule.isPending;
  const sendDisabled = !campaignsEnabled
    ? 'Envoi à tous désactivé sur cet environnement'
    : missing.length > 0
      ? 'Remplis d’abord tout le mail'
      : null;

  const previewHtml = preview.data?.html.replace('<head>', '<head><base target="_blank" />');
  const pollItems = (polls.query.data ?? []).map((p) => ({
    value: p.id,
    label: `${p.question} (${p.total} vote${p.total > 1 ? 's' : ''})`,
  }));

  return (
    <div className="flex flex-col gap-4 pb-28">
      <div className="flex gap-1 rounded-lg bg-muted p-1 lg:hidden">
        {(['write', 'preview'] as const).map((v) => (
          <Button
            key={v}
            variant={view === v ? 'secondary' : 'ghost'}
            className="flex-1"
            onClick={() => setView(v)}
          >
            {v === 'write' ? 'Écrire' : 'Voir le mail'}
          </Button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)]">
        <Card className={view === 'preview' ? 'hidden lg:flex' : undefined}>
          <CardContent className="flex flex-col gap-8">
            <Section title="Le début du mail">
              <Question
                id="subject"
                label="L’objet du mail"
                example={edition.subjectTodo ? undefined : edition.subject}
                hint="Ce qu’on lit dans la boîte mail, avant d’ouvrir."
                multiline={false}
                value={subject}
                onChange={setSubject}
              />
              {edition.mascot && (
                <div className="flex gap-3">
                  <img
                    src={edition.mascot.imageUrl}
                    alt={edition.mascot.name}
                    className="size-12 shrink-0 rounded-full object-cover"
                  />
                  <div className="flex-1">
                    <Question
                      id="mascot"
                      label={`Le mot de ${edition.mascot.name}`}
                      example={`Salut ! Ici ${edition.mascot.name}. Cette semaine, j’ai repéré des pépites pour toi…`}
                      hint="Une ou deux phrases signées par la mascotte, juste sous le titre."
                      multiline
                      optional
                      value={mascotWords}
                      onChange={setMascotWords}
                    />
                  </div>
                </div>
              )}
            </Section>

            {edition.fields.length > 0 && (
              <Section title="Ce que tu racontes">
                {edition.fields.map((field) => (
                  <FieldQuestion
                    key={field.index}
                    field={field}
                    value={values[field.index] ?? ''}
                    onChange={(value) => setValues((prev) => ({ ...prev, [field.index]: value }))}
                  />
                ))}
              </Section>
            )}

            {(chiffre || sondage || resultat || has('top5') || has('wrapped')) && (
              <Section title="Les données et le vote">
                {(has('top5') || has('wrapped')) && (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <CircleCheck className="size-4 text-success-text" />
                    {has('top5')
                      ? 'Le Top 5 des lieux likés se remplit tout seul.'
                      : 'Les chiffres de l’année se remplissent tout seuls.'}
                  </p>
                )}
                {chiffre && (
                  <Field>
                    <FieldLabel>Le chiffre de la semaine</FieldLabel>
                    <div className="flex flex-col gap-1.5">
                      {(weekData.data?.figures ?? []).map((idea) => {
                        const selected = chosenFigure?.label === idea.label;
                        return (
                          <Button
                            key={idea.label}
                            type="button"
                            variant={selected ? 'secondary' : 'outline'}
                            className="h-auto justify-start whitespace-normal py-2 text-left"
                            onClick={() => setFigure(idea)}
                          >
                            {selected && <CircleCheck data-icon="inline-start" />}
                            <span className="font-semibold">{idea.value}</span> {idea.label}
                          </Button>
                        );
                      })}
                    </div>
                    <FieldDescription>Choisis celui qui t’étonne le plus.</FieldDescription>
                  </Field>
                )}
                {sondage && (
                  <Field>
                    <FieldLabel htmlFor="poll-question">La question à faire voter</FieldLabel>
                    <Input
                      id="poll-question"
                      placeholder="Lisbonne ou Porto pour un week-end ?"
                      maxLength={140}
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                    />
                    {answers.map((answer, i) => (
                      <div key={i} className="flex gap-2">
                        <Input
                          aria-label={`Réponse ${i + 1}`}
                          placeholder={['Lisbonne', 'Porto', 'Les deux', 'Aucune'][i]}
                          maxLength={60}
                          value={answer}
                          onChange={(e) =>
                            setAnswers(answers.map((a, j) => (j === i ? e.target.value : a)))
                          }
                        />
                        {answers.length > 2 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Retirer la réponse ${i + 1}`}
                            onClick={() => setAnswers(answers.filter((_, j) => j !== i))}
                          >
                            <X />
                          </Button>
                        )}
                      </div>
                    ))}
                    {answers.length < 4 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="self-start"
                        onClick={() => setAnswers([...answers, ''])}
                      >
                        <Plus data-icon="inline-start" />
                        Ajouter une réponse
                      </Button>
                    )}
                    <FieldDescription>
                      Chaque réponse devient un bouton dans le mail.
                    </FieldDescription>
                  </Field>
                )}
                {resultat && (
                  <Field>
                    <FieldLabel htmlFor="results">Le vote dont tu annonces le résultat</FieldLabel>
                    <Select
                      items={pollItems}
                      value={chosenResults ?? null}
                      onValueChange={(next) => next !== null && setResultsPollId(next)}
                    >
                      <SelectTrigger id="results" className="w-full">
                        <SelectValue
                          placeholder={
                            openedFilled.resultat
                              ? 'Déjà dans le mail'
                              : 'Aucun vote pour l’instant'
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {pollItems.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    <FieldDescription>Le dernier vote est choisi pour toi.</FieldDescription>
                  </Field>
                )}
              </Section>
            )}
          </CardContent>
        </Card>

        <div className={view === 'write' ? 'hidden lg:block' : undefined}>
          <div className="flex flex-col gap-2 lg:sticky lg:top-4">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">Ce que tes abonnés vont recevoir</span>
              {preview.isPending && <Spinner />}
            </div>
            {preview.isError ? (
              <Alert variant="destructive">
                <CircleAlert />
                <AlertDescription>{preview.error.message}</AlertDescription>
              </Alert>
            ) : previewHtml ? (
              <div className="flex flex-col overflow-hidden rounded-lg border">
                <div className="border-b bg-muted px-3 py-2 text-sm">
                  <span className="text-muted-foreground">Objet : </span>
                  {preview.data?.subject}
                </div>
                <iframe
                  title="Aperçu du mail"
                  sandbox="allow-popups allow-popups-to-escape-sandbox"
                  srcDoc={previewHtml}
                  className="h-[70vh] w-full bg-white"
                />
              </div>
            ) : (
              <Skeleton className="h-[70vh]" />
            )}
            <p className="text-xs text-muted-foreground">
              Le rang et le lien de parrainage sont des exemples : chacun verra les siens.
            </p>
          </div>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-10 border-t bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-screen-2xl flex-wrap items-center gap-3 px-6 py-3">
          <div className="flex min-w-48 flex-1 flex-col gap-1">
            <div className="flex items-center gap-2 text-sm">
              <span className="font-medium">
                {missing.length === 0 ? 'Tout est prêt' : `${done} sur ${todo.length} remplis`}
              </span>
              <span className="text-xs text-muted-foreground">
                {save.isPending
                  ? 'Enregistrement…'
                  : save.isError
                    ? `Pas enregistré : ${save.error.message}`
                    : save.isSuccess
                      ? 'Enregistré'
                      : ''}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-muted">
              <div
                className="h-1.5 rounded-full bg-primary transition-all"
                style={{ width: `${Math.round((done / Math.max(todo.length, 1)) * 100)}%` }}
              />
            </div>
            {missing.length > 0 && (
              <span className="truncate text-xs text-muted-foreground">
                Il manque : {missing.join(', ')}
              </span>
            )}
            {test.isSuccess && (
              <span className="text-xs text-muted-foreground">Test envoyé à {test.data.to}.</span>
            )}
            {test.isError && <span className="text-xs text-destructive">{test.error.message}</span>}
          </div>
          <Button variant="outline" disabled={busy} onClick={() => test.mutate(draft)}>
            {test.isPending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <Send data-icon="inline-start" />
            )}
            M’envoyer un test
          </Button>
          <ScheduleDialog
            title={friendlyName(edition.title)}
            disabledReason={sendDisabled}
            recipients={recipients}
            schedule={schedule}
            onSchedule={(scheduledAt) => schedule.mutate({ ...draft, scheduledAt })}
          />
          <SendDialog
            title={friendlyName(edition.title)}
            disabledReason={sendDisabled}
            recipients={recipients}
            send={send}
            onSend={() =>
              send.mutate(
                { ...draft, confirmation: BROADCAST_CONFIRMATION_WORD },
                { onSuccess: () => void navigate({ to: '/emails' }) },
              )
            }
          />
        </div>
      </div>
    </div>
  );
}

/** Newsletter editor: questions with examples on one side, the e-mail on the other. */
export function EditionEditor({ templateId }: { templateId: string }) {
  const { query, ...mutations } = useEdition(templateId);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" nativeButton={false} render={<Link to="/emails" />}>
          <ArrowLeft data-icon="inline-start" />
          Retour
        </Button>
        <h1 className="type-section">
          {query.data ? friendlyName(query.data.title) : 'Newsletter'}
        </h1>
      </div>
      {query.isPending ? (
        <Skeleton className="h-96" />
      ) : query.isError ? (
        <ErrorState
          description="Impossible de charger ce mail depuis Resend."
          onRetry={() => void query.refetch()}
        />
      ) : query.data.folder !== 'a-envoyer' ? (
        <p className="text-sm text-muted-foreground">
          Ce mail a déjà été envoyé : il ne se modifie plus.
        </p>
      ) : query.data.scheduled ? (
        <Alert>
          <CalendarClock />
          <AlertTitle>
            Programmé pour le {formatFullDateTime(query.data.scheduled.scheduledAt)}
          </AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            Ce mail partira tout seul, tu n’as rien à faire. Pour le modifier, annule d’abord la
            programmation.
            <CancelScheduleDialog broadcastId={query.data.scheduled.broadcastId} />
          </AlertDescription>
        </Alert>
      ) : (
        <EditionForm key={query.data.id} edition={query.data} mutations={mutations} />
      )}
    </div>
  );
}

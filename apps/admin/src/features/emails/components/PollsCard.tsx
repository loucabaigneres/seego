import { CircleAlert, Plus, X } from 'lucide-react';
import { type SubmitEvent, useState } from 'react';
import { ErrorState } from '@/components/QueryState';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { usePolls } from '@/features/emails/hooks/useNewsletter';
import { type NewsletterPoll, plural } from '@/features/emails/lib/labels';
import { formatDateTime } from '@/lib/format';

function PollResults({ poll }: { poll: NewsletterPoll }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {poll.options.map((option) => {
        const votes = poll.counts[option.key] ?? 0;
        const pct = poll.total === 0 ? 0 : Math.round((votes / poll.total) * 100);
        return (
          <li key={option.key} className="flex flex-col gap-1">
            <div className="flex justify-between text-sm">
              <span>{option.label}</span>
              <span className="text-muted-foreground">
                {pct} % · {plural(votes, 'vote')}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-muted">
              <div className="h-1.5 rounded-full bg-cta" style={{ width: `${pct}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Question + 2 to 4 answers; `onCreated` gets the new poll's id. */
export function CreatePollForm({ onCreated }: { onCreated?: (pollId: string) => void }) {
  const { createPoll } = usePolls();
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    createPoll.mutate(
      { question: question.trim(), options: options.map((o) => o.trim()).filter(Boolean) },
      {
        onSuccess: (poll) => {
          setQuestion('');
          setOptions(['', '']);
          if (poll) onCreated?.(poll.id);
        },
      },
    );
  };

  const filled = options.filter((o) => o.trim()).length;

  return (
    <form onSubmit={handleSubmit} className="rounded-lg border p-4">
      <FieldGroup>
        {createPoll.isError && (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>{createPoll.error.message}</AlertDescription>
          </Alert>
        )}
        <Field>
          <FieldLabel htmlFor="poll-question">Nouvelle question</FieldLabel>
          <Input
            id="poll-question"
            placeholder="Lisbonne ou Porto pour un week-end ?"
            maxLength={140}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel>Réponses (2 à 4)</FieldLabel>
          {options.map((option, i) => (
            <div key={i} className="flex gap-2">
              <Input
                aria-label={`Réponse ${i + 1}`}
                maxLength={60}
                value={option}
                onChange={(e) => setOptions(options.map((o, j) => (j === i ? e.target.value : o)))}
              />
              {options.length > 2 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Retirer la réponse ${i + 1}`}
                  onClick={() => setOptions(options.filter((_, j) => j !== i))}
                >
                  <X />
                </Button>
              )}
            </div>
          ))}
          {options.length < 4 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="self-start"
              onClick={() => setOptions([...options, ''])}
            >
              <Plus data-icon="inline-start" />
              Ajouter une réponse
            </Button>
          )}
        </Field>
        <Button
          type="submit"
          className="self-start"
          disabled={question.trim().length < 3 || filled < 2 || createPoll.isPending}
        >
          {createPoll.isPending && <Spinner data-icon="inline-start" />}
          Créer le sondage
        </Button>
      </FieldGroup>
    </form>
  );
}

/** Polls embedded in the newsletters ("duel", "C'est toi qui décides") and their results. */
export function PollsCard() {
  const { query, closePoll } = usePolls();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sondages</CardTitle>
        <CardDescription>
          Crée la question ici, puis choisis-la en préparant l’édition : chaque réponse devient un
          bouton dans le mail. Un vote par abonné, modifiable jusqu’à la fermeture.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <CreatePollForm />
        {query.isPending ? (
          <Skeleton className="h-24" />
        ) : query.isError ? (
          <ErrorState
            description="Impossible de charger les sondages."
            onRetry={() => void query.refetch()}
          />
        ) : query.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun sondage pour l’instant.</p>
        ) : (
          query.data.map((poll) => (
            <div key={poll.id} className="flex flex-col gap-3 rounded-lg border p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-col">
                  <span className="font-medium">{poll.question}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatDateTime(poll.createdAt)} · {plural(poll.total, 'vote')}
                  </span>
                </div>
                {poll.closedAt ? (
                  <Badge variant="secondary">Fermé</Badge>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={closePoll.isPending}
                    onClick={() => closePoll.mutate({ pollId: poll.id })}
                  >
                    Fermer le vote
                  </Button>
                )}
              </div>
              <PollResults poll={poll} />
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

import { CircleAlert, UserPlus } from 'lucide-react';
import { type SubmitEvent, useState } from 'react';
import { CandidateSummary } from '@/components/CandidateSummary';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import type { GrantCreatorMutation } from '@/features/creators/hooks/useCreators';
import { creatorGrantBlockingReason, handleError } from '@/features/creators/lib/creators';
import { useAccountLookup } from '@/hooks/useAccountLookup';
import type { Candidate } from '@/lib/candidate';
import { sameEmail } from '@/lib/providers';

/** Step 2: the e-mail typed again by hand + the handle. The API re-checks everything. */
function ConfirmCreatorGrant({
  candidate,
  grant,
  onDone,
}: {
  candidate: Candidate;
  grant: GrantCreatorMutation;
  onDone: () => void;
}) {
  const [confirmEmail, setConfirmEmail] = useState('');
  const [handle, setHandle] = useState('');
  const blocked = creatorGrantBlockingReason(candidate);
  const invalidHandle = handleError(handle);

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    grant.mutate(
      { userId: candidate.id, confirmEmail: confirmEmail.trim(), handle },
      { onSuccess: onDone },
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <CandidateSummary candidate={candidate} />
      {blocked ? (
        <Alert>
          <CircleAlert />
          <AlertDescription>{blocked}</AlertDescription>
        </Alert>
      ) : (
        <form onSubmit={handleSubmit}>
          <FieldGroup>
            {grant.isError && (
              <Alert variant="destructive">
                <CircleAlert />
                <AlertDescription>{grant.error.message}</AlertDescription>
              </Alert>
            )}
            <Field>
              <FieldLabel htmlFor="creator-confirm-email">Retape l’e-mail du compte</FieldLabel>
              <Input
                id="creator-confirm-email"
                type="email"
                required
                autoComplete="off"
                value={confirmEmail}
                onChange={(e) => setConfirmEmail(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="creator-handle">Handle</FieldLabel>
              <Input
                id="creator-handle"
                required
                autoComplete="off"
                placeholder="lea.enroute"
                value={handle}
                aria-invalid={invalidHandle !== null}
                onChange={(e) => setHandle(e.target.value)}
              />
              {invalidHandle && <FieldError>{invalidHandle}</FieldError>}
              <FieldDescription>
                3 à 30 caractères : lettres, chiffres, point ou tiret bas. Le créateur reçoit un
                e-mail de bienvenue.
              </FieldDescription>
            </Field>
            <DialogFooter>
              <Button
                type="submit"
                disabled={
                  !sameEmail(confirmEmail, candidate.email) ||
                  handle.trim() === '' ||
                  invalidHandle !== null ||
                  grant.isPending
                }
              >
                {grant.isPending && <Spinner data-icon="inline-start" />}
                Attribuer le rôle créateur
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      )}
    </div>
  );
}

/** Direct grant, without an application: exact e-mail lookup, then confirmation + handle. */
export function AddCreatorDialog({ grant }: { grant: GrantCreatorMutation }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const lookup = useAccountLookup();
  const { query } = lookup;

  const close = () => {
    setOpen(false);
    setEmail('');
    lookup.reset();
    grant.reset();
  };

  const handleSearch = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    grant.reset();
    lookup.search(email.trim().toLowerCase());
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
      <DialogTrigger render={<Button />}>
        <UserPlus data-icon="inline-start" />
        Ajouter un créateur
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ajouter un créateur</DialogTitle>
          <DialogDescription>
            Sans candidature. Le compte doit déjà exister sur Seego et avoir vérifié son e-mail.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSearch}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="creator-search-email">E-mail du compte</FieldLabel>
              <div className="flex gap-2">
                <Input
                  id="creator-search-email"
                  type="email"
                  required
                  autoComplete="off"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    lookup.reset();
                  }}
                />
                <Button type="submit" variant="outline" disabled={query.isFetching}>
                  {query.isFetching && <Spinner data-icon="inline-start" />}
                  Rechercher
                </Button>
              </div>
            </Field>
          </FieldGroup>
        </form>

        {lookup.email !== null && !query.isPending && (
          query.isError ? (
            <Alert variant="destructive">
              <CircleAlert />
              <AlertTitle>Recherche impossible</AlertTitle>
              <AlertDescription>
                {query.error.message}{' '}
                <Button variant="link" size="sm" onClick={() => void query.refetch()}>
                  Réessayer
                </Button>
              </AlertDescription>
            </Alert>
          ) : query.data === null ? (
            <Alert>
              <CircleAlert />
              <AlertTitle>Aucun compte avec cet e-mail</AlertTitle>
              <AlertDescription>
                Vérifie l’orthographe exacte. La personne doit d’abord créer son compte sur l’app.
              </AlertDescription>
            </Alert>
          ) : (
            <ConfirmCreatorGrant
              key={query.data.id}
              candidate={query.data}
              grant={grant}
              onDone={close}
            />
          )
        )}
      </DialogContent>
    </Dialog>
  );
}

import { CircleAlert } from 'lucide-react';
import { type SubmitEvent, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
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
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import type { ApproveMutation } from '@/features/creators/hooks/useCreators';
import { type CreatorApplication, handleError } from '@/features/creators/lib/creators';

/** Approves an application; the handle is prefilled and can be changed (e.g. taken meanwhile). */
export function ApproveApplicationDialog({
  application,
  approve,
}: {
  application: CreatorApplication;
  approve: ApproveMutation;
}) {
  const [open, setOpen] = useState(false);
  const [handle, setHandle] = useState(application.handle);
  const invalidHandle = handleError(handle);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    setHandle(application.handle);
    approve.reset();
  };

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    approve.mutate(
      { applicationId: application.id, handle },
      { onSuccess: () => handleOpenChange(false) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger render={<Button size="sm" />}>Valider</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Valider la candidature</DialogTitle>
          <DialogDescription>
            {application.email} devient créateur et reçoit un e-mail de bienvenue.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <FieldGroup>
            {approve.isError && (
              <Alert variant="destructive">
                <CircleAlert />
                <AlertDescription>{approve.error.message}</AlertDescription>
              </Alert>
            )}
            <Field>
              <FieldLabel htmlFor="approve-handle">Handle</FieldLabel>
              <Input
                id="approve-handle"
                required
                autoComplete="off"
                value={handle}
                aria-invalid={invalidHandle !== null}
                onChange={(e) => setHandle(e.target.value)}
              />
              {invalidHandle ? (
                <FieldError>{invalidHandle}</FieldError>
              ) : (
                <FieldDescription>3 à 30 caractères : lettres, chiffres, point ou tiret bas.</FieldDescription>
              )}
            </Field>
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>Annuler</DialogClose>
              <Button type="submit" disabled={handle.trim() === '' || invalidHandle !== null || approve.isPending}>
                {approve.isPending && <Spinner data-icon="inline-start" />}
                Valider
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  );
}

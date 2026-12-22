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
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import type { RejectMutation } from '@/features/creators/hooks/useCreators';
import type { CreatorApplication } from '@/features/creators/lib/creators';

const REASON_MAX = 500;

export function RejectApplicationDialog({
  application,
  reject,
}: {
  application: CreatorApplication;
  reject: RejectMutation;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    setReason('');
    reject.reset();
  };

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    reject.mutate(
      { applicationId: application.id, reason },
      { onSuccess: () => handleOpenChange(false) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>Refuser</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Refuser la candidature</DialogTitle>
          <DialogDescription>
            {application.email} reçoit le motif par e-mail et le voit dans l’app. La personne peut
            recandidater.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <FieldGroup>
            {reject.isError && (
              <Alert variant="destructive">
                <CircleAlert />
                <AlertDescription>{reject.error.message}</AlertDescription>
              </Alert>
            )}
            <Field>
              <FieldLabel htmlFor="reject-reason">Motif</FieldLabel>
              <Textarea
                id="reject-reason"
                required
                maxLength={REASON_MAX}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              <FieldDescription>
                {reason.length} / {REASON_MAX}, écrit au tutoiement : il est envoyé tel quel.
              </FieldDescription>
            </Field>
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>Annuler</DialogClose>
              <Button
                type="submit"
                variant="destructive"
                disabled={reason.trim() === '' || reject.isPending}
              >
                {reject.isPending && <Spinner data-icon="inline-start" />}
                Refuser
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  );
}

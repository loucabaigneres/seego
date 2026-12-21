import { CalendarX, CircleAlert } from 'lucide-react';
import { useState } from 'react';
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
import { Spinner } from '@/components/ui/spinner';
import { useCancelSchedule } from '@/features/emails/hooks/useNewsletter';

/** Stops a scheduled newsletter before it goes out; its draft can be edited again. */
export function CancelScheduleDialog({ broadcastId }: { broadcastId: string }) {
  const cancel = useCancelSchedule();
  const [open, setOpen] = useState(false);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        cancel.reset();
      }}
    >
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <CalendarX data-icon="inline-start" />
        Annuler la programmation
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Annuler la programmation ?</DialogTitle>
          <DialogDescription>
            Le mail ne partira pas. Il redevient un brouillon que tu peux modifier, envoyer ou
            reprogrammer.
          </DialogDescription>
        </DialogHeader>
        {cancel.isError && (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>{cancel.error.message}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Laisser programmé</DialogClose>
          <Button
            variant="destructive"
            disabled={cancel.isPending}
            onClick={() => cancel.mutate({ broadcastId }, { onSuccess: () => setOpen(false) })}
          >
            {cancel.isPending && <Spinner data-icon="inline-start" />}
            Annuler l’envoi
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

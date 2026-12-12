import { CalendarClock, CircleAlert } from 'lucide-react';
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
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import type { ScheduleMutation } from '@/features/emails/hooks/useNewsletter';
import { nextThursdayEvening, toDateTimeInput } from '@/features/emails/lib/schedule';
import { formatFullDateTime } from '@/lib/format';

/** Picks when the newsletter goes out to everyone; next Thursday at 18:00 by default. */
export function ScheduleDialog({
  title,
  disabledReason,
  recipients,
  schedule,
  onSchedule,
}: {
  title: string;
  disabledReason: string | null;
  recipients: number | null;
  schedule: ScheduleMutation;
  onSchedule: (scheduledAt: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) setValue(toDateTimeInput(nextThursdayEvening()));
    schedule.reset();
  };

  // `datetime-local` has no time zone: it is read in the browser's.
  const date = value ? new Date(value) : null;
  const valid = date !== null && !Number.isNaN(date.getTime());

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (valid) onSchedule(date.toISOString());
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button
            variant="outline"
            disabled={disabledReason !== null}
            title={disabledReason ?? undefined}
          />
        }
      >
        <CalendarClock data-icon="inline-start" />
        Programmer l’envoi
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Programmer l’envoi</DialogTitle>
          <DialogDescription>
            « {title} » partira tout seul
            {recipients !== null && ` à tes abonnés (${recipients} aujourd’hui)`}. Tu peux annuler
            jusqu’à l’heure d’envoi.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <FieldGroup>
            {schedule.isError && (
              <Alert variant="destructive">
                <CircleAlert />
                <AlertDescription>{schedule.error.message}</AlertDescription>
              </Alert>
            )}
            <Field>
              <FieldLabel htmlFor="schedule-date">Date et heure d’envoi</FieldLabel>
              <Input
                id="schedule-date"
                type="datetime-local"
                required
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
              <FieldDescription>
                {valid ? `Départ le ${formatFullDateTime(date)}.` : 'Choisis une date.'} Le contenu
                est figé maintenant, Top 5 et résultats de vote compris.
              </FieldDescription>
            </Field>
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>Annuler</DialogClose>
              <Button type="submit" disabled={!valid || schedule.isPending}>
                {schedule.isPending && <Spinner data-icon="inline-start" />}
                Programmer
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  );
}

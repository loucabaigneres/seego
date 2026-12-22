import { CircleAlert } from 'lucide-react';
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
import type { RevokeCreatorMutation } from '@/features/creators/hooks/useCreators';
import type { Creator } from '@/features/creators/lib/creators';

export function RevokeCreatorDialog({
  creator,
  revoke,
}: {
  creator: Creator;
  revoke: RevokeCreatorMutation;
}) {
  const [open, setOpen] = useState(false);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    revoke.reset();
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>Retirer</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Retirer le rôle créateur</DialogTitle>
          <DialogDescription>
            @{creator.handle} ({creator.email}) perd l’espace créateur et est prévenu par e-mail.
            Son profil est conservé, masqué, pour une éventuelle réattribution.
          </DialogDescription>
        </DialogHeader>
        {revoke.isError && (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>{revoke.error.message}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Annuler</DialogClose>
          <Button
            variant="destructive"
            disabled={revoke.isPending}
            onClick={() =>
              revoke.mutate({ userId: creator.userId }, { onSuccess: () => handleOpenChange(false) })
            }
          >
            {revoke.isPending && <Spinner data-icon="inline-start" />}
            Retirer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

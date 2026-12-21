import { Link } from '@tanstack/react-router';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import type { ProfileTrip } from '../types';

/** One trip of the profile list: a link to the trip and, for a solo trip, a delete button. */
export function MyTripCard({
  trip,
  confirming,
  deleting,
  onAskDelete,
  onCancelDelete,
  onConfirmDelete,
}: {
  trip: ProfileTrip;
  confirming: boolean;
  deleting: boolean;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  const label =
    trip.title || (trip.destination ? `Voyage à ${trip.destination}` : 'Voyage sans destination');

  return (
    <div className="flex items-center gap-2 rounded-card border border-brand/15 bg-surface transition hover:border-brand/50">
      <Link
        to="/trip/$tripId"
        params={{ tripId: trip.id }}
        className="flex min-w-0 flex-1 items-center justify-between gap-3 p-5 transition active:scale-[0.99]"
      >
        <div className="min-w-0">
          <h3 className="truncate font-bold text-ink">{label}</h3>
          <p className="mt-0.5 text-xs text-ink-muted">
            Destination : {trip.destination ?? 'à définir'}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-brand/10 px-3.5 py-1 text-xs font-bold text-brand capitalize">
          {trip.status}
        </span>
      </Link>
      {/* A group trip is deleted from its group popover: user.deleteTrip refuses it. */}
      {!trip.isGroup && (
        <button
          type="button"
          aria-label={`Supprimer ${label}`}
          title="Supprimer ce voyage"
          onClick={onAskDelete}
          className="mr-3 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-muted transition hover:bg-brand/10 hover:text-brand"
        >
          <svg
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
            />
          </svg>
        </button>
      )}
      {confirming && (
        <ConfirmDialog
          title={`Supprimer ${label} ?`}
          message="Tu ne pourras plus le retrouver. Il reste enregistré pour améliorer Seego, sans tes informations de santé et d’alimentation."
          loading={deleting}
          onConfirm={onConfirmDelete}
          onCancel={onCancelDelete}
        />
      )}
    </div>
  );
}

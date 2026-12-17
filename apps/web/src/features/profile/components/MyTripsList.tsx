import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useDeleteTrip } from '../hooks/useDeleteTrip';
import { MyTripCard } from './MyTripCard';
import type { ProfileTrip } from '../types';

export function MyTripsList({
  trips,
  isLoading,
}: {
  trips: ProfileTrip[] | undefined;
  isLoading: boolean;
}) {
  const { deleteTrip, deletingTripId, error } = useDeleteTrip();
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-accent/40 p-3 text-center text-xs font-medium text-brand"
        >
          {error}
        </p>
      )}
      {isLoading ? (
        <p className="p-6 text-center text-sm font-medium text-ink-muted">
          Chargement de vos voyages…
        </p>
      ) : trips && trips.length > 0 ? (
        trips.map((item) => (
          <MyTripCard
            key={item.id}
            trip={item}
            confirming={confirmingId === item.id}
            deleting={deletingTripId === item.id}
            onAskDelete={() => setConfirmingId(item.id)}
            onCancelDelete={() => setConfirmingId(null)}
            onConfirmDelete={() => deleteTrip(item.id, { onSuccess: () => setConfirmingId(null) })}
          />
        ))
      ) : (
        <div className="flex flex-col items-center justify-center gap-3 rounded-3xl bg-background p-10 border border-dashed border-line-strong text-center shadow-sm">
          <span className="text-4xl">🗺️</span>
          <p className="text-sm font-semibold text-ink">
            Tu n'as pas encore d'itinéraire enregistré.
          </p>
          <Link
            to="/discovery"
            className="mt-2 rounded-full bg-cta px-6 py-3 text-sm font-semibold text-ink shadow-lg shadow-cta/25 transition active:scale-95"
          >
            Découvrir des destinations
          </Link>
        </div>
      )}
    </div>
  );
}

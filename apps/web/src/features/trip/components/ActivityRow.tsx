import type React from 'react'
import { PinIcon } from './PinIcon'
import { categoryMeta, cleanDesc } from '../lib/tripUtils'
import type { Activity } from '../types'
import { bookingLinkProps } from '@/lib/booking'

export function ActivityRow({
  activity,
  index,
  action,
  onOpen,
}: {
  activity: Activity
  index: number
  /** Optional control rendered under the description (e.g. "choose this hotel"). */
  action?: React.ReactNode
  /** The photo and the name open the detail sheet of the place. */
  onOpen?: () => void
}) {
  const meta = categoryMeta(activity.category)
  const desc = activity.description ? cleanDesc(activity.description) : null

  return (
    <div className="flex gap-3 py-3">
      {/* Not a <button> around the whole row: it already holds links and buttons. */}
      <button
        type="button"
        onClick={onOpen}
        disabled={!onOpen}
        aria-label={`Voir le détail de ${activity.title}`}
        className="relative h-19 w-19 shrink-0 cursor-pointer overflow-hidden rounded-xl transition enabled:hover:opacity-90 disabled:cursor-default"
      >
        {activity.mainMediaUrl ? (
          <img
            src={activity.mainMediaUrl}
            alt={activity.title}
            className="h-full w-full object-cover"
          />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center text-2xl"
            style={{ background: meta.color }}
            aria-hidden
          >
            {meta.emoji}
          </div>
        )}
        <span className="absolute left-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-ink/55 text-[10px] font-bold text-ink-inverse backdrop-blur-md">
          {index + 1}
        </span>
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          {onOpen ? (
            <button
              type="button"
              onClick={onOpen}
              className="cursor-pointer text-left text-[15px] font-semibold leading-tight text-ink hover:text-brand hover:underline"
            >
              {activity.title}
            </button>
          ) : (
            <p className="text-[15px] font-semibold leading-tight text-ink">{activity.title}</p>
          )}
          <span
            className="shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-ink-secondary"
            style={{ background: meta.color }}
          >
            {meta.label}
          </span>
        </div>

        {activity.locationName && activity.locationName !== activity.title && (
          <p className="mt-1 flex items-center gap-1 text-xs text-ink-muted">
            <PinIcon className="h-3.5 w-3.5 shrink-0 text-brand" />
            <span className="truncate">{activity.locationName}</span>
          </p>
        )}

        {desc && (
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-muted">{desc}</p>
        )}

        {activity.sourceUrl && (
          <a
            {...bookingLinkProps(
              { url: activity.sourceUrl, bookingUrl: activity.bookingUrl },
              'activity_row',
            )}
            className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
          >
            Voir l'offre
            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </a>
        )}

        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  )
}

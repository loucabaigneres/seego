import { useState } from 'react'
import { ActivityRow } from './ActivityRow'
import { EditControls, type DayEditControls } from './EditControls'
import { MoveToDayMenu } from './MoveToDayMenu'
import type { Activity, Day } from '../types'
import { formatDate } from '../lib/tripUtils'

export function DayCard({
  day,
  onReplace,
  move,
  onAdd,
  onOpen,
  edit,
}: {
  day: Day
  /** Opens the detail sheet of a place; omitted while editing. */
  onOpen?: (activity: Activity) => void
  /** Opens the replacement pop-up; omitted while editing. */
  onReplace?: (activity: Activity) => void
  /** "Déplacer vers…" outside edit mode: every itinerary day (this one is left out here). */
  move?: { days: Day[]; onMove: (activityId: string, targetDayId: string) => void }
  /** "Ajouter un lieu" at the end of the day; omitted while editing. */
  onAdd?: () => void
  /** Present in edit mode only. */
  edit?: DayEditControls
}) {
  const [isOpen, setIsOpen] = useState(true)

  const activities = day.activities.filter((a) => a.category === 'activité')
  const restaurants = day.activities.filter((a) => a.category === 'restaurant')

  // The planner emits each day as a real route (matin → déjeuner →
  // après-midi → dîner → hôtel), so `orderIndex` is the order to display. A draft is
  // already in its edited order.
  const ordered = edit ? day.activities : [...day.activities].sort((a, b) => a.orderIndex - b.orderIndex)

  const moveTargets = move?.days.filter((d) => d.id !== day.id) ?? []

  const summary = [
    activities.length > 0 && `${activities.length} activité${activities.length > 1 ? 's' : ''}`,
    restaurants.length > 0 && `${restaurants.length} restaurant${restaurants.length > 1 ? 's' : ''}`,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="overflow-hidden rounded-card border border-brand/15 bg-surface/60">
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        className="flex w-full cursor-pointer items-center justify-between gap-3 bg-brand px-4 py-3.5 text-left transition hover:brightness-110"
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-7 shrink-0 items-center rounded-full bg-accent px-3 text-xs font-bold text-brand">
            Jour {day.dayIndex}
          </span>
          {day.targetDate && (
            <span className="shrink-0 text-xs font-medium text-ink-inverse">
              {formatDate(day.targetDate)}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {summary && <span className="hidden text-xs text-accent sm:block">{summary}</span>}
          <span className="flex h-7 w-7 items-center justify-center rounded-full border border-accent/60 text-accent">
            <svg
              className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              viewBox="0 0 24 24"
              aria-hidden
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </span>
        </div>
      </button>

      {isOpen && (
        <div className="divide-y divide-brand/10 px-3">
          {ordered.map((act, idx) => (
            <ActivityRow
              key={act.id}
              activity={act}
              index={idx}
              onOpen={onOpen && (() => onOpen(act))}
              action={
                edit ? (
                  <EditControls
                    activity={act}
                    day={day}
                    days={edit.days}
                    isFirst={idx === 0}
                    isLast={idx === ordered.length - 1}
                    controls={edit}
                  />
                ) : onReplace || move ? (
                  <div className="flex flex-wrap items-center gap-2">
                  {onReplace && (
                  <button
                    type="button"
                    onClick={() => onReplace(act)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-brand/40 px-3 py-1 text-xs font-semibold text-ink-secondary transition hover:border-brand hover:text-brand active:scale-95"
                  >
                    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h13l-3-3M20 17H7l3 3" />
                    </svg>
                    Changer
                  </button>
                  )}
                  {move && act.category !== 'hotel' && moveTargets.length > 0 && (
                    <MoveToDayMenu targets={moveTargets} onPick={(dayId) => move.onMove(act.id, dayId)} />
                  )}
                  </div>
                ) : undefined
              }
            />
          ))}
          {ordered.length === 0 && (
            <p className="py-4 text-xs text-ink-muted">
              Aucune activité ce jour.
            </p>
          )}
          {onAdd && (
            <div className="py-3">
              <button
                type="button"
                onClick={onAdd}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-brand/40 px-3 py-1 text-xs font-semibold text-ink-secondary transition hover:border-brand hover:text-brand active:scale-95"
              >
                <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
                </svg>
                Ajouter un lieu
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

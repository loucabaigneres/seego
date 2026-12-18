import { categoryColors, colors } from '@seego/ui'
import { Document, Image, Link, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { env } from '@/config/env'

// ─── Types (mirrors getTrip output) ──────────────────────────────────────────

type Activity = {
  id: string
  title: string
  locationName: string | null
  description: string | null
  coordinates: string | null
  category: string | null
  orderIndex: number
  mainMediaUrl: string | null
  sourceUrl: string | null
  bookingUrl?: string | null
}

type Day = {
  id: string
  dayIndex: number
  targetDate: string | null
  activities: Activity[]
}

type Trip = {
  title: string | null
  destination: string | null
  startDate: string | null
  durationDays: number | null
}

export type TripPdfProps = {
  trip: Trip
  days: Day[]
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDate(dateStr: string | null): string {
  if (!dateStr) return ''
  return new Date(dateStr).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

function cleanDesc(desc: string): string {
  return desc.replace(/\*\*/g, '').replace(/\*/g, '').trim()
}

/** Descriptions are cut to about two lines so a day fits in a few rows (react-pdf has no line clamp). */
const DESCRIPTION_MAX = 140

function shorten(text: string, max = DESCRIPTION_MAX): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const space = cut.lastIndexOf(' ')
  return `${cut.slice(0, space > 0 ? space : max).trimEnd()}…`
}

/**
 * Most catalog image hosts send no `Access-Control-Allow-Origin`, so the PDF
 * renderer cannot read them directly — it fetches them from the browser. The API
 * relays them instead.
 */
function proxiedImage(url: string): string {
  return `${env.VITE_API_URL}/image-proxy?url=${encodeURIComponent(url)}`
}

const CATEGORY_LABELS: Record<string, { label: string; color: string; tint: string; text: string }> = {
  hotel:      { label: 'Hébergement', color: categoryColors.hotel.fill,      tint: colors.surface, text: colors.ink.DEFAULT },
  'activité': { label: 'Activité',    color: categoryColors.activity.fill,   tint: colors.surface, text: colors.ink.DEFAULT },
  restaurant: { label: 'Restaurant',  color: categoryColors.restaurant.fill, tint: colors.surface, text: colors.ink.DEFAULT },
}

function categoryInfo(cat: string | null) {
  return (
    CATEGORY_LABELS[cat ?? ''] ?? {
      label: cat ?? 'Lieu',
      color: colors.ink.muted,
      tint: colors.surface,
      text: colors.ink.secondary,
    }
  )
}

function daySummary(activities: Activity[]): string {
  const count = (cat: string) => activities.filter((a) => a.category === cat).length
  const nbActivities = count('activité')
  const nbRestaurants = count('restaurant')
  return [
    nbActivities > 0 && `${nbActivities} activité${nbActivities > 1 ? 's' : ''}`,
    nbRestaurants > 0 && `${nbRestaurants} restaurant${nbRestaurants > 1 ? 's' : ''}`,
  ]
    .filter(Boolean)
    .join(' · ')
}

// ─── Styles ───────────────────────────────────────────────────────────────────
// Same vocabulary as the app: crema surface, raised rounded cards, vino accent.

const s = StyleSheet.create({
  page: {
    backgroundColor: colors.background,
    fontFamily: 'Helvetica',
    color: colors.ink.DEFAULT,
    paddingTop: 32,
    paddingBottom: 56,
    paddingHorizontal: 32,
  },

  // ── Hero ──
  hero: {
    height: 130,
    marginBottom: 16,
    borderRadius: 18,
    backgroundColor: colors.ink.DEFAULT,
    position: 'relative',
  },
  heroImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    borderRadius: 18,
    objectFit: 'cover',
  },
  /** One even veil: react-pdf has no gradients, and stacked bands showed as stripes. */
  veil: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 18,
    backgroundColor: colors.scrim,
  },
  heroContent: {
    position: 'absolute',
    left: 18,
    right: 18,
    bottom: 16,
  },
  heroDestination: {
    fontSize: 10,
    fontFamily: 'Helvetica-Bold',
    color: colors.accent,
    letterSpacing: 1,
    marginBottom: 3,
  },
  heroTitle: {
    fontSize: 20,
    fontFamily: 'Helvetica-Bold',
    color: colors.ink.inverse,
  },
  heroPills: {
    flexDirection: 'row',
    marginTop: 6,
  },
  heroPill: {
    fontSize: 8,
    color: colors.ink.inverse,
    backgroundColor: 'rgba(255,255,255,.22)',
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 8,
    marginRight: 5,
  },

  // ── Section heading ──
  sectionTitle: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: colors.ink.muted,
    letterSpacing: 1.2,
    marginBottom: 8,
  },

  // ── Day card ──
  dayCard: {
    backgroundColor: colors.background,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.surface,
    marginBottom: 10,
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    paddingBottom: 4,
    paddingHorizontal: 12,
  },
  dayHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dayPill: {
    fontSize: 9,
    fontFamily: 'Helvetica-Bold',
    color: colors.ink.inverse,
    backgroundColor: colors.brand,
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 9,
    marginRight: 8,
  },
  dayDate: {
    fontSize: 9,
    color: colors.ink.muted,
  },
  daySummary: {
    fontSize: 8,
    color: colors.ink.muted,
  },
  /** Each place sits in the day card's padding, so a day can split between two places. */
  activitySlot: {
    paddingHorizontal: 8,
    paddingBottom: 5,
  },

  // ── Activity card ──
  activityCard: {
    flexDirection: 'row',
    backgroundColor: colors.background,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.surface,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  indexBadge: {
    width: 15,
    height: 15,
    borderRadius: 999,
    backgroundColor: 'rgba(255,77,77,.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    marginTop: 1,
  },
  indexBadgeText: {
    fontSize: 7,
    fontFamily: 'Helvetica-Bold',
    color: colors.brand,
  },
  thumbnail: {
    width: 36,
    height: 36,
    borderRadius: 6,
    marginRight: 8,
    objectFit: 'cover',
  },
  /** Keeps the text column aligned when a place has no picture. */
  thumbnailFallback: {
    width: 36,
    height: 36,
    borderRadius: 6,
    marginRight: 8,
  },
  activityContent: {
    flex: 1,
  },
  activityTitle: {
    fontSize: 10,
    fontFamily: 'Helvetica-Bold',
    color: colors.ink.DEFAULT,
    marginBottom: 1,
  },
  category: {
    fontSize: 8,
    fontFamily: 'Helvetica',
    color: colors.ink.muted,
  },
  locationName: {
    fontSize: 8,
    color: colors.ink.muted,
    marginBottom: 1,
  },
  description: {
    fontSize: 8,
    color: colors.ink.muted,
    lineHeight: 1.4,
  },
  link: {
    fontFamily: 'Helvetica-Bold',
    color: colors.brand,
    textDecoration: 'none',
  },

  // ── Footer ──
  footer: {
    position: 'absolute',
    bottom: 26,
    left: 32,
    right: 32,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  footerText: {
    fontSize: 8,
    color: colors.ink.muted,
  },
  footerBrand: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: colors.ink.muted,
  },
})

// ─── Activity row ─────────────────────────────────────────────────────────────

function ActivityRow({ activity: act, position }: { activity: Activity; position: number }) {
  const info = categoryInfo(act.category)
  const desc = act.description ? cleanDesc(act.description) : null
  const location = act.locationName && act.locationName !== act.title ? act.locationName : null
  // Activities carry generic stock pictures that add weight without helping;
  // only places you actually go to get a thumbnail.
  const showThumbnail = act.category !== 'activité'

  return (
    <View style={s.activitySlot}>
      <View style={s.activityCard}>
        <View style={s.indexBadge}>
          <Text style={s.indexBadgeText}>{position}</Text>
        </View>

        {showThumbnail &&
          (act.mainMediaUrl ? (
            <Image style={s.thumbnail} src={proxiedImage(act.mainMediaUrl)} />
          ) : (
            <View style={[s.thumbnailFallback, { backgroundColor: info.tint }]} />
          ))}

        <View style={s.activityContent}>
          <Text style={s.activityTitle}>
            {act.title}
            <Text style={s.category}> · {info.label}</Text>
          </Text>
          {(location || act.sourceUrl) && (
            <Text style={s.locationName}>
              {location}
              {location && act.sourceUrl ? ' · ' : ''}
              {act.sourceUrl && (
                <Link style={s.link} src={act.bookingUrl || act.sourceUrl}>
                  Voir l'offre
                </Link>
              )}
            </Text>
          )}
          {desc && <Text style={s.description}>{shorten(desc)}</Text>}
        </View>
      </View>
    </View>
  )
}

// ─── PDF Document ─────────────────────────────────────────────────────────────

export function TripPdfDocument({ trip, days }: TripPdfProps) {
  const itineraryDays = days.filter((d) => d.dayIndex > 0)

  // Cover photo: same pick as the trip page — first itinerary place that has
  // one, else any other place attached to the trip (liked places, hotels).
  const heroImage =
    itineraryDays.flatMap((d) => d.activities).find((a) => a.mainMediaUrl)?.mainMediaUrl ??
    days.flatMap((d) => d.activities).find((a) => a.mainMediaUrl)?.mainMediaUrl ??
    null

  // Same order as the app: the planner lays each day out as a route.
  const ordered = itineraryDays.map((day) => ({
    day,
    activities: [...day.activities].sort((a, b) => a.orderIndex - b.orderIndex),
  }))
  return (
    <Document title={trip.title ?? 'Itinéraire'} author="Seego">
      <Page size="A4" style={s.page}>

        {/* Hero */}
        <View style={s.hero}>
          {heroImage && <Image style={s.heroImage} src={proxiedImage(heroImage)} />}
          <View style={s.veil} />

          <View style={s.heroContent}>
            {trip.destination && (
              <Text style={s.heroDestination}>{trip.destination.toUpperCase()}</Text>
            )}
            <Text style={s.heroTitle}>{trip.title ?? 'Mon voyage'}</Text>

            <View style={s.heroPills}>
              {trip.startDate && <Text style={s.heroPill}>{formatDate(trip.startDate)}</Text>}
              {trip.durationDays ? (
                <Text style={s.heroPill}>
                  {trip.durationDays} jour{trip.durationDays > 1 ? 's' : ''}
                </Text>
              ) : null}
              {itineraryDays.length > 0 && (
                <Text style={s.heroPill}>
                  {itineraryDays.reduce((n, d) => n + d.activities.length, 0)} étapes
                </Text>
              )}
            </View>
          </View>
        </View>

        <Text style={s.sectionTitle}>JOUR PAR JOUR</Text>

        {/* Days flow from page to page: a place, and a heading with its first place, never split. */}
        {ordered.map(({ day, activities }) => {
          const summary = daySummary(activities)
          const [first, ...rest] = activities

          return (
            <View key={day.id} style={s.dayCard}>
              <View wrap={false}>
                <View style={s.dayHeader}>
                  <View style={s.dayHeaderLeft}>
                    <Text style={s.dayPill}>Jour {day.dayIndex}</Text>
                    {day.targetDate && <Text style={s.dayDate}>{formatDate(day.targetDate)}</Text>}
                  </View>
                  {summary !== '' && <Text style={s.daySummary}>{summary}</Text>}
                </View>
                {first && <ActivityRow activity={first} position={1} />}
              </View>
              {rest.map((act, idx) => (
                <View key={act.id} wrap={false}>
                  <ActivityRow activity={act} position={idx + 2} />
                </View>
              ))}
            </View>
          )
        })}

        {/* Footer */}
        <View style={s.footer} fixed>
          <Text style={s.footerBrand}>
            Seego<Text style={{ color: colors.cta }}>.</Text>
          </Text>
          <Text style={s.footerText} render={({ pageNumber, totalPages }) =>
            `${pageNumber} / ${totalPages}`
          } />
        </View>
      </Page>
    </Document>
  )
}

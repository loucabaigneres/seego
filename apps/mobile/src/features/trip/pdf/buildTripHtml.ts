import { formatDate } from '@/domain/date';
import { categoryMeta, cleanDescription } from '@/domain/place';
import { daySummary, inPlanningOrder } from '@/domain/trip';
import { tripDisplayTitle, tripFacts } from '@/domain/trip-summary';
import { colors, radii, webFonts } from '@seego/ui';

export interface PdfActivity {
  id: string;
  title: string;
  locationName: string | null;
  description: string | null;
  coordinates: string | null;
  category: string | null;
  orderIndex: number;
  mainMediaUrl: string | null;
  sourceUrl: string | null;
  bookingUrl?: string | null;
}

export interface PdfDay {
  id: string;
  dayIndex: number;
  targetDate: string | null;
  activities: PdfActivity[];
}

export interface TripPdfInput {
  trip: {
    title: string | null;
    destination: string | null;
    startDate: string | null;
    durationDays: number | null;
  };
  /** Itinerary days only (dayIndex > 0). */
  itinerary: PdfDay[];
  coverImage: string | null;
}

// shortcut: the print WebView cannot reach the self-hosted files in @seego/ui/fonts, so the same
// families come from Google Fonts; inline them as base64 if offline export becomes a need.
const FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Fraunces:ital,wght@0,400;1,400&family=Hanken+Grotesk:wght@400;600;700&display=block';
const SERIF = webFonts.display;
const SANS = webFonts.sans;

/** Catalogue and user text goes into HTML: it must never be read as markup. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Only web links make it into `href` / `src` (no `javascript:`, no local files). */
function safeUrl(url: string | null): string | null {
  return url && /^https?:\/\//i.test(url.trim()) ? escapeHtml(url.trim()) : null;
}

/** "seego-rome-itineraire.pdf" — accents and punctuation dropped so every app accepts the name. */
export function pdfFileName(destination: string | null | undefined): string {
  const slug = (destination ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `seego-${slug || 'voyage'}-itineraire.pdf`;
}

/** Descriptions are cut to about two lines so a day fits in a few rows. */
const DESCRIPTION_MAX = 140;

export function shorten(text: string, max = DESCRIPTION_MAX): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 0 ? cut.lastIndexOf(' ') : max).trimEnd()}…`;
}

function activityHtml(activity: PdfActivity, position: number): string {
  const meta = categoryMeta(activity.category);
  const description = cleanDescription(activity.description);
  const image = safeUrl(activity.mainMediaUrl);
  const link = safeUrl(activity.bookingUrl || activity.sourceUrl);
  const location =
    activity.locationName && activity.locationName !== activity.title
      ? activity.locationName
      : null;
  // Activities carry generic stock pictures: only places you actually go to get a thumbnail.
  const thumbnail =
    activity.category === 'activité'
      ? ''
      : image
        ? `<img class="thumb" src="${image}" alt="" />`
        : `<div class="thumb" style="background:${meta.colors.fill}"></div>`;

  return `
    <div class="place">
      <div class="index">${position}</div>
      ${thumbnail}
      <div class="place-body">
        <div class="place-title">${escapeHtml(activity.title)} <span class="category">· ${escapeHtml(meta.label)}</span></div>
        ${
          location || link
            ? `<div class="muted">${location ? escapeHtml(location) : ''}${location && link ? ' · ' : ''}${link ? `<a class="link" href="${link}">Voir l’offre</a>` : ''}</div>`
            : ''
        }
        ${description ? `<div class="desc">${escapeHtml(shorten(description))}</div>` : ''}
      </div>
    </div>`;
}

function dayHtml(day: PdfDay): string {
  const activities = inPlanningOrder(day.activities);
  const summary = daySummary(activities);
  const date = formatDate(day.targetDate, 'long');
  const [first, ...rest] = activities.map((a, i) => activityHtml(a, i + 1));

  // A day may run over two pages, but its heading always stays with its first place.
  return `
    <section class="day">
      <div class="keep">
        <div class="day-head">
          <div class="day-head-left">
            <span class="day-pill">Jour ${day.dayIndex}</span>
            ${date ? `<span class="muted">${escapeHtml(date)}</span>` : ''}
          </div>
          ${summary ? `<span class="muted">${escapeHtml(summary)}</span>` : ''}
        </div>
        ${first ?? ''}
      </div>
      ${rest.join('')}
    </section>`;
}

/** The trip as a printable A4 HTML page, in the Seego charte, for `expo-print`. */
export function buildTripHtml({ trip, itinerary, coverImage }: TripPdfInput): string {
  const plannedCount = itinerary.reduce((total, day) => total + day.activities.length, 0);
  const cover = safeUrl(coverImage);
  const title = escapeHtml(tripDisplayTitle(trip));

  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<title>${title}</title>
<link rel="stylesheet" href="${FONTS_URL}" />
<style>
  @page { size: A4; margin: 32px; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  /* Explicit paper colour: a dark-mode WebView would otherwise print on black. */
  html { color-scheme: light; background: ${colors.background};
    -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: ${SANS}; font-size: 11px; line-height: 1.45; color: ${colors.ink.DEFAULT}; }
  .hero { position: relative; height: 130px; border-radius: ${radii.card}px; overflow: hidden;
    background: ${colors.ink.DEFAULT}; margin-bottom: 16px; }
  .hero img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .hero-scrim { position: absolute; inset: 0;
    background: linear-gradient(to top, ${colors.ink.DEFAULT} 0%, ${colors.scrim} 45%, transparent 80%); }
  .hero-content { position: absolute; left: 22px; right: 22px; bottom: 20px; color: ${colors.ink.inverse}; }
  .hero-destination { font-weight: 600; color: ${colors.accent}; margin-bottom: 2px; }
  .hero-title { font-family: ${SERIF}; font-size: 28px; line-height: 1.05; }
  .pills { margin-top: 6px; }
  .pill { display: inline-block; padding: 3px 10px; margin-right: 6px; border-radius: 999px;
    border: 1px solid ${colors.ink.inverse}; font-size: 9px; }
  .overline { font-size: 9px; font-weight: 700; letter-spacing: 1.2px; text-transform: uppercase;
    color: ${colors.ink.muted}; margin-bottom: 10px; }
  /* Days flow from page to page: only a place, and a heading with its first place, never split. */
  .day { background: ${colors.surface}; border-radius: ${radii.card}px; padding: 8px; margin-bottom: 10px;
    display: flex; flex-direction: column; gap: 5px;
    -webkit-box-decoration-break: clone; box-decoration-break: clone; }
  .keep, .place { break-inside: avoid; page-break-inside: avoid; }
  .keep { display: flex; flex-direction: column; gap: 5px; }
  .day-head { display: flex; align-items: center; justify-content: space-between; padding: 2px 4px 3px; }
  .day-head-left { display: flex; align-items: center; gap: 8px; }
  .day-pill { background: ${colors.brand}; color: ${colors.ink.inverse}; font-weight: 700;
    border-radius: 999px; padding: 3px 10px; font-size: 10px; }
  .muted { color: ${colors.ink.muted}; font-size: 9.5px; }
  .place { display: flex; gap: 9px; background: ${colors.background};
    border-radius: ${radii.field}px; padding: 6px 8px; }
  .index { flex: none; width: 18px; height: 18px; border-radius: 999px; background: ${colors.surface};
    color: ${colors.brand}; font-size: 9px; font-weight: 700; display: flex; align-items: center; justify-content: center; }
  .thumb { flex: none; width: 36px; height: 36px; border-radius: 8px; object-fit: cover; }
  .place-body { flex: 1; min-width: 0; }
  .place-title { font-weight: 700; font-size: 11px; }
  .category { font-weight: 400; font-size: 9.5px; color: ${colors.ink.muted}; }
  .desc { color: ${colors.ink.secondary}; font-size: 9.5px; margin-top: 2px; }
  .link { color: ${colors.brand}; font-weight: 600; text-decoration: none; }
  .footer { margin-top: 18px; text-align: right; font-weight: 700; color: ${colors.ink.muted}; }
  .footer span { color: ${colors.cta}; }
</style>
</head>
<body>
  <header class="hero">
    ${cover ? `<img src="${cover}" alt="" />` : ''}
    <div class="hero-scrim"></div>
    <div class="hero-content">
      ${trip.destination ? `<div class="hero-destination">${escapeHtml(trip.destination)}</div>` : ''}
      <h1 class="hero-title">${title}</h1>
      <div class="pills">${tripFacts(trip, plannedCount, 'long')
        .map((fact) => `<span class="pill">${escapeHtml(fact)}</span>`)
        .join('')}</div>
    </div>
  </header>

  <div class="overline">Jour par jour</div>
  ${itinerary.map(dayHtml).join('')}

  <div class="footer">Seego<span>.</span></div>
</body>
</html>`;
}

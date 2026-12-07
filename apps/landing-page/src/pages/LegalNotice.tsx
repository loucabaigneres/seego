import { useI18n } from '../i18n/context';
import { LegalNoticeEn } from './legal/LegalNoticeEn';
import { LegalNoticeFr } from './legal/LegalNoticeFr';

/** Legal documents are written in full per language rather than split into UI strings. */
export function LegalNotice() {
  const { locale } = useI18n();
  return locale === 'en' ? <LegalNoticeEn /> : <LegalNoticeFr />;
}

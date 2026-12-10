import { useI18n } from '../i18n/context';
import { PrivacyPolicyEn } from './legal/PrivacyPolicyEn';
import { PrivacyPolicyFr } from './legal/PrivacyPolicyFr';

/** Legal documents are written in full per language rather than split into UI strings. */
export function PrivacyPolicy() {
  const { locale } = useI18n();
  return locale === 'en' ? <PrivacyPolicyEn /> : <PrivacyPolicyFr />;
}

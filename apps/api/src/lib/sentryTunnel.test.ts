import { describe, expect, it } from 'vitest';

import { sentryTunnelTarget } from './sentryTunnel.js';

const HOST = 'o123.ingest.de.sentry.io';
const envelope = (header: unknown) =>
  `${JSON.stringify(header)}\n{"type":"event"}\n{"message":"boom"}`;

describe('sentryTunnelTarget', () => {
  it('forwards an envelope of our organization to its project endpoint', () => {
    expect(sentryTunnelTarget(envelope({ dsn: `https://key@${HOST}/456` }), HOST)).toBe(
      `https://${HOST}/api/456/envelope/`,
    );
  });

  it('drops an envelope meant for another Sentry organization', () => {
    expect(
      sentryTunnelTarget(envelope({ dsn: 'https://key@o999.ingest.sentry.io/456' }), HOST),
    ).toBeNull();
  });

  it('drops an envelope whose DSN is not https', () => {
    expect(sentryTunnelTarget(envelope({ dsn: `http://key@${HOST}/456` }), HOST)).toBeNull();
  });

  it('drops an envelope without a usable DSN', () => {
    expect(sentryTunnelTarget(envelope({ event_id: 'abc' }), HOST)).toBeNull();
    expect(
      sentryTunnelTarget(envelope({ dsn: `https://key@${HOST}/not-a-project` }), HOST),
    ).toBeNull();
    expect(sentryTunnelTarget('not json\n{}', HOST)).toBeNull();
    expect(sentryTunnelTarget('', HOST)).toBeNull();
  });
});

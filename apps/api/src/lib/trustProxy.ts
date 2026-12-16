import { BlockList, isIP } from 'node:net';

/**
 * Reverse proxies allowed to tell the API who the client is (`X-Forwarded-For`).
 *
 * Production chain on Render: client -> Cloudflare -> Render load balancer (10.x) -> API.
 * Fastify (proxy-addr) starts from the socket peer and walks `X-Forwarded-For` from the right,
 * skipping every trusted hop; the first untrusted one is the client.
 * Trusting networks instead of counting hops means a hop added or removed by Render can neither
 * make the IP spoofable nor make everyone share the load balancer's IP, and an address a client
 * forges in the header is never reached (it sits left of the real one).
 * (A numeric `trustProxy` is ignored since Fastify 5.12.)
 */

/** Render's private network (the load balancer reaches the service from there). */
export const RENDER_INTERNAL_RANGES = ['10.0.0.0/8'];

/**
 * Cloudflare's published ranges, https://www.cloudflare.com/ips-v4 and /ips-v6
 * (snapshot of 2026-12-15, rarely changes: refresh them when Cloudflare announces a change).
 */
export const CLOUDFLARE_RANGES = [
  '173.245.48.0/20',
  '103.21.244.0/22',
  '103.22.200.0/22',
  '103.31.4.0/22',
  '141.101.64.0/18',
  '108.162.192.0/18',
  '190.93.240.0/20',
  '188.114.96.0/20',
  '197.234.240.0/22',
  '198.41.128.0/17',
  '162.158.0.0/15',
  '104.16.0.0/13',
  '104.24.0.0/14',
  '172.64.0.0/13',
  '131.0.72.0/22',
  '2400:cb00::/32',
  '2606:4700::/32',
  '2803:f800::/32',
  '2405:b500::/32',
  '2405:8100::/32',
  '2a06:98c0::/29',
  '2c0f:f248::/32',
];

/** proxy-addr keyword: 127.0.0.0/8 and ::1. */
export const LOOPBACK = 'loopback';

function blockList(ranges: readonly string[]) {
  const list = new BlockList();
  for (const range of ranges) {
    const [network, prefix] = range.split('/');
    list.addSubnet(network!, Number(prefix), isIP(network!) === 6 ? 'ipv6' : 'ipv4');
  }
  return list;
}

function contains(list: BlockList, address: string) {
  const family = isIP(address);
  return family !== 0 && list.check(address, family === 6 ? 'ipv6' : 'ipv4');
}

const RENDER = blockList(RENDER_INTERNAL_RANGES);
const CLOUDFLARE = blockList(CLOUDFLARE_RANGES);

/**
 * Production trust function (`trustProxy(address, hop)`): Render's network, then at most ONE
 * Cloudflare address, the edge that handed the request to Render. Cloudflare's ranges are not
 * ours alone: a Cloudflare Worker anyone can deploy reaches the API from a Cloudflare address
 * (e.g. 2a06:98c0:3600::103) with an `X-Forwarded-For` of its choosing. Trusting every
 * consecutive Cloudflare address would skip the Worker and take that forged value as the client;
 * stopping after the edge makes the Worker's own address the client, so it is rate limited as one.
 * Loopback is not trusted: nothing legitimate sits there.
 *
 * proxy-addr calls the function synchronously, hop by hop from the socket peer (hop 0) and stops
 * at the first untrusted address, so the per-walk state is reset on hop 0.
 */
export function productionTrustProxy(): (address: string, hop: number) => boolean {
  let edgeSeen = false;
  return (address, hop) => {
    if (hop === 0) edgeSeen = false;
    if (edgeSeen) return false;
    if (contains(RENDER, address)) return true;
    if (contains(CLOUDFLARE, address)) {
      edgeSeen = true;
      return true;
    }
    return false;
  };
}

export type TrustProxy = false | string[] | ((address: string, hop: number) => boolean);

/**
 * Development and tests: only a proxy on the same machine (e.g. a local reverse proxy) is
 * trusted, otherwise `request.ip` is the socket peer. Direct requests carry no
 * `X-Forwarded-For` anyway.
 */
export const LOCAL_TRUSTED_PROXIES = [LOOPBACK];

/**
 * Parses the `TRUST_PROXY` override: `false` (trust nobody) or a comma-separated list of
 * addresses / CIDR ranges (`loopback`, `10.0.0.0/8`, `2606:4700::/32`...).
 */
export function parseTrustProxy(value: string): false | string[] {
  const entries = value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (entries.length === 0 || (entries.length === 1 && entries[0]!.toLowerCase() === 'false')) {
    return false;
  }
  return entries;
}

/** Value for Fastify's `trustProxy`: the explicit override if any, else the default for the environment. */
export function resolveTrustProxy(options: {
  nodeEnv: 'development' | 'production' | 'test';
  override?: string | undefined;
}): TrustProxy {
  if (options.override !== undefined && options.override.trim() !== '') {
    return parseTrustProxy(options.override);
  }
  return options.nodeEnv === 'production' ? productionTrustProxy() : LOCAL_TRUSTED_PROXIES;
}

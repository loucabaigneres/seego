/** Same shape as Fastify's `TrustProxyFunction`: `hop` 0 is the socket peer, then X-Forwarded-For from the right. */
export type TrustProxyFunction = (address: string, hop: number) => boolean;

/**
 * Fastify `trustProxy` value that trusts the `hops` reverse proxies closest to the API.
 *
 * Since Fastify 5.12, a numeric `trustProxy` fails closed (no proxy is trusted, so `request.ip`
 * would be the load balancer's and every client would share one rate-limit bucket). A function
 * keeps the hop count explicit. Only safe while clients cannot reach the API without going
 * through those proxies, as on Render, where the load balancer is the only way in.
 */
export function trustProxyHops(hops: number): false | TrustProxyFunction {
  if (hops <= 0) return false;
  return (_address, hop) => hop < hops;
}

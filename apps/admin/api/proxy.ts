// Types Node pour `process.env` : `vercel build` vérifie ce fichier avec le tsconfig.json racine
// de l'app (qui ne charge pas tsconfig.node.json), sans cette ligne il signale « Cannot find name 'process' ».
/// <reference types="node" />

// Proxy Vercel : le navigateur appelle `https://admin.seego.fr/api/*` (même site que le front),
// et cette fonction relaie vers l'API. Le cookie de session est ainsi posé en first-party,
// ce qui évite que Safari (ITP) bloque le cookie cross-site de l'API.
//
// Variable d'environnement requise (côté Vercel, pas VITE_) : API_PROXY_TARGET
// ex. https://api.seego.fr (sans slash final).
// Variable recommandée : API_PROXY_SECRET (même valeur que sur l'API). Derrière ce proxy,
// l'API ne voit que l'IP de Vercel : le proxy lui transmet la vraie IP du client, signée
// par ce secret, pour que les limites de débit restent par client.
export const config = { runtime: 'edge' };

// Headers qui ne doivent pas être relayés tels quels.
const HOP_BY_HOP = [
  'host',
  'connection',
  'keep-alive',
  'transfer-encoding',
  'upgrade',
  'content-length',
];

export default async function handler(request: Request): Promise<Response> {
  const target = process.env.API_PROXY_TARGET?.replace(/\/+$/, '');
  if (!target) {
    return new Response('API_PROXY_TARGET is not configured', { status: 500 });
  }

  // Vercel ne route `api/[...path]` que sur UN segment : vercel.json réécrit donc
  // `/api/:path*` vers `/api/proxy?__path=:path*`, et on reconstruit le chemin ici.
  const url = new URL(request.url);
  const path = url.searchParams.get('__path') ?? '';
  url.searchParams.delete('__path');
  const originalPath = `/api/${path}`;
  // /api/auth/* -> /api/auth/* (Better Auth) ; /api/<autre> -> /<autre> (trpc, image-proxy, ...)
  const upstreamPath = originalPath.startsWith('/api/auth/')
    ? originalPath
    : originalPath.replace(/^\/api/, '');

  const headers = new Headers(request.headers);
  for (const name of HOP_BY_HOP) headers.delete(name);
  headers.set('x-forwarded-host', url.host);
  headers.set('x-forwarded-proto', url.protocol.replace(':', ''));
  // Jamais relayés tels quels : seul ce proxy a le droit de les poser.
  headers.delete('x-seego-proxy-secret');
  headers.delete('x-seego-client-ip');
  const proxySecret = process.env.API_PROXY_SECRET;
  // Vercel écrase x-real-ip / x-forwarded-for avec l'IP du client : on peut s'y fier ici.
  const clientIp =
    request.headers.get('x-real-ip') ??
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (proxySecret && clientIp) {
    headers.set('x-seego-proxy-secret', proxySecret);
    headers.set('x-seego-client-ip', clientIp);
  }

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const init: RequestInit & { duplex?: 'half' } = {
    method: request.method,
    headers,
    // On laisse le navigateur suivre les redirections (ex. callback OAuth).
    redirect: 'manual',
  };
  if (hasBody) {
    init.body = request.body;
    init.duplex = 'half';
  }

  const upstream = await fetch(`${target}${upstreamPath}${url.search}`, init);

  // `new Headers(upstream.headers)` conserve les Set-Cookie multiples.
  const responseHeaders = new Headers(upstream.headers);
  responseHeaders.delete('content-encoding');
  responseHeaders.delete('content-length');

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

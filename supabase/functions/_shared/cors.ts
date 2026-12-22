const ALLOWED_EXACT_ORIGINS = new Set(['https://ahmednou.github.io']);
const LOCAL_ORIGIN_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  return ALLOWED_EXACT_ORIGINS.has(origin) || LOCAL_ORIGIN_RE.test(origin);
}

const BASE_CORS_HEADERS = {
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-session-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin'
};

export function getCorsHeaders(req?: Request): Record<string, string> {
  const origin = req ? req.headers.get('origin') : null;
  if (origin && isAllowedOrigin(origin)) {
    return { ...BASE_CORS_HEADERS, 'Access-Control-Allow-Origin': origin };
  }
  return { ...BASE_CORS_HEADERS };
}

export const corsHeaders = {
  ...BASE_CORS_HEADERS,
  'Access-Control-Allow-Origin': 'https://ahmednou.github.io'
};

export function jsonResponse(data: unknown, status = 200, req?: Request): Response {
  const headers = req ? getCorsHeaders(req) : corsHeaders;
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' }
  });
}

export function createCorsResponder(req: Request) {
  const headers = getCorsHeaders(req);
  return {
    corsHeaders: headers,
    jsonResponse(data: unknown, status = 200): Response {
      return new Response(JSON.stringify(data), {
        status,
        headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' }
      });
    }
  };
}

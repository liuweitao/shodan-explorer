import { cloudflareApiGroups } from '../src/data/apiGroups'
const upstreams = new Map([
  ['trends', 'https://trends.shodan.io'],
  ['stream', 'https://stream.shodan.io'],
  ['dnsdb', 'https://dnsdb.shodan.io'],
  ['cvedb', 'https://cvedb.shodan.io'],
  ['internetdb', 'https://internetdb.shodan.io'],
  ['ctl', 'https://ctl.shodan.io'],
  ['geonet', 'https://geonet.shodan.io']
])

const routes = cloudflareApiGroups
  .flatMap(({ apis }) => apis)
  .map((api) => {
    const segments = api.endpoint.slice(1).split('/')
    const path = new RegExp(
      '^/' +
        segments
          .map((segment) =>
            segment.startsWith('{') ? '([^/]+)' : segment.replace(/[.*+?^\x24{}()|[\]\\]/g, '\\$&')
          )
          .join('/') +
        '$'
    )
    const params = new Set(
      [...api.params, ...(api.optionalParams ?? [])].filter(
        (name) => !api.endpoint.includes('{' + name + '}')
      )
    )
    const parameterCount = segments.filter((segment) => segment.startsWith('{')).length
    return { api, path, params, parameterCount }
  })
  .sort((first, second) => first.parameterCount - second.parameterCount)

const headers = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'"
}
const diagnosticHeaders = ['accept', 'accept-encoding', 'cf-ray', 'cf-connecting-ip', 'user-agent']

function json(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return Response.json(data, { status, headers: { ...headers, ...extraHeaders } })
}

function fail(error: string, status: number, extraHeaders?: Record<string, string>): Response {
  return json({ error }, status, extraHeaders)
}

function upstreamError(response: Response): Response {
  if (response.status >= 300 && response.status < 400) {
    return fail('Shodan returned an unexpected redirect.', 502)
  }
  const retryAfter = response.headers.get('retry-after')
  return fail(
    'Shodan returned HTTP ' + response.status + '.',
    response.status,
    retryAfter ? { 'Retry-After': retryAfter } : undefined
  )
}

function validSegment(segment: string): boolean {
  try {
    const decoded = decodeURIComponent(segment)
    return decoded !== '.' && decoded !== '..' && /^[\p{L}\p{N}._:-]+$/u.test(decoded)
  } catch {
    return false
  }
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)

    if (url.pathname === '/runtime-config.json' || url.pathname === '/healthz') {
      if (request.method !== 'GET') return fail('Only GET is supported.', 405, { Allow: 'GET' })
      if (url.pathname === '/healthz') return new Response('ok\n', { headers })
      return json({ deployment: 'cloudflare' })
    }

    const route = routes.find(({ path }) => path.test(url.pathname))
    if (!route) return fail('Endpoint not found.', 404)
    if (request.method !== 'GET') return fail('Only GET is supported.', 405, { Allow: 'GET' })

    const site = request.headers.get('Sec-Fetch-Site')
    if (site && site !== 'same-origin' && site !== 'none') {
      return fail('Use the API from the Explorer origin.', 403)
    }

    const key = request.headers
      .get('Authorization')
      ?.match(/^Bearer ([A-Za-z0-9_-]{16,128})$/i)?.[1]
    if (!key) return fail('A Shodan API key is required.', 401)

    const match = route.path.exec(url.pathname)
    if (!match?.slice(1).every(validSegment)) return fail('Invalid path parameter.', 400)

    const source = url.pathname.startsWith('/data-api/') ? url.pathname.split('/')[2] : undefined
    const origin = source ? upstreams.get(source) : 'https://api.shodan.io'
    if (!origin) return fail('Endpoint not found.', 404)
    const upstream = new URL(origin)
    upstream.pathname = source ? url.pathname.slice(('/data-api/' + source).length) : url.pathname

    for (const [name, value] of url.searchParams) {
      if (!route.params.has(name) || upstream.searchParams.has(name)) {
        return fail('Unsupported or duplicate query parameter.', 400)
      }
      upstream.searchParams.set(name, value)
    }

    const localTool = url.pathname === '/tools/myip' || url.pathname === '/tools/httpheaders'
    const outgoing = new Headers({ Accept: 'application/json, text/plain, text/markdown' })
    if (route.api.auth !== 'public') {
      if (source === 'dnsdb') outgoing.set('Authorization', 'token ' + key)
      else upstream.searchParams.set('key', key)
    }

    const options: RequestInit = {
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(35_000)])
    }

    try {
      if (localTool || route.api.auth === 'public') {
        // These destinations do not authenticate Shodan keys themselves.
        const check = new URL('https://api.shodan.io/api-info')
        check.searchParams.set('key', key)
        const verification = await fetch(check, options)
        void verification.body?.cancel().catch(() => undefined)
        if (!verification.ok) return upstreamError(verification)
      }

      if (url.pathname === '/tools/myip') return json(request.headers.get('CF-Connecting-IP'))
      if (url.pathname === '/tools/httpheaders') {
        const result = Object.fromEntries(
          diagnosticHeaders
            .filter((name) => request.headers.has(name))
            .map((name) => [name, request.headers.get(name)])
        )
        return json(result)
      }

      const response = await fetch(upstream, { ...options, headers: outgoing })

      if (!response.ok) {
        void response.body?.cancel().catch(() => undefined)
        return upstreamError(response)
      }

      const mime = response.headers.get('content-type')?.split(';')[0]?.trim()
      const contentType = mime === 'application/json' ? 'application/json' : 'text/plain'
      return new Response(response.body, {
        status: response.status,
        headers: { ...headers, 'Content-Type': contentType + '; charset=utf-8' }
      })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'TimeoutError') {
        return fail('The Shodan request timed out.', 504)
      }
      return fail('The Shodan service could not be reached.', 502)
    }
  }
}

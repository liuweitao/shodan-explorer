// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import worker from './worker'

const origin = 'https://explorer.example.com'
const apiKey = 'test-shodan-key-1234567890'
const wrongKey = 'wrong-shodan-key-123456789'
let sent: { url: URL; init?: RequestInit }[]
let reply: (url: URL) => Response

beforeEach(() => {
  sent = []
  reply = () => Response.json({ total: 1 })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: URL | string, init?: RequestInit) => {
      const url = new URL(input)
      sent.push({ url, init })
      return reply(url)
    })
  )
})

afterEach(() => vi.unstubAllGlobals())

function request(path: string, key = apiKey, init?: RequestInit): Request {
  const headers = new Headers(init?.headers)
  if (key) headers.set('Authorization', 'Bearer ' + key)
  return new Request(origin + path, { ...init, headers })
}

describe('Cloudflare Worker', () => {
  it('exposes the deployment type without materializing credentials in runtime config', async () => {
    const config = await worker.fetch(request('/runtime-config.json', ''))
    expect(config.headers.get('Cache-Control')).toBe('no-store')
    expect(await config.json()).toEqual({ deployment: 'cloudflare' })
    expect(sent).toEqual([])
  })

  it('requires the caller to supply a Shodan key for every endpoint', async () => {
    for (const path of ['/api-info', '/data-api/cvedb/cve/CVE-2099-0001', '/tools/myip']) {
      expect((await worker.fetch(request(path, ''))).status).toBe(401)
      expect((await worker.fetch(request(path, 'short'))).status).toBe(401)
    }
    expect(sent).toEqual([])
  })

  it('uses the caller credential without forwarding browser cookies or authorization headers', async () => {
    const response = await worker.fetch(
      request('/shodan/host/search?query=net%3A192.0.2.0%2F24&fields=ip_str%2Cport', apiKey, {
        headers: { Cookie: 'private-session' }
      })
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ total: 1 })
    const [outbound] = sent
    expect(outbound?.url.href).toBe(
      'https://api.shodan.io/shodan/host/search?query=net%3A192.0.2.0%2F24&fields=ip_str%2Cport&key=' +
        apiKey
    )
    expect(Object.fromEntries(new Headers(outbound?.init?.headers))).toEqual({
      accept: 'application/json, text/plain, text/markdown'
    })
  })

  it('verifies the caller key before querying a public upstream and excludes it from that request', async () => {
    reply = (url) =>
      url.searchParams.get('key') === wrongKey
        ? Response.json({ error: 'Bad key' }, { status: 401 })
        : Response.json({ total: 1 })

    const lookup = '/data-api/internetdb/2001%3Adb8%3A%3A1'
    expect((await worker.fetch(request(lookup, wrongKey))).status).toBe(401)
    expect(sent.map(({ url }) => url.hostname)).toEqual(['api.shodan.io'])

    expect((await worker.fetch(request(lookup))).status).toBe(200)
    expect(sent[1]?.url.pathname).toBe('/api-info')
    expect(sent[1]?.url.searchParams.get('key')).toBe(apiKey)
    expect(sent[2]?.url.href).toBe('https://internetdb.shodan.io/2001%3Adb8%3A%3A1')
    expect(new Headers(sent[2]?.init?.headers).has('Authorization')).toBe(false)

    expect((await worker.fetch(request('/data-api/dnsdb/example.com'))).status).toBe(200)
    expect(sent[3]?.url.href).toBe('https://dnsdb.shodan.io/example.com')
    expect(new Headers(sent[3]?.init?.headers).get('Authorization')).toBe('token ' + apiKey)
  })

  it('rejects off-origin browser requests, unknown routes, mutations and unsupported parameters', async () => {
    const crossSite = request('/api-info', apiKey, { headers: { 'Sec-Fetch-Site': 'cross-site' } })
    expect((await worker.fetch(crossSite)).status).toBe(403)
    for (const [path, status, method] of [
      ['/admin', 404, 'GET'],
      ['/shodan/scan', 404, 'POST'],
      ['/shodan/alert/info', 405, 'POST'],
      ['/shodan/data/sample', 404, 'GET'],
      ['/data-api/stream/shodan/banners', 404, 'GET'],
      ['/api-info?key=foreign-key', 400, 'GET'],
      ['/dns/domain/example.com?type=A&type=AAAA', 400, 'GET'],
      ['/dns/domain/example.com%2Funexpected', 400, 'GET']
    ] as const) {
      const response = await worker.fetch(request(path, apiKey, { method }))
      expect(response.status, path).toBe(status)
    }
    expect(sent).toEqual([])
  })

  it('passes stream content through incrementally without forwarding response cookies or redirects', async () => {
    let streamController: ReadableStreamDefaultController<Uint8Array> | undefined
    reply = () =>
      new Response(
        new ReadableStream({
          start(controller) {
            streamController = controller
            controller.enqueue(new TextEncoder().encode('{"event":1}\n'))
          }
        }),
        { headers: { 'Content-Type': 'text/plain', 'Set-Cookie': 'upstream-cookie=1' } }
      )

    const stream = await worker.fetch(request('/data-api/stream/shodan/alert/test'))
    expect(stream.headers.get('Set-Cookie')).toBeNull()
    const reader = stream.body?.getReader()
    const first = await reader?.read()
    expect(new TextDecoder().decode(first?.value)).toBe('{"event":1}\n')
    streamController?.close()

    reply = () =>
      new Response(null, {
        status: 302,
        headers: { Location: 'https://example.com/?key=' + apiKey }
      })
    const redirect = await worker.fetch(request('/api-info'))
    expect(redirect.status).toBe(502)
    expect(redirect.headers.get('Location')).toBeNull()
    expect(sent[1]?.init?.redirect).toBe('manual')
  })

  it('preserves rate limit status without exposing upstream diagnostics', async () => {
    reply = () => Response.json({ error: apiKey }, { status: 429, headers: { 'Retry-After': '1' } })
    const response = await worker.fetch(request('/api-info'))
    expect(response.status).toBe(429)
    expect(response.headers.get('Retry-After')).toBe('1')
    expect(await response.text()).not.toContain(apiKey)
  })
})

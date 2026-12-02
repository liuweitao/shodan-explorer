import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  executeShodanRequest,
  prepareShodanRequest,
  ShodanRequestError
} from '@/services/shodanClient'
import { apiGroups } from '@/data/apiGroups'
import type { ApiDefinition } from '@/types/api'

const searchApi: ApiDefinition = {
  name: 'Search Shodan',
  chineseName: 'Shodan搜索',
  endpoint: '/shodan/host/search',
  params: ['query']
}

function getApi(name: string): ApiDefinition {
  const api = apiGroups.flatMap((group) => group.apis).find((api) => api.name === name)
  if (!api) throw new Error(`Unknown API: ${name}`)
  return api
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('prepareShodanRequest', () => {
  it('keeps the real key in the network request and redacts the visible snapshot', () => {
    const prepared = prepareShodanRequest(searchApi, { query: 'product:nginx' }, 'gateway-key')

    expect(prepared.url).toBe('/shodan/host/search?key=gateway-key&query=product%3Anginx')
    expect(prepared.snapshot.url).toBe('/shodan/host/search?key=[REDACTED]&query=product%3Anginx')
    expect(prepared.snapshot.queryParams.key).toBe('[REDACTED]')
  })

  it('encodes path parameters and JSON request bodies', () => {
    const api: ApiDefinition = {
      name: 'Update Alert',
      chineseName: '更新警报',
      endpoint: '/shodan/alert/{id}',
      params: ['id'],
      optionalParams: ['filters'],
      method: 'POST',
      jsonParams: ['filters'],
      jsonBody: ['filters']
    }
    const prepared = prepareShodanRequest(
      api,
      { id: 'alert/a', filters: { ip: ['1.1.1.1'] } },
      'shodanproxy'
    )

    expect(prepared.url).toBe('/shodan/alert/alert%2Fa?key=shodanproxy')
    expect(prepared.init.headers).toMatchObject({ 'Content-Type': 'application/json' })
    expect(prepared.init.body).toBe('{"filters":{"ip":["1.1.1.1"]}}')
  })

  it('includes REST field selections and explicit false options', () => {
    const search = prepareShodanRequest(
      getApi('Search Shodan'),
      { query: 'net:192.0.2.0/24', fields: 'ip_str,port', minify: 'false' },
      'gateway-key'
    )
    expect(search.url).toContain('&fields=ip_str%2Cport&minify=false')

    const dns = prepareShodanRequest(
      getApi('Domain Info'),
      { domain: 'example.com', history: 'false', type: 'AAAA', page: 2 },
      'gateway-key'
    )
    expect(dns.url).toBe('/dns/domain/example.com?key=gateway-key&history=false&type=AAAA&page=2')

    const member = prepareShodanRequest(
      getApi('Add Organization Member'),
      { user: 'member@example.com', notify: 'false' },
      'gateway-key'
    )
    expect(member.url).toBe('/org/member/member%40example.com?key=gateway-key&notify=false')
    expect(member.init.body).toBeUndefined()
  })

  it('serializes alert expiry as an integer and rejects invalid values', () => {
    const alert = getApi('Create Alert')
    const base = { name: 'Test', filters: { ip: ['192.0.2.1'] } }
    const valid = prepareShodanRequest(alert, { ...base, expires: '3600' }, 'gateway-key')
    expect(JSON.parse(valid.init.body as string)).toEqual({ ...base, expires: 3600 })
    expect(() => prepareShodanRequest(alert, { ...base, expires: '1.5' }, 'gateway-key')).toThrow(
      'expires must be a non-negative integer.'
    )
  })

  it('keeps the gateway key out of public and separately authenticated data requests', () => {
    const cve = prepareShodanRequest(getApi('GHSA Details'), { ghsa_id: 'GHSA-aaaa-bbbb-cccc' }, '')
    expect(cve.url).toBe('/data-api/cvedb/ghsa/GHSA-aaaa-bbbb-cccc')
    expect(cve.snapshot.queryParams).toEqual({})

    const trends = getApi('Historical Trends')
    expect(() => prepareShodanRequest(trends, { query: 'example' }, 'gateway-key')).toThrow(
      'SHODAN_DIRECT_API_KEY'
    )
    const prepared = prepareShodanRequest(trends, { query: 'example' }, 'gateway-key', true)
    expect(prepared.url).toBe('/data-api/trends/api/v1/search?query=example')
    expect(prepared.snapshot.url).toBe(prepared.url)
  })

  it('sends the Cloudflare caller key only in headers and redacts the snapshot', () => {
    const prepared = prepareShodanRequest(searchApi, { query: 'example' }, 'test-key', false, true)
    expect(prepared.url).toBe('/shodan/host/search?query=example')
    expect(prepared.init.headers).toMatchObject({ Authorization: 'Bearer test-key' })
    expect(prepared.snapshot.headers).toMatchObject({ Authorization: '[REDACTED]' })
    expect(prepared.snapshot.queryParams).toEqual({ query: 'example' })
    expect(() => prepareShodanRequest(searchApi, { query: 'example' }, '', false, true)).toThrow(
      'No API key is configured'
    )
  })

  it('rejects missing deployment credentials', () => {
    expect(() => prepareShodanRequest(searchApi, { query: 'nginx' }, ' ')).toThrow(
      ShodanRequestError
    )
  })
})

describe('executeShodanRequest', () => {
  it('parses JSON responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('{"total":42}', {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
      )
    )
    const prepared = prepareShodanRequest(searchApi, { query: 'nginx' }, 'gateway-key')

    await expect(executeShodanRequest(prepared)).resolves.toEqual({ total: 42 })
  })

  it('preserves useful upstream errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('{"error":"Invalid API key"}', {
          status: 401,
          headers: { 'content-type': 'application/json' }
        })
      )
    )
    const prepared = prepareShodanRequest(searchApi, { query: 'nginx' }, 'invalid')

    await expect(executeShodanRequest(prepared)).rejects.toMatchObject({
      message: 'Invalid API key',
      status: 401
    })
  })

  it('handles empty success responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })))
    const prepared = prepareShodanRequest(searchApi, { query: 'nginx' }, 'gateway-key')

    await expect(executeShodanRequest(prepared)).resolves.toBeNull()
  })

  it('reads split NDJSON records and ignores stream heartbeats', async () => {
    const encode = (value: string) => new TextEncoder().encode(value)
    const response = new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(encode('\n{"first":'))
          controller.enqueue(encode('1}\r\n\n{"last":2}'))
          controller.close()
        }
      })
    )
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response))
    const prepared = prepareShodanRequest(getApi('All Monitored Alerts'), {}, '', true)
    await expect(executeShodanRequest(prepared)).resolves.toEqual([{ first: 1 }, { last: 2 }])
  })

  it('cancels the stream when the preview reaches its event limit', async () => {
    const cancel = vi.fn()
    const response = new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('{"value":1}\n'.repeat(21)))
        },
        cancel
      })
    )
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response))
    const prepared = prepareShodanRequest(
      getApi('Single Monitored Alert'),
      { id: 'test' },
      '',
      true
    )
    await expect(executeShodanRequest(prepared)).resolves.toHaveLength(20)
    expect(cancel).toHaveBeenCalledOnce()
  })

  it('retains received events when the preview times out', async () => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        return new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(new TextEncoder().encode('{"event":1}\n'))
              init?.signal?.addEventListener('abort', () => controller.error(init.signal?.reason))
            }
          })
        )
      })
    )
    const prepared = prepareShodanRequest(getApi('All Monitored Alerts'), {}, '', true)
    const preview = executeShodanRequest(prepared, undefined, 100)
    const expectation = expect(preview).resolves.toEqual([{ event: 1 }])
    await vi.advanceTimersByTimeAsync(100)
    await expectation
  })

  it('distinguishes a timeout from a generic network failure', async () => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), {
            once: true
          })
        })
      })
    )
    const prepared = prepareShodanRequest(searchApi, { query: 'nginx' }, 'gateway-key')
    const request = executeShodanRequest(prepared, undefined, 100)
    const expectation = expect(request).rejects.toThrow('The request timed out. Please try again.')

    await vi.advanceTimersByTimeAsync(100)

    await expectation
  })
})

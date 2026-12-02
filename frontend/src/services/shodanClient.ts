import type {
  ApiDefinition,
  ApiErrorPayload,
  FormData,
  HttpMethod,
  PreparedRequest
} from '@/types/api'

const DEFAULT_TIMEOUT_MS = 30_000
const MAX_PREVIEW_EVENTS = 20
const MAX_PREVIEW_BYTES = 4 * 1024 * 1024

export class ShodanRequestError extends Error {
  readonly status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'ShodanRequestError'
    this.status = status
  }
}

function serializeValue(value: FormData[string]): string {
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

function hasValue(value: FormData[string] | undefined): value is FormData[string] {
  return value !== null && value !== undefined && value !== ''
}

function redactRequestUrl(url: string): string {
  const [path, rawQuery = ''] = url.split('?', 2)
  const query = new URLSearchParams(rawQuery)

  if (query.has('key')) {
    query.set('key', '[REDACTED]')
  }

  const redactedQuery = query.toString().replace('%5BREDACTED%5D', '[REDACTED]')
  return redactedQuery ? `${path}?${redactedQuery}` : (path ?? url)
}

function normalizeMethod(api: ApiDefinition): HttpMethod {
  return api.method ?? 'GET'
}

export function prepareShodanRequest(
  api: ApiDefinition,
  formData: FormData,
  apiKey: string,
  directApiEnabled = false,
  worker = false
): PreparedRequest {
  const normalizedApiKey = apiKey.trim()
  if ((worker || !api.auth) && !normalizedApiKey) {
    throw new ShodanRequestError('No API key is configured for this deployment.')
  }
  if (!worker && api.auth === 'direct' && !directApiEnabled) {
    throw new ShodanRequestError('Set SHODAN_DIRECT_API_KEY on the server to use this endpoint.')
  }

  const method = normalizeMethod(api)
  let url = api.endpoint
  const queryParams = new URLSearchParams()
  if (!worker && !api.auth) queryParams.set('key', normalizedApiKey)
  const bodyParams = new URLSearchParams()
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (worker) headers.Authorization = 'Bearer ' + normalizedApiKey

  for (const [key, value] of Object.entries(formData)) {
    if (!hasValue(value)) continue
    if (key.toLowerCase() === 'key') {
      throw new ShodanRequestError('The key parameter is managed by the deployment.')
    }

    const placeholder = `{${key}}`
    if (url.includes(placeholder)) {
      const segment = serializeValue(value)
      if (segment === '.' || segment === '..') {
        throw new ShodanRequestError(`Invalid path parameter: ${key}`)
      }
      url = url.replaceAll(placeholder, encodeURIComponent(segment))
    } else if (method === 'GET' || api.queryParams?.includes(key)) {
      queryParams.append(key, serializeValue(value))
    } else if (!api.jsonBody?.includes(key)) {
      bodyParams.append(key, serializeValue(value))
    }
  }

  const unresolvedPlaceholder = url.match(/\{[^}]+\}/)?.[0]
  if (unresolvedPlaceholder) {
    throw new ShodanRequestError(`Missing required path parameter: ${unresolvedPlaceholder}`)
  }

  let body: string | undefined
  if (method !== 'GET' && api.jsonBody) {
    const jsonBody: Record<string, FormData[string]> = {}
    for (const key of api.jsonBody) {
      const value = formData[key]
      if (!hasValue(value)) continue
      if (api.integerBodyParams?.includes(key)) {
        const serialized = serializeValue(value)
        const integer = Number(serialized)
        if (!/^\d+$/.test(serialized) || !Number.isSafeInteger(integer)) {
          throw new ShodanRequestError(`${key} must be a non-negative integer.`)
        }
        jsonBody[key] = integer
      } else {
        jsonBody[key] = value
      }
    }
    body = JSON.stringify(jsonBody)
    headers['Content-Type'] = 'application/json'
  } else if (method !== 'GET' && bodyParams.size > 0) {
    body = bodyParams.toString()
    headers['Content-Type'] = 'application/x-www-form-urlencoded;charset=UTF-8'
  }

  if (queryParams.size) url += `?${queryParams}`
  if (queryParams.has('key')) queryParams.set('key', '[REDACTED]')

  return {
    url,
    stream: api.stream ?? false,
    init: {
      method,
      headers,
      body
    },
    snapshot: {
      url: redactRequestUrl(url),
      method,
      headers: worker ? { ...headers, Authorization: '[REDACTED]' } : headers,
      body: body ?? null,
      queryParams: Object.fromEntries(queryParams)
    }
  }
}

async function parseResponse(response: Response): Promise<unknown> {
  if (response.status === 204) return null

  const text = await response.text()
  if (!text) return null

  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('json')) {
    try {
      return JSON.parse(text) as unknown
    } catch {
      throw new ShodanRequestError('The server returned malformed JSON.', response.status)
    }
  }

  return text
}

function extractErrorMessage(payload: unknown, status: number): string {
  if (payload && typeof payload === 'object') {
    const { error, detail } = payload as Partial<ApiErrorPayload> & { detail?: unknown }
    if (typeof error === 'string' && error.trim()) return error
    if (typeof detail === 'string' && detail.trim()) return detail
    if (Array.isArray(detail) && detail.length) {
      const message = detail
        .map((item) => (typeof item?.msg === 'string' ? item.msg : ''))
        .filter(Boolean)
        .join(' ')
      if (message) return message
    }
  }

  if (typeof payload === 'string' && payload.trim()) return payload
  return `The request failed with HTTP ${status}.`
}

async function readEventPreview(
  body: ReadableStream<Uint8Array> | null,
  timeoutSignal: AbortSignal,
  externalSignal?: AbortSignal
): Promise<unknown[]> {
  if (!body) return []

  const reader = body.getReader()
  const decoder = new TextDecoder()
  const events: unknown[] = []
  let remaining = ''
  let bytes = 0

  function addEvent(line: string) {
    if (!line.trim()) return
    try {
      events.push(JSON.parse(line) as unknown)
    } catch {
      throw new ShodanRequestError('The stream returned a malformed JSON event.')
    }
  }

  try {
    while (events.length < MAX_PREVIEW_EVENTS) {
      const { value, done } = await reader.read()
      if (done) {
        addEvent(remaining + decoder.decode())
        break
      }

      bytes += value.byteLength
      if (bytes > MAX_PREVIEW_BYTES) {
        if (!events.length)
          throw new ShodanRequestError('A stream event exceeded the preview size limit.')
        break
      }

      const lines = (remaining + decoder.decode(value, { stream: true })).split('\n')
      remaining = lines.pop() ?? ''
      for (const line of lines) {
        addEvent(line)
        if (events.length === MAX_PREVIEW_EVENTS) break
      }
    }
  } catch (error) {
    if (externalSignal?.aborted || !timeoutSignal.aborted) throw error
  } finally {
    void reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
  return events
}

export async function executeShodanRequest(
  prepared: PreparedRequest,
  externalSignal?: AbortSignal,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<unknown> {
  const timeoutController = new AbortController()
  const timeoutId = window.setTimeout(() => timeoutController.abort(), timeoutMs)
  const signals = externalSignal
    ? [externalSignal, timeoutController.signal]
    : [timeoutController.signal]

  try {
    const response = await fetch(prepared.url, {
      ...prepared.init,
      signal: signals.length === 1 ? signals[0] : AbortSignal.any(signals)
    })
    if (!response.ok) {
      const payload = await parseResponse(response)
      throw new ShodanRequestError(extractErrorMessage(payload, response.status), response.status)
    }
    if (prepared.stream) {
      return await readEventPreview(response.body, timeoutController.signal, externalSignal)
    }
    return await parseResponse(response)
  } catch (error) {
    if (error instanceof ShodanRequestError) throw error
    if (externalSignal?.aborted) throw new ShodanRequestError('The request was cancelled.')
    if (timeoutController.signal.aborted) {
      throw new ShodanRequestError('The request timed out. Please try again.')
    }
    throw new ShodanRequestError('The request failed. Check the network and try again.')
  } finally {
    window.clearTimeout(timeoutId)
  }
}

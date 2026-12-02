import type { InjectionKey } from 'vue'

export interface RuntimeConfig {
  shodanApiKey: string
  directApiEnabled: boolean
  deployment?: 'cloudflare'
}

const defaultConfig: RuntimeConfig = {
  shodanApiKey: '',
  directApiEnabled: false
}

export const runtimeConfigKey: InjectionKey<Readonly<RuntimeConfig>> = Symbol('runtimeConfig')

export async function loadRuntimeConfig(): Promise<Readonly<RuntimeConfig>> {
  try {
    const response = await fetch('/runtime-config.json', {
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    })

    if (!response.ok) {
      return defaultConfig
    }

    const candidate = (await response.json()) as Partial<RuntimeConfig>
    return {
      ...(candidate?.deployment === 'cloudflare' ? { deployment: 'cloudflare' as const } : {}),
      shodanApiKey:
        typeof candidate?.shodanApiKey === 'string' ? candidate.shodanApiKey.trim() : '',
      directApiEnabled: candidate?.directApiEnabled === true
    }
  } catch {
    return defaultConfig
  }
}

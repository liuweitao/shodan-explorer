import { fileURLToPath, URL } from 'node:url'

import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv, type Plugin, type ProxyOptions } from 'vite'

const proxyPrefixes = ['/account', '/api-info', '/dns', '/notifier', '/org', '/shodan', '/tools']

const dataSources = [
  { name: 'trends', path: '/api/v1/search(?:/filters|/facets)?', auth: 'query' },
  { name: 'stream', path: '/shodan/alert(?:/[A-Za-z0-9_-]+)?', auth: 'query' },
  { name: 'dnsdb', path: String.raw`/[^/?]+\.[^/?]+`, auth: 'header' },
  { name: 'cvedb', path: '/(?:cves|cpes|(?:cve|euvd|ghsa)/[A-Za-z0-9-]+)' },
  { name: 'internetdb', path: '/(?:[A-Fa-f0-9:.]|%3[aA])+' },
  { name: 'ctl', path: '/api/v1/(?:domain/[^/?]+(?:/hostnames)?|cert/[A-Fa-f0-9]+)' },
  {
    name: 'geonet',
    path: '/api/(?:(?:dns|geodns)/[^/?]+|(?:ping|geoping)/(?:[A-Fa-f0-9:.]|%3[aA])+)'
  }
] as const

const dataRoutes = dataSources.map((source) => {
  const prefix = `/data-api/${source.name}`
  const match = new RegExp(String.raw`^${prefix}${source.path}(?:\?|$)`)
  const auth = 'auth' in source ? source.auth : undefined
  return { ...source, prefix, match, auth }
})

function createDataProxy(apiKey: string): Record<string, ProxyOptions> {
  return Object.fromEntries(
    dataRoutes.map(({ name, prefix, match, auth }) => {
      const options: ProxyOptions = {
        target: `https://${name}.shodan.io`,
        changeOrigin: true,
        secure: true,
        rewrite: (url) => {
          const upstreamPath = url.slice(prefix.length)
          if (auth !== 'query') return upstreamPath
          const upstream = new URL(upstreamPath, 'http://localhost')
          upstream.searchParams.set('key', apiKey)
          return upstream.pathname + upstream.search
        },
        configure(proxy) {
          proxy.on('proxyReq', (request) => {
            request.removeHeader('cookie')
            request.removeHeader('authorization')
            if (auth === 'header') request.setHeader('Authorization', `token ${apiKey}`)
          })
          proxy.on('proxyRes', (response) => {
            delete response.headers['set-cookie']
            delete response.headers.location
            response.headers['cache-control'] = 'no-store'
          })
        }
      }
      return [match.source, options]
    })
  )
}

function runtimeConfigPlugin(apiKey: string, directApiEnabled: boolean): Plugin {
  return {
    name: 'runtime-config',
    configureServer(server) {
      server.middlewares.use('/runtime-config.json', (_request, response) => {
        response.setHeader('Content-Type', 'application/json; charset=utf-8')
        response.setHeader('Cache-Control', 'no-store')
        response.end(JSON.stringify({ shodanApiKey: apiKey, directApiEnabled }))
      })
      server.middlewares.use((request, response, next) => {
        const url = request.url ?? ''
        if (!url.startsWith('/data-api/')) return next()
        const route = dataRoutes.find(({ match }) => match.test(url))
        if (!route) {
          response.statusCode = 404
        } else if (request.method !== 'GET') {
          response.statusCode = 405
        } else if (route.auth && !directApiEnabled) {
          response.statusCode = 503
        } else {
          return next()
        }
        const error =
          response.statusCode === 503
            ? 'SHODAN_DIRECT_API_KEY is required.'
            : 'Unsupported request.'
        response.setHeader('Content-Type', 'application/json')
        response.setHeader('Cache-Control', 'no-store')
        response.end(JSON.stringify({ error }))
      })
    }
  }
}

export default defineConfig(({ mode }) => {
  const environment = loadEnv(mode, process.cwd(), '')
  const apiKey = environment.SHODAN_API_KEY || 'shodanproxy'
  const target = environment.SHODAN_BASE_URL || 'http://127.0.0.1:8081'
  const directApiKey = environment.SHODAN_DIRECT_API_KEY?.trim() ?? ''

  return {
    plugins: [runtimeConfigPlugin(apiKey, Boolean(directApiKey)), vue()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url))
      }
    },
    server: {
      proxy: {
        ...Object.fromEntries(
          proxyPrefixes.map((prefix) => [prefix, { target, changeOrigin: true }])
        ),
        ...createDataProxy(directApiKey)
      }
    },
    build: {
      sourcemap: false,
      target: 'es2022'
    },
    test: {
      environment: 'jsdom',
      clearMocks: true,
      restoreMocks: true
    }
  }
})

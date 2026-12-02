<script setup lang="ts">
import { inject } from 'vue'

import { runtimeConfigKey } from '@/runtime/config'
import Home from '@/views/Home.vue'

const currentYear = new Date().getFullYear()
const homeHref = import.meta.env.BASE_URL
const config = inject(runtimeConfigKey)
const environmentLabel = config?.deployment === 'cloudflare' ? 'Cloudflare' : 'Proxy-compatible'
</script>

<template>
  <div class="app-shell">
    <a class="skip-link" href="#main-content">Skip to content</a>
    <header class="site-header">
      <div class="page-width header-content">
        <a class="brand" :href="homeHref" aria-label="Shodan Explorer home">
          <span class="brand-mark" aria-hidden="true">S</span>
          <span>Shodan Explorer</span>
        </a>
        <span class="environment-badge">{{ environmentLabel }}</span>
      </div>
    </header>

    <main id="main-content" class="page-width main-content">
      <Home />
    </main>

    <footer class="site-footer">
      <div class="page-width footer-content">
        <span>© {{ currentYear }} LIUWEITAO · MIT License</span>
        <a
          href="https://github.com/liuweitao/shodan-explorer"
          target="_blank"
          rel="noopener noreferrer"
        >
          GitHub
        </a>
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, shallowRef, watch } from 'vue'

import ApiForm from '@/components/ApiForm.vue'
import ApiOutput from '@/components/ApiOutput.vue'
import { apiGroups, cloudflareApiGroups } from '@/data/apiGroups'
import { runtimeConfigKey } from '@/runtime/config'
import {
  executeShodanRequest,
  prepareShodanRequest,
  ShodanRequestError
} from '@/services/shodanClient'
import type { ApiErrorPayload, FormData, RequestSnapshot } from '@/types/api'

const runtimeConfig = inject(runtimeConfigKey)
const worker = runtimeConfig?.deployment === 'cloudflare'
const visibleGroups = worker ? cloudflareApiGroups : apiGroups
const selectedApiName = ref('')
const keyInput = ref('')
const sessionKey = ref('')
const keyError = ref('')
const isConnecting = ref(false)
let connectionRequest: AbortController | null = null
const request = ref<RequestSnapshot | null>(null)
const response = shallowRef<unknown>(null)
const hasResponse = ref(false)
const isLoading = ref(false)
let activeRequest: AbortController | null = null

const selectedApi = computed(() => {
  for (const group of visibleGroups) {
    const api = group.apis.find((candidate) => candidate.name === selectedApiName.value)
    if (api) return api
  }
  return undefined
})

const configuredApiKey = runtimeConfig?.shodanApiKey ?? ''
const directApiEnabled = runtimeConfig?.directApiEnabled ?? false
const credentialNotice = computed(() => {
  if (worker) return ''
  if (selectedApi.value?.auth === 'direct' && !directApiEnabled) {
    return 'Set SHODAN_DIRECT_API_KEY on the server to use this endpoint.'
  }
  if (selectedApi.value && !selectedApi.value.auth && !configuredApiKey) {
    return 'Set SHODAN_API_KEY before sending requests.'
  }
  return ''
})

function resetResult() {
  activeRequest?.abort()
  activeRequest = null
  request.value = null
  response.value = null
  hasResponse.value = false
  isLoading.value = false
}

watch(selectedApiName, resetResult)
onBeforeUnmount(() => {
  connectionRequest?.abort()
  resetResult()
})

async function connect() {
  const api = visibleGroups
    .flatMap((group) => group.apis)
    .find(({ endpoint }) => endpoint === '/api-info')
  if (!api || isConnecting.value) return

  const key = keyInput.value.trim()
  if (!key) return
  keyError.value = ''
  isConnecting.value = true
  const controller = new AbortController()
  connectionRequest = controller
  try {
    await executeShodanRequest(prepareShodanRequest(api, {}, key, false, true), controller.signal)
    if (controller.signal.aborted) return
    sessionKey.value = key
    keyInput.value = ''
  } catch (error) {
    if (controller.signal.aborted) return
    keyError.value =
      error instanceof ShodanRequestError && error.status === 401
        ? 'Shodan rejected that API key. Check the key and try again.'
        : error instanceof Error
          ? error.message
          : 'The key could not be verified.'
  } finally {
    connectionRequest = null
    isConnecting.value = false
  }
}

function disconnect() {
  sessionKey.value = ''
  selectedApiName.value = ''
  resetResult()
}

function cancelRequest() {
  activeRequest?.abort()
}

async function handleSubmit(formData: FormData) {
  if (!selectedApi.value || (worker && !sessionKey.value)) return

  activeRequest?.abort()
  const controller = new AbortController()
  activeRequest = controller

  request.value = null
  response.value = null
  hasResponse.value = false
  isLoading.value = true

  try {
    const prepared = prepareShodanRequest(
      selectedApi.value,
      formData,
      worker ? sessionKey.value : configuredApiKey,
      directApiEnabled,
      worker
    )
    request.value = prepared.snapshot
    const result = await executeShodanRequest(prepared, controller.signal)
    if (activeRequest !== controller) return
    response.value = result
    hasResponse.value = true
  } catch (error) {
    if (activeRequest !== controller) return

    const payload: ApiErrorPayload = {
      error: error instanceof Error ? error.message : 'An unexpected error occurred.'
    }
    if (error instanceof ShodanRequestError && error.status !== undefined) {
      payload.status = error.status
    }
    response.value = payload
    hasResponse.value = true
  } finally {
    if (activeRequest === controller) {
      activeRequest = null
      isLoading.value = false
    }
  }
}
</script>

<template>
  <section class="hero" aria-labelledby="page-title">
    <p class="eyebrow">Shodan API workbench</p>
    <h1 id="page-title">Explore the Shodan API with clarity.</h1>
    <p class="hero-copy">
      Choose an endpoint, provide its parameters, and inspect the request and response.
      <template v-if="!worker">
        Requests retain the standard Shodan <code>base_url + key</code> contract.
      </template>
      <template v-else>Connect your Shodan account to run read-only requests.</template>
    </p>
  </section>

  <section v-if="worker && !sessionKey" class="card form-card" aria-labelledby="key-heading">
    <h2 id="key-heading">Connect your Shodan account</h2>
    <p>
      Paste your Shodan API key to get started. Explorer keeps it in this tab’s memory and uses it
      to authenticate requests to Shodan.
    </p>
    <p>
      <a href="https://account.shodan.io/" target="_blank" rel="noopener noreferrer">
        Get your Shodan API key
      </a>
    </p>
    <form @submit.prevent="connect">
      <div class="form-field">
        <label class="field-label" for="shodan-key">Shodan API key</label>
        <input
          id="shodan-key"
          v-model.trim="keyInput"
          type="password"
          autocomplete="off"
          :disabled="isConnecting"
          required
        />
      </div>
      <p v-if="keyError" class="validation-error" role="alert">{{ keyError }}</p>
      <div class="form-actions">
        <button class="button button-primary" type="submit" :disabled="isConnecting">
          {{ isConnecting ? 'Checking key…' : 'Connect' }}
        </button>
      </div>
    </form>
  </section>

  <div v-if="credentialNotice" class="notice notice-error" role="alert">
    {{ credentialNotice }}
  </div>

  <section
    v-if="!worker || sessionKey"
    class="card endpoint-picker"
    aria-labelledby="endpoint-heading"
  >
    <div class="section-heading">
      <div>
        <p class="step-label">Step 1</p>
        <h2 id="endpoint-heading">Select an endpoint</h2>
      </div>
      <button v-if="worker" class="button button-secondary" type="button" @click="disconnect">
        Disconnect key
      </button>
      <span v-else class="endpoint-count">
        {{ visibleGroups.reduce((total, group) => total + group.apis.length, 0) }} endpoints
      </span>
    </div>

    <label class="field-label" for="api-select">API endpoint</label>
    <div class="select-wrap">
      <select id="api-select" v-model="selectedApiName">
        <option value="">Choose an API…</option>
        <optgroup
          v-for="group in visibleGroups"
          :key="group.name"
          :label="`${group.chineseName} · ${group.name}`"
        >
          <option v-for="api in group.apis" :key="api.name" :value="api.name">
            {{ api.chineseName }} · {{ api.name }} · [{{ api.method ?? 'GET' }}]
            {{ api.endpoint }}
          </option>
        </optgroup>
      </select>
      <span aria-hidden="true">⌄</span>
    </div>
  </section>

  <template v-if="selectedApi">
    <ApiForm
      :key="selectedApi.name"
      :api="selectedApi"
      :disabled="Boolean(credentialNotice) || isLoading"
      @submit="handleSubmit"
    />
    <ApiOutput
      :key="selectedApi.name"
      :request="request"
      :response="response"
      :has-response="hasResponse"
      :is-loading="isLoading"
      @cancel="cancelRequest"
    />
  </template>
</template>

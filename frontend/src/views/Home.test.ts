import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { runtimeConfigKey } from '@/runtime/config'
import Home from '@/views/Home.vue'

afterEach(() => vi.unstubAllGlobals())

describe('Cloudflare connection', () => {
  it('unlocks endpoints only after validation and discards the key on disconnect', async () => {
    const key = 'test-shodan-key-1234567890'
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ error: 'Invalid key' }, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ plan: 'free' }))
      .mockResolvedValueOnce(Response.json({ plan: 'free' }))
    vi.stubGlobal('fetch', fetch)
    const wrapper = mount(Home, {
      global: {
        provide: {
          [runtimeConfigKey]: {
            shodanApiKey: '',
            directApiEnabled: false,
            deployment: 'cloudflare'
          }
        }
      }
    })
    try {
      expect(wrapper.find('#api-select').exists()).toBe(false)
      expect(fetch).not.toHaveBeenCalled()

      await wrapper.get('#shodan-key').setValue(key)
      await wrapper.get('form').trigger('submit')
      await flushPromises()
      expect(wrapper.get('[role="alert"]').text()).toContain('Shodan rejected')
      expect(wrapper.find('#api-select').exists()).toBe(false)

      await wrapper.get('form').trigger('submit')
      await flushPromises()
      expect(fetch).toHaveBeenLastCalledWith(
        '/api-info',
        expect.objectContaining({
          headers: expect.objectContaining({ Authorization: 'Bearer ' + key })
        })
      )
      expect(wrapper.find('#shodan-key').exists()).toBe(false)

      await wrapper.get('#api-select').setValue('API Plan Information')
      await wrapper.get('form').trigger('submit')
      await flushPromises()
      expect(wrapper.text()).toContain('[REDACTED]')
      expect(wrapper.text()).not.toContain(key)
      expect(wrapper.text()).toContain('free')

      await wrapper.get('button.button-secondary').trigger('click')
      expect(wrapper.find('#api-select').exists()).toBe(false)
      expect(wrapper.get<HTMLInputElement>('#shodan-key').element.value).toBe('')
    } finally {
      wrapper.unmount()
    }
  })
})

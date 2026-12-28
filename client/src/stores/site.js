import { defineStore } from 'pinia'
import { supabase } from '../lib/supabase'

export const useSiteStore = defineStore('site', {
  state: () => ({ settings: {}, plans: [], loaded: false }),
  getters: {
    whatsappUrl: (s) => {
      const n = (s.settings.whatsapp || '').replace(/\D/g, '')
      return n ? `https://wa.me/${n}` : ''
    },
    price: (s) => (slug) => {
      const p = s.plans.find((x) => x.slug === slug)
      return p ? Number(p.price).toLocaleString('es-AR') : '—'
    },
  },
  actions: {
    async load() {
      if (this.loaded) return
      const [s, p] = await Promise.all([
        supabase.from('site_settings').select('key, value'),
        supabase.from('plans').select('slug, price').eq('is_active', true),
      ])
      this.settings = Object.fromEntries((s.data || []).map((r) => [r.key, r.value]))
      this.plans = p.data || []
      this.loaded = !s.error && !p.error
    },
  },
})

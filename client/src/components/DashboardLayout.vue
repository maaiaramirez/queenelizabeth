<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSiteStore } from '../stores/site'
import { useAuthStore } from '../stores/auth'
import { rolLabel } from '../services/auth'

const auth = useAuthStore()
const router = useRouter()
const site = useSiteStore()
site.load()

const suspended = auth.role === 'student' && auth.profile?.payment_status === 'cancelado'

async function handleLogout() {
  await auth.logout()
  router.push({ name: 'home' })
}

const route = useRoute()
const open = ref(false)
watch(() => route.path, () => (open.value = false))

// Solo presentación: el acceso lo siguen controlando los guards y RLS
const groups = [
  { title: 'General', links: [{ to: '/dashboard', icon: '⊞', label: 'Resumen' }] },
  { title: 'Administración', roles: ['admin'], links: [
    { to: '/admin/usuarios', icon: '👥', label: 'Usuarios' },
    { to: '/comercial', icon: '💼', label: 'Gestión Comercial' }] },
  { title: 'Docencia', roles: ['teacher', 'admin'], links: [
    { to: '/panel', icon: '🛠️', label: 'Panel Docente' },
    { to: '/biblioteca', icon: '🗂️', label: 'Biblioteca de Materiales' }] },
  { title: 'Aprendizaje', links: [
    { to: '/clases', icon: '🎬', label: 'Clases grabadas' },
    { to: '/materiales', icon: '📂', label: 'Materiales' },
    { to: '/test-de-nivel', icon: '📝', label: 'Test de Nivel' }] },
]
const visible = computed(() => groups.filter((g) => !g.roles || g.roles.includes(auth.role)))
const title = computed(() => groups.flatMap((g) => g.links).find((l) => l.to === route.path)?.label || 'Mi campus')
</script>

<template>
  <div v-if="suspended" class="dashboard" style="display: flex; align-items: center; justify-content: center; min-height: 100vh; background: var(--navy)">
    <div class="dash__panel" style="max-width: 420px; text-align: center">
      <div style="font-size: 2.5rem; margin-bottom: 0.5rem">🔒</div>
      <h2 style="color: var(--navy); margin-bottom: 0.5rem">Cuenta suspendida</h2>
      <p style="opacity: 0.75; margin-bottom: 1.5rem">
        Tu cuenta está suspendida debido a una baja. Si creés que esto es un error o querés reactivarla,
        contactá a la academia.
      </p>
      <p v-if="site.whatsappUrl"><a :href="site.whatsappUrl" target="_blank" rel="noopener">Escribinos por WhatsApp</a></p>
      <button class="btn btn--primary" @click="handleLogout">Salir</button>
    </div>
  </div>

  <div v-else class="dashboard" @keydown.esc="open = false">
    <aside id="dash-menu" class="sidebar" :class="{ 'is-open': open }">
      <div class="sidebar__user">
        <div class="sidebar__avatar">{{ auth.initials }}</div>
        <div class="sidebar__user-info">
          <strong>{{ auth.firstName }}</strong>
          <span>{{ rolLabel(auth.role) }}</span>
        </div>
      </div>
      <nav class="sidebar__nav" aria-label="Menú">
        <template v-for="g in visible" :key="g.title">
          <p class="sidebar__group">{{ g.title }}</p>
          <RouterLink v-for="link in g.links" :key="link.to" :to="link.to" class="sidebar__link"
            active-class="sidebar__link--active" @click="open = false">
            <span class="sidebar__icon" aria-hidden="true">{{ link.icon }}</span> {{ link.label }}
          </RouterLink>
        </template>
      </nav>
      <button type="button" class="btn btn--sm" @click="handleLogout">Salir</button>
    </aside>
    <button v-if="open" type="button" class="backdrop" aria-label="Cerrar menú" @click="open = false"></button>

    <main class="dash__main">
      <div class="topbar">
        <button type="button" class="btn btn--sm topbar__menu" aria-controls="dash-menu" :aria-expanded="open" @click="open = !open">☰ Menú</button>
        <span class="topbar__title">{{ title }}</span>
        <RouterLink v-if="route.path !== '/dashboard'" to="/dashboard" class="btn btn--sm">Volver al resumen</RouterLink>
        <span class="topbar__badge">{{ rolLabel(auth.role) }}</span>
      </div>
      <div class="dash__content"><slot /></div>
    </main>
  </div>
</template>

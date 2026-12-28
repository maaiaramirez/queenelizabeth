<script setup>
import { onMounted, ref } from 'vue'
import DashboardLayout from '../components/DashboardLayout.vue'
import ActivityGame from '../components/ActivityGame.vue'
import { useAuthStore } from '../stores/auth'
import { useToastStore } from '../stores/toast'
import * as api from '../services/classes'

const auth = useAuthStore()
const toast = useToastStore()
const courses = ref([])
const videos = ref({})
const done = ref(new Set())
const activities = ref([])
const playing = ref(null)
const loading = ref(true)

// RLS solo devuelve los videos que este usuario puede ver
async function load() {
  try {
    const [list, vids, progress, acts] = await Promise.all([
      api.fetchClassList(), api.fetchVideos(), api.fetchProgress(auth.profile.id), api.fetchLessonActivities(),
    ])
    videos.value = Object.fromEntries(vids.map((v) => [v.lesson_id, v]))
    done.value = new Set(progress.map((p) => p.lesson_id))
    activities.value = acts
    courses.value = list.map((c) => ({ ...c, lessons: [...c.lessons].sort((a, b) => a.position - b.position) }))
  } catch (err) {
    console.error(err)
    toast.show('⚠ No se pudieron cargar las clases.')
  } finally {
    loading.value = false
  }
}

async function complete(id) {
  try {
    await api.completeLesson(id)
    toast.show('🏅 Logro: clase completada')
    await load()
  } catch {
    toast.show('⚠ No se pudo registrar el avance.')
  }
}

onMounted(load)
</script>

<template>
  <DashboardLayout>
    <div class="dash__header">
      <h1 class="dash__title">Clases grabadas</h1>
      <p class="dash__subtitle">Tu nivel: {{ auth.profile.level || 'rendí el Test de Nivel para asignarlo (por ahora A1)' }}</p>
    </div>
    <p v-if="loading">Cargando…</p>
    <div v-for="c in courses" :key="c.id" class="dash__panel" style="margin-top: 1.25rem">
      <h3>{{ c.title }} · {{ c.level }}</h3>
      <div v-for="l in c.lessons" :key="l.id" class="lesson__item" style="cursor: default; flex-wrap: wrap">
        <div class="lesson__info" style="flex: 1">
          <strong>{{ done.has(l.id) ? '✅' : videos[l.id] ? '▶' : '🔒' }} {{ l.title }}</strong>
          <span>{{ videos[l.id]?.description || (videos[l.id] ? '' : 'Bloqueada o todavía no publicada') }}</span>
        </div>
        <template v-if="videos[l.id]">
          <a class="btn btn--ghost btn--sm" :href="videos[l.id].video_url" target="_blank" rel="noopener">Ver clase</a>
          <button v-for="a in activities.filter((x) => x.lesson_id === l.id)" :key="a.id" class="btn btn--ghost btn--sm" @click="playing = a">🎮 {{ a.title }}</button>
          <button v-if="!done.has(l.id)" class="btn btn--primary btn--sm" @click="complete(l.id)">Marcar completada</button>
        </template>
      </div>
    </div>
    <ActivityGame v-if="playing" :activity="playing" @close="playing = null" />
  </DashboardLayout>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useAuthStore } from '../../stores/auth'
import { useToastStore } from '../../stores/toast'
import { fetchAllActivitiesAdmin } from '../../services/activities'
import * as api from '../../services/classes'
import { fetchCoursesForTeacher } from '../../services/courses'

const auth = useAuthStore()
const toast = useToastStore()
const lessons = ref([])
const videos = ref([])
const activities = ref([])
const form = reactive({ lessonId: '', url: '', description: '', published: false, activityId: '' })
const selected = computed(() => lessons.value.find((l) => String(l.id) === String(form.lessonId)))

// Se vuelve a consultar al abrir el selector para incluir lecciones recién creadas
async function load() {
  try {
    let courses = await api.fetchClassList()
    if (!auth.isAdmin) {
      const mine = new Set((await fetchCoursesForTeacher(auth.profile.id)).map((c) => c.id))
      courses = courses.filter((c) => mine.has(c.id))
    }
    lessons.value = courses.flatMap((c) => c.lessons.map((l) => ({ ...l, label: `${c.level} · ${c.title} · ${l.position}. ${l.title}` })))
    videos.value = await api.fetchVideos()
    if (auth.isAdmin) activities.value = await fetchAllActivitiesAdmin()
  } catch (err) {
    console.error(err)
    toast.show('⚠ No se pudieron cargar las lecciones.')
  }
}

function fill() {
  const v = videos.value.find((x) => String(x.lesson_id) === String(form.lessonId))
  Object.assign(form, { url: v?.video_url || '', description: v?.description || '', published: !!v?.is_published, activityId: '' })
}

async function save() {
  if (!selected.value || !form.url.startsWith('https://')) return toast.show('⚠ Elegí una lección y un enlace https://')
  try {
    await api.saveLessonVideo(selected.value.id, form.url.trim(), form.description, form.published)
    if (form.activityId) await api.linkActivity(form.activityId, selected.value.id)
    toast.show('✓ Clase guardada')
    await load()
  } catch (err) {
    console.error(err)
    toast.show('⚠ No se pudo guardar la clase.')
  }
}

onMounted(load)
</script>

<template>
  <div class="dash__panel">
    <h3>Clases grabadas</h3>
    <form @submit.prevent="save" style="margin-top: 1rem">
      <div class="form-field">
        <label>Lección (se crea arriba)</label>
        <select v-model="form.lessonId" @focus="load" @change="fill">
          <option v-for="l in lessons" :key="l.id" :value="l.id">{{ l.label }}</option>
        </select>
      </div>
      <div class="form-field"><label>Enlace del video</label><input v-model="form.url" type="url" /></div>
      <div class="form-field"><label>Descripción</label><input v-model="form.description" type="text" /></div>
      <div v-if="auth.isAdmin" class="form-field">
        <label>Vincular actividad (opcional)</label>
        <select v-model="form.activityId">
          <option value="">—</option>
          <option v-for="a in activities" :key="a.id" :value="a.id">{{ a.title }}</option>
        </select>
      </div>
      <label><input v-model="form.published" type="checkbox" /> Publicada</label>
      <button type="submit" class="btn btn--primary btn--sm" style="margin-left: 1rem">Guardar</button>
    </form>
  </div>
</template>

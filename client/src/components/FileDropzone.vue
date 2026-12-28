<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps({
  modelValue: { type: [File, null], default: null },
  accept: { type: String, default: '.pdf,.doc,.docx,.ppt,.pptx,image/*,audio/*,video/*' },
  hint: { type: String, default: 'Hacé clic o arrastrá el archivo acá' },
  maxMb: { type: Number, default: 50 },
  busy: Boolean,
  error: { type: String, default: '' },
  success: { type: String, default: '' },
})
const emit = defineEmits(['update:modelValue'])
const input = ref(null)
const dragging = ref(false)
const invalid = ref('')
const preview = ref('')
const size = computed(() => {
  const b = props.modelValue?.size || 0
  return b < 1048576 ? `${Math.ceil(b / 1024)} KB` : `${(b / 1048576).toFixed(1)} MB`
})

const allowed = (f) => props.accept.split(',').some((a) =>
  a.endsWith('/*') ? f.type.startsWith(a.slice(0, -1)) : f.name.toLowerCase().endsWith(a))

function pick(file) {
  dragging.value = false
  if (!file || props.busy) return
  invalid.value = !allowed(file) ? 'Ese formato no está permitido.'
    : file.size > props.maxMb * 1048576 ? `El archivo supera los ${props.maxMb} MB.` : ''
  emit('update:modelValue', invalid.value ? null : file)
  if (input.value) input.value.value = ''
}

watch(() => props.modelValue, (f) => {
  if (preview.value) URL.revokeObjectURL(preview.value)
  preview.value = f?.type.startsWith('image/') ? URL.createObjectURL(f) : ''
}, { immediate: true })
onBeforeUnmount(() => preview.value && URL.revokeObjectURL(preview.value))
</script>

<template>
  <div class="dz" :class="{ 'dz--drag': dragging }" @dragover.prevent="dragging = true"
    @dragleave="dragging = false" @drop.prevent="pick($event.dataTransfer.files[0])">
    <button type="button" class="dz__pick" :disabled="busy" @click="input.click()">
      <img v-if="preview" :src="preview" alt="" />
      <span v-else class="dz__icon" aria-hidden="true">{{ modelValue ? '📄' : '⬆️' }}</span>
      <span>
        <strong>{{ modelValue ? modelValue.name : hint }}</strong>
        <small>{{ modelValue ? `${size} · clic para reemplazar` : `PDF, Office, imágenes, audio o video. Máximo ${maxMb} MB` }}</small>
      </span>
    </button>
    <button v-if="modelValue && !busy" type="button" class="btn btn--sm" @click="emit('update:modelValue', null)">Quitar</button>
    <input ref="input" type="file" :accept="accept" hidden @change="pick($event.target.files[0])" />
    <progress v-if="busy" aria-label="Subiendo archivo" />
    <p v-if="invalid || error" role="alert" style="color:var(--danger)">{{ invalid || error }}</p>
    <p v-else-if="success" role="status" style="color:var(--success)">{{ success }}</p>
  </div>
</template>

<style scoped>
.dz { display:flex; flex-wrap:wrap; align-items:center; gap:.5rem; padding:.75rem;
  border:2px dashed var(--border); border-radius:12px; background:var(--surface); }
.dz--drag, .dz:focus-within { border-color:var(--accent); background:var(--gold-pale); }
.dz__pick { flex:1 1 14rem; min-width:0; display:flex; align-items:center; gap:.9rem; padding:.5rem;
  border:0; background:none; text-align:left; cursor:pointer; color:var(--text-dark); overflow-wrap:anywhere; }
.dz__icon { font-size:1.8rem; }
img { width:3.5rem; height:3.5rem; object-fit:cover; border-radius:8px; }
strong, small { display:block; } small { color:var(--text-muted); }
progress, p { flex-basis:100%; width:100%; margin:0; accent-color:var(--accent); }
</style>

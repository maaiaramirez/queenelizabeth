<script setup>
import { useId, ref } from 'vue'
const model = defineModel({ type: String, default: '' })
defineProps({ label: { type: String, required: true } })
const id = useId()
const input = ref(null)
const clear = () => { model.value = ''; input.value.focus() }
</script>

<template>
  <div class="bar" role="search">
    <div class="box">
      <label :for="id" class="sr">{{ label }}</label>
      <span aria-hidden="true">🔍</span>
      <input :id="id" ref="input" v-model="model" type="text" :placeholder="label" autocomplete="off" @keydown.esc="clear" />
      <button v-if="model" type="button" aria-label="Limpiar búsqueda" @click="clear">✕</button>
    </div>
    <slot name="filters" />
    <slot name="actions" />
  </div>
</template>

<style scoped>
.bar { display:flex; flex-wrap:wrap; gap:.75rem; align-items:stretch; margin:1rem 0; }
.box { flex:1 1 20rem; display:flex; align-items:center; gap:.6rem; min-height:2.9rem; padding:0 .9rem;
  background:var(--surface); border:1px solid var(--border); border-radius:10px; }
.box:focus-within { border-color:var(--accent); box-shadow:var(--focus); }
input { flex:1; min-width:0; border:0; outline:0; background:transparent; font:inherit; color:var(--text-dark); }
button { border:0; background:none; cursor:pointer; min-width:2rem; min-height:2rem; color:var(--text-muted); }
.bar :deep(select) { min-height:2.9rem; padding:0 .8rem; border:1px solid var(--border); border-radius:10px; background:var(--surface); }
.sr { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
@media (max-width:560px) { .box, .bar :deep(select), .bar :deep(.btn) { flex:1 1 100%; } }
</style>

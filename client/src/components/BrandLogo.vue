<script setup>
import { ref } from 'vue'

// glob: si el archivo no existe, el build no falla y queda la corona
const found = import.meta.glob('../assets/brand/logoqueen.jpeg', { eager: true, import: 'default' })
const src = Object.values(found)[0]
const failed = ref(false)
</script>

<template>
  <img v-if="src && !failed" :src="src" alt="Logo de Queen Elizabeth Academy" width="120" height="120"
    style="width: 7.5rem; height: 7.5rem; object-fit: contain; border-radius: 50%" @error="failed = true" />
  <span v-else class="crest__crown" role="img" aria-label="Queen Elizabeth Academy">♛</span>
</template>

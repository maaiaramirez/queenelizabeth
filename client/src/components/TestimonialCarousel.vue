<script setup>
import { computed, ref } from 'vue'
import { testimonios } from '../data/testimonios'

const photos = import.meta.glob('../assets/testimonios/*.{jpg,jpeg,png,webp}', { eager: true, import: 'default' })
const i = ref(0)
const t = computed(() => testimonios[i.value])
const photo = computed(() => photos[`../assets/testimonios/${t.value.foto}`])
const go = (step) => (i.value = (i.value + step + testimonios.length) % testimonios.length)
</script>

<template>
  <div v-if="testimonios.length" class="carousel" role="region" aria-roledescription="carrusel" aria-label="Testimonios"
    @keydown.left="go(-1)" @keydown.right="go(1)">
    <figure class="test__card" aria-live="polite">
      <blockquote class="test__quote">“{{ t.texto }}”</blockquote>
      <figcaption class="test__author">
        <img v-if="photo" :src="photo" :alt="`Foto de ${t.nombre}`" class="test__avatar" style="object-fit: cover" />
        <span v-else class="test__avatar test__avatar--1" aria-hidden="true"></span>
        <div><strong>{{ t.nombre }}</strong><span>{{ t.detalle }}</span></div>
      </figcaption>
    </figure>
    <div class="carousel__nav">
      <button type="button" class="btn btn--sm" aria-label="Testimonio anterior" @click="go(-1)">←</button>
      <span>{{ i + 1 }} / {{ testimonios.length }}</span>
      <button type="button" class="btn btn--sm" aria-label="Testimonio siguiente" @click="go(1)">→</button>
    </div>
  </div>
</template>

<style scoped>
.carousel { max-width: 40rem; margin: 0 auto; }
.carousel figure { margin: 0; }
.carousel__nav { display: flex; justify-content: center; align-items: center; gap: 1rem; margin-top: 1rem; }
</style>

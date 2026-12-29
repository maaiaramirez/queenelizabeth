<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

// Toma todas las fotos de la carpeta, ordenadas por nombre
const files = import.meta.glob('../assets/testimonios/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG}', { eager: true, import: 'default' })
const photos = Object.keys(files).sort().map((k) => files[k])
const slides = photos.length ? photos : [null, null, null]
const i = ref(0)
const go = (step) => (i.value = (i.value + step + slides.length) % slides.length)
// Avance automático; se frena con el mouse o el foco encima, o con el botón
const paused = ref(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
const hover = ref(false)
let timer
const restart = () => {
  clearInterval(timer)
  timer = setInterval(() => !paused.value && !hover.value && !document.hidden && go(1), 4500)
}
onMounted(restart)
onBeforeUnmount(() => clearInterval(timer))
let startX = 0
const swipe = (e) => {
  const dx = e.changedTouches[0].clientX - startX
  if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1)
}
</script>

<template>
  <div class="carousel" role="region" aria-roledescription="carrusel" aria-label="Fotos de testimonios"
    tabindex="0" @mouseenter="hover = true" @mouseleave="hover = false"
    @focusin="hover = true" @focusout="hover = false" @click="restart" @keydown.left="go(-1)" @keydown.right="go(1)">
    <div class="frame" @touchstart.passive="startX = $event.touches[0].clientX" @touchend="swipe">
      <div class="track">
        <div v-for="(src, n) in slides" :key="n" class="slide" :class="{ active: n === i }" :aria-hidden="n !== i">
          <img v-if="src" :src="src" :alt="`Testimonio ${n + 1} de ${slides.length}`" loading="lazy" />
          <span v-else>📷 Foto {{ n + 1 }} próximamente</span>
        </div>
      </div>
      <button type="button" class="arrow arrow--prev" aria-label="Foto anterior" @click="go(-1)">‹</button>
      <button type="button" class="arrow arrow--next" aria-label="Foto siguiente" @click="go(1)">›</button>
    </div>
    <div class="dots">
      <button type="button" class="pause" :aria-label="paused ? 'Reproducir' : 'Pausar'" @click="paused = !paused">{{ paused ? '▶' : '❚❚' }}</button>
      <button v-for="(_, n) in slides" :key="n" type="button" :class="{ on: n === i }"
        :aria-label="`Ver foto ${n + 1}`" :aria-current="n === i" @click="i = n"></button>
    </div>
  </div>
</template>

<style scoped>
.carousel { max-width:28rem; margin:0 auto; }
.frame { position:relative; overflow:hidden; border-radius:16px; background:var(--navy); box-shadow:var(--shadow-md); }
.track { display:grid; }
.slide { grid-area:1/1; aspect-ratio:4/5; display:flex; align-items:center; justify-content:center; color:#fff;
  opacity:0; visibility:hidden; transform:scale(1.06);
  transition:opacity .9s ease, transform 1.2s ease, visibility .9s; }
.slide.active { opacity:1; visibility:visible; transform:none; }
img { width:100%; height:100%; object-fit:contain; }
.arrow { position:absolute; top:50%; translate:0 -50%; width:2.75rem; height:2.75rem; border:0; border-radius:50%;
  background:var(--red); color:#fff; font-size:1.6rem; cursor:pointer; }
.arrow--prev { left:.6rem; } .arrow--next { right:.6rem; }
.dots { display:flex; justify-content:center; flex-wrap:wrap; gap:.5rem; margin-top:1rem; }
.dots button { width:.75rem; height:.75rem; padding:0; border:0; border-radius:50%; background:var(--border); cursor:pointer; transition:width .3s ease, background-color .3s ease; }
.dots button.on { width:2rem; border-radius:99px; background:var(--red); }
.dots .pause { width:auto; height:auto; margin-right:.5rem; background:none; color:var(--navy); font-size:.75rem; }
@media (prefers-reduced-motion:reduce) { .slide { transition:none; transform:none; } }
</style>

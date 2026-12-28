import { defineStore } from 'pinia'

// Conserva búsquedas y filtros al cambiar de sección (solo en memoria)
export const useUiStore = defineStore('ui', {
  state: () => ({ userSearch: '', userRole: '', testSearch: '', studentSearch: '', saleSearch: '' }),
})

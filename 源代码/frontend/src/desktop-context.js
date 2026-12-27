import { storageStatus } from './household'
import { ref, onMounted, onBeforeUnmount } from 'vue'

// Desktop-only controls must stop filtering as soon as the screen returns to handset size.
export function useDesktopWorkspace(minWidth = 1024) {
  const wide = ref(false)
  let query
  const sync = () => { wide.value = !!query?.matches }
  onMounted(() => {
    query = window.matchMedia('(min-width: ' + minWidth + 'px)')
    sync()
    query.addEventListener('change', sync)
  })
  onBeforeUnmount(() => query?.removeEventListener('change', sync))
  return wide
}

export function inventoryOverview(household) {
  const ids = new Set([
    ...Object.entries(household.stock || {}).filter(([,grams]) => grams > 0).map(([id]) => id),
    ...(household.custom || []).filter(item => item.grams > 0).map(item => String(item.id))
  ])
  const due = [...ids].flatMap(id => {
    const meta = household.storage?.[id]
    const status = storageStatus(meta)
    return status ? [{id, name: meta.name, status, expires: meta.expires}] : []
  }).sort((a,b)=>a.expires.localeCompare(b.expires))
  return { count: ids.size, due }
}

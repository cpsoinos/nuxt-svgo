<template>
  <div class="page">
    <header class="header">
      <div class="header-row">
        <div class="brand">
          <span class="count-pill" :aria-label="`${icons.length} icons`">
            {{ icons.length }}
          </span>
        </div>

        <div class="search" :class="{ focused: searchFocused }" role="search">
          <svg class="search-icon" viewBox="0 0 24 24" width="14" height="14" aria-hidden>
            <path
              fill="currentColor"
              d="M10 2a8 8 0 1 0 4.9 14.3l5.4 5.4 1.4-1.4-5.4-5.4A8 8 0 0 0 10 2zm0 2a6 6 0 1 1 0 12 6 6 0 0 1 0-12z"
            />
          </svg>
          <input
            ref="searchInput"
            v-model="search"
            type="text"
            placeholder="Search icons…"
            aria-label="Search icons"
            spellcheck="false"
            @focus="searchFocused = true"
            @blur="searchFocused = false"
            @keydown.esc="clearSearchAndBlur"
          />
          <button
            v-if="search"
            type="button"
            class="search-clear"
            title="Clear search"
            aria-label="Clear search"
            @click="clearSearch"
          >
            ×
          </button>
        </div>

        <div class="segmented" role="group" aria-label="Sort icons">
          <button
            v-for="option in sortOptions"
            :key="option.value"
            type="button"
            class="segmented-item"
            :class="{ active: sortBy === option.value }"
            :aria-pressed="sortBy === option.value"
            @click="sortBy = option.value"
          >
            {{ option.label }}
          </button>
        </div>

        <div v-if="icons.length" class="stats">
          <span class="stat" title="Total size before SVGO optimization">
            {{ formatBytes(totalOriginal) }}
          </span>
          <span class="stat-arrow" aria-hidden>→</span>
          <span class="stat stat-accent" title="Total size after SVGO optimization">
            {{ formatBytes(totalOptimized) }}
          </span>
          <span v-if="totalOriginal" class="stat stat-badge" title="Total size savings">
            −{{ savingsPercent }}%
          </span>
        </div>
      </div>

      <div v-if="search" class="header-sub" role="status">
        {{ filteredIcons.length }} of {{ icons.length }} icons match “{{ search }}”
      </div>
    </header>

    <main class="content">
      <div v-if="pending" class="center-state">
        <NLoading />
      </div>

      <NTip v-else-if="error" n="red6 dark:red5" icon="carbon:warning-alt" class="error-tip">
        {{ error }}
      </NTip>

      <div v-else-if="!filteredIcons.length" class="center-state empty-state">
        <svg viewBox="0 0 24 24" width="40" height="40" aria-hidden>
          <path
            fill="currentColor"
            d="M15.5 14h-.79l-.28-.27a6.5 6.5 0 0 0 1.48-5.34c-.47-2.78-2.79-5-5.59-5.34a6.505 6.505 0 0 0-7.27 7.27c.34 2.8 2.56 5.12 5.34 5.59a6.5 6.5 0 0 0 5.34-1.48l.27.28v.79l4.25 4.25c.41.41 1.08.41 1.49 0 .41-.41.41-1.08 0-1.49L15.5 14zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"
          />
        </svg>
        <p>No icons found{{ search ? ` for “${search}”` : '' }}</p>
        <button v-if="search" type="button" class="reset-btn" @click="clearSearch">
          Clear search
        </button>
      </div>

      <div v-else class="grid">
        <IconCard v-for="icon in filteredIcons" :key="icon.path" :icon="icon" />
      </div>
    </main>
  </div>
</template>

<script setup>
  import { onDevtoolsClientConnected } from '@nuxt/devtools-kit/iframe-client'
  import { computed, onBeforeUnmount, ref } from 'vue'

  const RPC_NAMESPACE = 'nuxt-svgo-rpc'

  const icons = ref([])
  const search = ref('')
  const searchFocused = ref(false)
  const searchInput = ref(null)
  const error = ref(null)
  const pending = ref(true)
  const sortBy = ref('name')

  const sortOptions = [
    { label: 'Name', value: 'name' },
    { label: 'Size', value: 'size' },
    { label: 'Savings', value: 'savings' },
  ]

  function clearSearch() {
    search.value = ''
    searchInput.value?.focus()
  }

  function clearSearchAndBlur() {
    search.value = ''
    searchInput.value?.blur()
  }

  const filteredIcons = computed(() => {
    const query = search.value.trim().toLowerCase()
    let list = icons.value
    if (query) {
      list = list.filter(
        (icon) =>
          icon.componentName.toLowerCase().includes(query) ||
          icon.name.toLowerCase().includes(query) ||
          icon.path.toLowerCase().includes(query),
      )
    }
    list = [...list]
    if (sortBy.value === 'size') {
      list.sort((a, b) => a.optimizedSize - b.optimizedSize)
    } else if (sortBy.value === 'savings') {
      list.sort(
        (a, b) => b.unoptimizedSize - b.optimizedSize - (a.unoptimizedSize - a.optimizedSize),
      )
    } else {
      list.sort((a, b) => a.componentName.localeCompare(b.componentName))
    }
    return list
  })

  const totalOriginal = computed(() =>
    icons.value.reduce((total, icon) => total + icon.unoptimizedSize, 0),
  )
  const totalOptimized = computed(() =>
    icons.value.reduce((total, icon) => total + icon.optimizedSize, 0),
  )
  const savingsPercent = computed(() =>
    totalOriginal.value ? Math.round((1 - totalOptimized.value / totalOriginal.value) * 100) : 0,
  )

  const noConnectionTimer = setTimeout(() => {
    if (pending.value) {
      pending.value = false
      error.value =
        'No DevTools connection. Open this page from the Nuxt DevTools panel of a running app.'
    }
  }, 3000)

  onDevtoolsClientConnected(async (client) => {
    clearTimeout(noConnectionTimer)
    try {
      const rpc = client.devtools.extendClientRpc(RPC_NAMESPACE, {})
      const response = await rpc.listIcons()
      error.value = null
      icons.value = response?.icons ?? []
    } catch (e) {
      error.value = e?.message || 'Failed to load icons'
    } finally {
      pending.value = false
    }
  })

  onBeforeUnmount(() => clearTimeout(noConnectionTimer))
</script>

<style scoped>
  .page {
    display: flex;
    flex-direction: column;
    height: 100%;
    color: var(--svgo-text);
  }

  /* ---------- Header ---------- */

  .header {
    position: sticky;
    top: 0;
    z-index: 10;
    padding: 12px 16px 10px;
    background-color: color-mix(in srgb, var(--svgo-page) 85%, transparent);
    backdrop-filter: blur(8px);
    border-bottom: 1px solid var(--svgo-border);
  }

  .header-row {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .count-pill {
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    color: var(--svgo-muted);
    background-color: color-mix(in srgb, var(--svgo-muted) 12%, transparent);
  }

  /* ---------- Search ---------- */

  .search {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: 1;
    min-width: 180px;
    max-width: 340px;
    padding: 0 10px;
    height: 32px;
    border-radius: 8px;
    border: 1px solid var(--svgo-border);
    background-color: var(--svgo-card);
    color: var(--svgo-muted);
    transition:
      border-color 0.15s ease,
      box-shadow 0.15s ease;
  }

  .search.focused {
    border-color: var(--svgo-accent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--svgo-accent) 20%, transparent);
  }

  .search-icon {
    flex: none;
  }

  .search input {
    flex: 1;
    min-width: 0;
    height: 100%;
    border: none;
    outline: none;
    background: transparent;
    font-size: 13px;
    color: var(--svgo-text);
  }

  .search input::placeholder {
    color: var(--svgo-muted);
    opacity: 0.8;
  }

  .search-clear {
    flex: none;
    width: 18px;
    height: 18px;
    border: none;
    border-radius: 50%;
    font-size: 14px;
    line-height: 1;
    color: var(--svgo-muted);
    background-color: color-mix(in srgb, var(--svgo-muted) 15%, transparent);
    cursor: pointer;
  }

  .search-clear:hover {
    color: var(--svgo-text);
  }

  /* ---------- Segmented sort control ---------- */

  .segmented {
    display: inline-flex;
    padding: 2px;
    border-radius: 8px;
    border: 1px solid var(--svgo-border);
    background-color: color-mix(in srgb, var(--svgo-muted) 8%, transparent);
  }

  .segmented-item {
    padding: 4px 10px;
    border: none;
    border-radius: 6px;
    font-size: 12px;
    color: var(--svgo-muted);
    background: transparent;
    cursor: pointer;
    transition:
      background-color 0.15s ease,
      color 0.15s ease;
  }

  .segmented-item.active {
    color: var(--svgo-text);
    font-weight: 600;
    background-color: var(--svgo-card);
    box-shadow: var(--svgo-shadow);
  }

  /* ---------- Stats ---------- */

  .stats {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-left: auto;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }

  .stat {
    color: var(--svgo-muted);
  }

  .stat-accent {
    color: var(--svgo-accent);
    font-weight: 600;
  }

  .stat-arrow {
    color: var(--svgo-muted);
    opacity: 0.7;
  }

  .stat-badge {
    padding: 2px 7px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    color: var(--svgo-accent);
    background-color: color-mix(in srgb, var(--svgo-accent) 14%, transparent);
  }

  .header-sub {
    margin-top: 8px;
    font-size: 12px;
    color: var(--svgo-muted);
  }

  /* ---------- Content ---------- */

  .content {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 12px;
    padding: 16px;
  }

  .center-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 64px 16px;
    color: var(--svgo-muted);
  }

  .empty-state svg {
    opacity: 0.4;
  }

  .empty-state p {
    margin: 0;
    font-size: 13px;
  }

  .reset-btn {
    padding: 6px 14px;
    border-radius: 8px;
    border: 1px solid var(--svgo-border);
    font-size: 12px;
    color: var(--svgo-text);
    background-color: var(--svgo-card);
    cursor: pointer;
  }

  .reset-btn:hover {
    background-color: var(--svgo-card-hover);
  }

  .error-tip {
    margin: 16px;
  }

  /* Keyboard focus from the palette, not the UA default ring. */
  .segmented-item:focus-visible,
  .search-clear:focus-visible,
  .reset-btn:focus-visible {
    outline: 2px solid var(--svgo-accent);
    outline-offset: 2px;
  }

  /* DevTools panels are often narrow: pair the brand with the stats and the
     search with the sort control so the header stays two rows instead of four. */
  @media (max-width: 550px) {
    .brand {
      order: 1;
    }

    .stats {
      order: 2;
    }

    .search {
      order: 3;
      min-width: 120px;
    }

    .segmented {
      order: 4;
    }
  }
</style>

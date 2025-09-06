<template>
  <div class="icon-card" :title="icon.path">
    <!-- eslint-disable-next-line vue/no-v-html -->
    <div class="icon-preview" v-html="icon.content" />

    <div class="icon-name" :title="`Copy <${icon.componentName} />`">{{ icon.componentName }}</div>
    <div v-if="icon.name && icon.name.includes('/')" class="icon-path" :title="icon.path">
      {{ icon.name }}
    </div>

    <div class="icon-meta">
      <span class="icon-size-old">{{ formatBytes(icon.unoptimizedSize) }}</span>
      <span aria-hidden>→</span>
      <span class="icon-size">{{ formatBytes(icon.optimizedSize) }}</span>
      <span v-if="savedPercent" class="icon-savings">−{{ savedPercent }}%</span>
    </div>

    <div class="icon-actions" @click.stop>
      <button class="icon-btn" @click="copy(usage)">Copy tag</button>
      <button class="icon-btn" @click="copy(icon.content)">Copy SVG</button>
    </div>

    <transition name="copied-fade">
      <div v-if="copied" class="icon-copied">
        <span class="copied-check">✓</span>
        Copied!
      </div>
    </transition>
  </div>
</template>

<script setup>
  import { computed, ref } from 'vue'

  const props = defineProps({
    icon: { type: Object, required: true },
  })

  const copied = ref(false)
  let copyTimeout

  const usage = computed(() => `<${props.icon.componentName} />`)

  const savedPercent = computed(() => {
    const { unoptimizedSize, optimizedSize } = props.icon
    if (!unoptimizedSize) return 0
    return Math.round((1 - optimizedSize / unoptimizedSize) * 100)
  })

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // Clipboard API unavailable (e.g. insecure context) – fall back to execCommand
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      textarea.remove()
    }
    copied.value = true
    clearTimeout(copyTimeout)
    copyTimeout = setTimeout(() => (copied.value = false), 1200)
  }
</script>

<style scoped>
  .icon-card {
    position: relative;
    display: flex;
    flex-direction: column;
    padding: 10px;
    border-radius: 10px;
    background-color: var(--svgo-card);
    border: 1px solid var(--svgo-border);
    box-shadow: var(--svgo-shadow);
    transition:
      background-color 0.15s ease,
      border-color 0.15s ease;
  }

  /* Light "artboard" tile so black and colored SVGs stay visible in dark mode */
  .icon-preview {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 64px;
    border-radius: 8px;
    background-color: var(--svgo-tile);
  }

  .icon-preview :deep(svg) {
    max-width: 40px;
    max-height: 40px;
    width: auto;
    height: auto;
  }

  .icon-name {
    margin-top: 8px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    color: var(--svgo-text);
    text-align: center;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .icon-path {
    margin-top: 2px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 10px;
    color: var(--svgo-muted);
    text-align: center;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .icon-meta {
    display: flex;
    align-items: center;
    gap: 5px;
    margin-top: 4px;
    font-size: 11px;
    color: var(--svgo-muted);
  }

  .icon-size-old {
    text-decoration: line-through;
    opacity: 0.75;
  }

  .icon-size {
    color: var(--svgo-text);
  }

  .icon-savings {
    margin-left: auto;
    color: var(--svgo-accent);
    font-weight: 600;
  }

  .icon-actions {
    display: flex;
    gap: 6px;
    /* Push the buttons to the card bottom so they align across cards
       of different heights (e.g. with/without the path line). */
    margin-top: auto;
    padding-top: 8px;
  }

  .icon-btn {
    flex: 1;
    padding: 4px 6px;
    font-size: 11px;
    color: var(--svgo-text);
    background-color: transparent;
    border: 1px solid var(--svgo-border);
    border-radius: 6px;
    cursor: pointer;
    transition: background-color 0.15s ease;
  }

  .icon-btn:hover {
    background-color: var(--svgo-card-hover);
  }

  .icon-copied {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    border-radius: 10px;
    font-size: 13px;
    font-weight: 600;
    color: var(--svgo-accent);
    background-color: color-mix(in srgb, var(--svgo-card) 85%, transparent);
    pointer-events: none;
  }

  .copied-check {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    font-size: 12px;
    color: #fff;
    background-color: var(--svgo-accent);
  }

  .copied-fade-enter-active,
  .copied-fade-leave-active {
    transition: opacity 0.15s ease;
  }

  .copied-fade-enter-from,
  .copied-fade-leave-to {
    opacity: 0;
  }
</style>

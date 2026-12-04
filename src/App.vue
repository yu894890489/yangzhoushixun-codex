<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { ChevronRight, ClipboardList, Compass, Layers3, MonitorPlay, Snowflake } from 'lucide-vue-next'
import Training from './Training.vue'
import Candidate from './Candidate.vue'
import Teacher from './Teacher.vue'

const items = [
  { id: 'training', icon: MonitorPlay, label: 'CDU 操作演示', component: Training },
  { id: 'exam', icon: ClipboardList, label: '在线考试', component: Candidate },
  { id: 'teacher', icon: Layers3, label: '教师工作台', component: Teacher },
]
const page = ref('training')
const menuOpen = ref(false)
const compass = ref()
const compassTrigger = ref()
const active = computed(() => items.find(item => item.id === page.value))

function navigate() {
  const target = window.location.hash.slice(1)
  const destination = items.some(item => item.id === target) ? target : 'training'
  if (page.value !== destination) {
    page.value = destination
    window.scrollTo(0, 0)
  }
  menuOpen.value = false
}
function closeOutside(event) {
  if (menuOpen.value && !compass.value?.contains(event.target)) menuOpen.value = false
}
function closeWithEscape(event) {
  if (event.key === 'Escape' && menuOpen.value) {
    menuOpen.value = false
    compassTrigger.value?.focus()
  }
}
navigate()
onMounted(() => {
  window.addEventListener('hashchange', navigate)
  document.addEventListener('pointerdown', closeOutside)
  document.addEventListener('keydown', closeWithEscape)
})
onUnmounted(() => {
  window.removeEventListener('hashchange', navigate)
  document.removeEventListener('pointerdown', closeOutside)
  document.removeEventListener('keydown', closeWithEscape)
})
</script>

<template>
  <div class="app-layout">
    <header class="topbar">
      <a class="brand" href="#training">
        <span class="brand-icon"><Snowflake :size="21" /></span>
        <span><strong>扬州实训基地</strong><small>运维培训平台</small></span>
      </a>
      <div class="header-path">实训中心 <ChevronRight :size="13" /> <strong>{{ active.label }}</strong></div>
      <span class="top-status"><span></span> 实训环境</span>
    </header>

    <main class="main-content"><KeepAlive><component :is="active.component" /></KeepAlive></main>

    <nav ref="compass" class="compass-nav" :class="{ 'is-open': menuOpen }" aria-label="主导航">
      <button ref="compassTrigger" class="compass-trigger" type="button" :aria-expanded="menuOpen" aria-controls="compass-links"
        :aria-label="menuOpen ? '收起罗盘导航' : '展开罗盘导航'" @click="menuOpen = !menuOpen">
        <span class="compass-dial"><Compass :size="29" /></span><span class="compass-label">罗盘导航</span>
      </button>
      <Transition name="compass">
        <div v-show="menuOpen" id="compass-links" class="compass-links" :inert="!menuOpen">
          <div class="compass-orbit" aria-hidden="true"></div>
          <a v-for="item in items" :key="item.id" :href="'#' + item.id" :aria-current="page === item.id ? 'page' : undefined"
            :class="['compass-destination', item.id]" @click="menuOpen = false; compassTrigger?.focus()">
            <span class="compass-satellite"><component :is="item.icon" :size="18" /></span><span class="destination-label">{{ item.label }}</span>
          </a>
        </div>
      </Transition>
    </nav>
  </div>
</template>

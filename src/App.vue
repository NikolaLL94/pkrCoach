<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import CourseView from './components/CourseView.vue'
import HistoryView from './components/HistoryView.vue'
import HomeView from './components/HomeView.vue'
import LabsView from './components/LabsView.vue'
import LearnView from './components/LearnView.vue'
import MemorizeView from './components/MemorizeView.vue'
import MultiplayerView from './components/MultiplayerView.vue'
import PlanView from './components/PlanView.vue'
import RangeLab from './components/RangeLab.vue'
import MicroGuide from './components/MicroGuide.vue'
import HhReview from './components/HhReview.vue'
import SixMaxTable from './components/SixMaxTable.vue'
import DailyView from './components/DailyView.vue'
import ProgressChip from './components/ProgressChip.vue'
import { useProgress } from './composables/useProgress'
import ScenariosView from './components/ScenariosView.vue'
import SessionsView from './components/SessionsView.vue'
import SettingsView from './components/SettingsView.vue'
import StatsView from './components/StatsView.vue'
import StudyView from './components/StudyView.vue'
import TableView from './components/TableView.vue'
import TrainingView from './components/TrainingView.vue'
import { useGame } from './composables/useGame'

type Tab = 'home' | 'daily' | 'table' | 'table6' | 'stats' | 'study' | 'history' | 'learn' | 'memo' | 'labs' | 'course' | 'train' | 'sessions' | 'plan' | 'ranges' | 'micros' | 'import' | 'online' | 'scenarios' | 'settings'
const g = useGame()
const tab = ref<Tab>('home')
const prog = useProgress()
watch(tab, (t) => prog.setTab(t), { immediate: true })
const go = (t: string) => {
  tab.value = t as Tab
  window.scrollTo?.({ top: 0 })
}

// icons: 24px stroke paths
const ICON: Record<Tab, string> = {
  daily: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2',
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  table6: 'M12 3a9 9 0 100 18 9 9 0 000-18zM7 9a2 2 0 100-.01M17 9a2 2 0 100-.01M12 17a2 2 0 100-.01',
  table: 'M4 8c0-2 3.5-3 8-3s8 1 8 3-3.5 3-8 3-8-1-8-3zM4 8v8c0 2 3.5 3 8 3s8-1 8-3V8',
  import: 'M12 3v12m0 0l-4-4m4 4l4-4M4 17v3h16v-3',
  micros: 'M12 2l3 7h7l-5.5 4.5L18 21l-6-4-6 4 1.5-7.5L2 9h7z',
  ranges: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  online: 'M16 11a3 3 0 100-6 3 3 0 000 6zM8 11a3 3 0 100-6 3 3 0 000 6zM2 20a6 6 0 0112 0M10 20a6 6 0 0112 0',
  plan: 'M5 4h14v16H5zM9 2v4M15 2v4M5 9h14M9 13l2 2 4-4',
  scenarios: 'M12 3l9 16H3zM12 10v4M12 17h.01',
  sessions: 'M12 8v4l3 2M12 3a9 9 0 100 18 9 9 0 000-18zM9 1h6',
  train: 'M6 4v16M18 4v16M6 12h12M3 8v8M21 8v8',
  course: 'M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2zM4 19V5M8 7h7',
  study: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  stats: 'M3 17l6-6 4 4 8-9M15 6h6v6',
  history: 'M12 7v5l3 2M3 12a9 9 0 109-9 9 9 0 00-7 3.5M3 4v4h4',
  learn: 'M5 4h14v16H5zM8 8h8M8 12h3M13 12h3M8 16h3M13 16h3',
  memo: 'M12 3l2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.8-5.3 2.8 1-6L3.3 9.4l6-.9z',
  labs: 'M9 3h6M10 3v6l-5 9a2 2 0 002 3h10a2 2 0 002-3l-5-9V3M8 15h8',
  settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12l2-1-1-3-2 .5-1.5-1.5.5-2-3-1-1 2h-2l-1-2-3 1 .5 2L6.5 8.5 4.5 8l-1 3 2 1v2l-2 1 1 3 2-.5L8 19.5l-.5 2 3 1 1-2h2l1 2 3-1-.5-2 1.5-1.5 2 .5 1-3-2-1z',
}
const groups: { title: string; items: { id: Tab; label: string }[] }[] = [
  { title: '', items: [{ id: 'home', label: 'Home' }] },
  { title: 'Practice', items: [{ id: 'daily', label: 'Daily 30' }, { id: 'plan', label: '30-day plan' }, { id: 'sessions', label: 'Sessions' }, { id: 'scenarios', label: 'Edge cases' }, { id: 'table', label: 'HU table' }, { id: 'table6', label: '6-max table' }, { id: 'online', label: 'Play online' }, { id: 'train', label: 'Train' }, { id: 'labs', label: 'Labs' }] },
  { title: 'Learn', items: [{ id: 'micros', label: 'Beat micros' }, { id: 'ranges', label: 'Ranges' }, { id: 'course', label: 'Course' }, { id: 'learn', label: 'Poker math' }, { id: 'memo', label: 'Know by heart' }] },
  { title: 'Review', items: [{ id: 'import', label: 'Import hands' }, { id: 'study', label: 'Study' }, { id: 'stats', label: 'Stats' }, { id: 'history', label: 'Hands' }] },
]
const bottom: Tab[] = ['home', 'sessions', 'table', 'table6', 'train']
const label = (id: Tab) => (id === 'settings' ? 'Settings' : groups.flatMap((x) => x.items).find((i) => i.id === id)!.label)
const title = computed(() => label(tab.value))

const theme = ref<'dark' | 'light'>('dark')
function applyTheme() {
  document.documentElement.dataset.theme = theme.value
  try { localStorage.setItem('hu-theme', theme.value) } catch { /* private mode */ }
}
function toggleTheme() {
  theme.value = theme.value === 'dark' ? 'light' : 'dark'
  applyTheme()
}
onMounted(() => {
  try {
    const t = localStorage.getItem('hu-theme')
    if (t === 'light' || t === 'dark') theme.value = t
    else if (window.matchMedia?.('(prefers-color-scheme: light)').matches) theme.value = 'light'
  } catch { /* ignore */ }
  document.documentElement.dataset.theme = theme.value
  void g.init()
})
</script>

<template>
  <div class="shell">
    <aside class="side" aria-label="Main navigation">
      <div class="brand"><span class="logo">♠</span><b>Heads-Up <em>Trainer</em></b></div>
      <nav>
        <template v-for="grp in groups" :key="grp.title">
          <div v-if="grp.title" class="grp">{{ grp.title }}</div>
          <button v-for="i in grp.items" :key="i.id" :class="{ active: tab === i.id }" :aria-current="tab === i.id ? 'page' : undefined" @click="go(i.id)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICON[i.id]" /></svg>{{ i.label }}
          </button>
        </template>
      </nav>
      <div class="foot">
        <button :class="{ active: tab === 'settings' }" @click="go('settings')"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICON.settings" /></svg>Settings</button>
        <button @click="toggleTheme"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 13A9 9 0 1111 3a7 7 0 0010 10z" /></svg>{{ theme === 'dark' ? 'Light theme' : 'Dark theme' }}</button>
      </div>
    </aside>

    <div class="content">
      <header class="top">
        <h1>{{ title }}</h1>
        <span class="meta muted">{{ g.records.value.length }} hands saved</span>
        <ProgressChip @go="go" />
      </header>
      <main>
        <HomeView v-if="tab === 'home'" @go="go" />
        <DailyView v-if="tab === 'daily'" @go="go" />
        <!-- keep the table mounted so an in-progress hand survives switching tabs -->
        <div v-show="tab === 'table'"><TableView /></div>
        <SixMaxTable v-if="tab === 'table6'" @go="go" />
        <StatsView v-if="tab === 'stats'" />
        <HistoryView v-if="tab === 'history'" />
        <CourseView v-if="tab === 'course'" @go="go" />
        <TrainingView v-if="tab === 'train'" @go="go" />
        <MultiplayerView v-if="tab === 'online'" @go="go" />
        <RangeLab v-if="tab === 'ranges'" @go="go" />
        <MicroGuide v-if="tab === 'micros'" @go="go" />
        <HhReview v-if="tab === 'import'" @go="go" />
        <PlanView v-if="tab === 'plan'" @go="go" />
        <ScenariosView v-if="tab === 'scenarios'" />
        <SessionsView v-if="tab === 'sessions'" @go="go" />
        <StudyView v-if="tab === 'study'" />
        <LearnView v-if="tab === 'learn'" />
        <MemorizeView v-if="tab === 'memo'" />
        <LabsView v-if="tab === 'labs'" />
        <SettingsView v-if="tab === 'settings'" />
      </main>
    </div>

    <nav class="bar" aria-label="Quick navigation">
      <button v-for="id in bottom" :key="id" :class="{ active: tab === id }" @click="go(id)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICON[id]" /></svg><span>{{ label(id) }}</span>
      </button>
      <button :class="{ active: tab === 'settings' }" @click="go('settings')"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICON.settings" /></svg><span>More</span></button>
    </nav>
  </div>
</template>

<style scoped>
.shell { display: grid; grid-template-columns: 232px minmax(0, 1fr); min-height: 100vh; }
.side { position: sticky; top: 0; height: 100vh; display: flex; flex-direction: column; gap: 6px; padding: 16px 12px; background: var(--bg-2); border-right: 1px solid var(--border); overflow-y: auto; }
.brand { display: flex; align-items: center; gap: 10px; padding: 4px 8px 14px; font-size: 16px; }
.brand em { font-style: normal; color: var(--accent); }
.logo { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 9px; background: var(--accent); color: var(--accent-ink); font-size: 18px; }
.side nav { display: flex; flex-direction: column; gap: 2px; }
.grp { margin: 14px 10px 4px; font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
.side button, .foot button { display: flex; align-items: center; gap: 10px; width: 100%; border: 0; background: transparent; text-align: left; padding: 9px 10px; border-radius: var(--radius-sm); color: var(--text-2); font-weight: 500; }
.side button:hover:not(:disabled) { background: var(--hover); border: 0; }
.side button.active { background: var(--accent-soft); color: var(--accent); }
.foot { margin-top: auto; display: flex; flex-direction: column; gap: 2px; padding-top: 10px; border-top: 1px solid var(--border); }
svg { width: 19px; height: 19px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
.content { min-width: 0; padding: 0 28px 48px; }
.top { display: flex; align-items: baseline; gap: 14px; padding: 22px 0 16px; }
.top h1 { font-size: 26px; letter-spacing: -0.02em; }
.meta { margin-left: auto; font-size: 13px; }
main { max-width: 1240px; }
.bar { display: none; }
@media (max-width: 860px) {
  .shell { grid-template-columns: 1fr; }
  .side { display: none; }
  .content { padding: 0 14px 90px; }
  .top { padding: 16px 0 12px; }
  .top h1 { font-size: 22px; }
  .bar { position: fixed; left: 0; right: 0; bottom: 0; z-index: 20; display: grid; grid-template-columns: repeat(6, 1fr); background: var(--bg-2); border-top: 1px solid var(--border); padding: 4px 4px calc(4px + env(safe-area-inset-bottom)); }
  .bar button { display: flex; flex-direction: column; align-items: center; gap: 2px; border: 0; background: transparent; padding: 6px 2px; font-size: 11px; color: var(--muted); border-radius: 10px; }
  .bar button.active { color: var(--accent); background: var(--accent-soft); }
}
</style>

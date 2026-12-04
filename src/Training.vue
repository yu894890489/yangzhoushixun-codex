<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { ArrowLeft, ArrowRight, BookOpen, Check, Crosshair, Droplets, Expand, FileImage, Gauge, ListChecks, LockKeyhole, Minus, Pause, Play, Plus, Pointer, Power, RotateCcw, Settings2, Thermometer, X } from 'lucide-vue-next'
import { markerPosition } from './drawCdu'
import { procedures, screenshots } from './procedures'
import { defaultReadings, useCduMotion } from './useCduMotion'

const modes = [
  { id: 'startup', icon: Power },
  { id: 'shutdown', icon: Power },
  { id: 'settings', icon: Settings2 },
]
const mode = ref('startup')
const history = ref(Object.fromEntries(modes.map(({ id }) => [id, { index: 0, completed: 0, mode: '', values: null }])))
const simulation = computed(() => history.value[mode.value])
const course = computed(() => procedures[mode.value])
const step = computed(() => course.value.steps[simulation.value.index])
const finished = computed(() => simulation.value.completed === course.value.steps.length)
const alreadyDone = computed(() => simulation.value.index < simulation.value.completed)
const running = computed(() => {
  const confirmation = course.value.steps.findIndex(({ action }) => action === 'confirmStart' || action === 'confirmStop')
  if (mode.value === 'settings') return true
  const confirmed = simulation.value.completed > confirmation
  return mode.value === 'startup' ? confirmed : !confirmed
})
const percent = computed(() => Math.round(simulation.value.completed / course.value.steps.length * 100))
const canvas = ref()
const stage = ref()
const stepList = ref()
const zoom = ref(1)
const dialog = ref()
const modal = ref('')
const activeImage = ref(null)
const missingImages = ref(new Set())
const checked = ref([])
const passcode = ref('')
const unlockStage = ref(0)
const actionError = ref('')
const supplyMode = ref('')
const parameters = ref({ pressure: '', flow: '', temperature: '' })
const tap = ref(null)
const completion = ref(null)
let taps = 0
const action = computed(() => step.value.action)
const target = computed(() => finished.value ? null : step.value.target)
const metrics = [
  { key: 'temperature', label: '供液温度设定', unit: '°C', icon: Thermometer },
  { key: 'pressure', label: '压差设定', unit: 'kPa', icon: Gauge },
  { key: 'flow', label: '流量设定', unit: 'L/min', icon: Droplets },
]
const values = computed(() => simulation.value.values)
const readings = computed(() => values.value ?? defaultReadings)
const zoomMin = 0.8
const zoomMax = 1.2
const { motionEnabled, paused, reducedMotion } = useCduMotion({ canvas, stage, scenario: mode, running, zoom, target, values })
const references = computed(() => (screenshots[step.value.image] || [])
  .filter(item => !missingImages.value.has(item.file)))
const hotspots = [
  { id: 'plate', name: '设备铭牌', x: 350, y: 159 },
  { id: 'panel', name: '操作面板', x: 514, y: 164 },
  { id: 'valves', name: '管道阀门', x: 676, y: 146 },
  { id: 'pump', name: '循环水泵', x: 480, y: 296 },
]
const actionNames = {
  prepareStart: '开机', confirmStart: '确认开机', prepareStop: '关机', confirmStop: '确认关机',
}
const conditions = [
  '控制箱供电正常',
  'CDU 面板无异常告警',
  '阀门状态与任务要求一致',
]
const activeStatus = computed(() => running.value ? '运行中' : '待机')
const dialogTitle = computed(() => {
  if (modal.value === 'image') return activeImage.value?.caption
  if (modal.value === 'help') return '演示前检查'
  return step.value.title
})
const canSubmit = computed(() => {
  if (alreadyDone.value) return true
  if (step.value.checks) return checked.value.length === step.value.checks.length
  if (action.value === 'unlock') return Boolean(passcode.value)
  if (action.value === 'mode') return Boolean(supplyMode.value)
  return true
})

function clearFeedback() {
  tap.value = null
  completion.value = null
}
watch([mode, motionEnabled], clearFeedback)
watch(step, async () => {
  await nextTick()
  const list = stepList.value
  const item = list?.querySelector('[aria-current="step"]')
  if (!item) return
  const bounds = list.getBoundingClientRect()
  const selected = item.getBoundingClientRect()
  if (selected.bottom > bounds.bottom) list.scrollTop += selected.bottom - bounds.bottom
  if (selected.top < bounds.top) list.scrollTop -= bounds.top - selected.top
})

function inspect(target) {
  if (motionEnabled.value) tap.value = { target, id: ++taps }
  if (target !== step.value.target || finished.value && alreadyDone.value) {
    modal.value = target
    showDialog()
    return
  }
  checked.value = []
  passcode.value = ''
  unlockStage.value = 0
  actionError.value = ''
  supplyMode.value = simulation.value.mode
  parameters.value = { ...(simulation.value.values || { pressure: '', flow: '', temperature: '' }) }
  modal.value = 'action'
  showDialog()
}

async function showDialog() {
  await nextTick()
  if (dialog.value && !dialog.value.open) dialog.value.showModal()
}
function closeDialog() {
  dialog.value?.close()
  modal.value = ''
}
function viewImage(item) {
  activeImage.value = item
  modal.value = 'image'
  showDialog()
}
function hideMissingImage(file) {
  missingImages.value.add(file)
  if (modal.value === 'image' && activeImage.value?.file === file) closeDialog()
}

function completeStep() {
  if (alreadyDone.value) {
    closeDialog()
    return
  }
  if (!canSubmit.value) return
  if (action.value === 'unlock' && passcode.value !== '0000') {
    actionError.value = '演示口令为 0000，请重新输入。'
    return
  }
  if (action.value === 'mode') simulation.value.mode = supplyMode.value
  if (action.value === 'parameters') simulation.value.values = { ...parameters.value }
  if (motionEnabled.value) {
    tap.value = null
    completion.value = { target: step.value.target, step: step.value.number }
  }
  simulation.value.completed += 1
  if (!finished.value) simulation.value.index += 1
  closeDialog()
}
function restart() {
  clearFeedback()
  history.value[mode.value] = { index: 0, completed: 0, mode: '', values: null }
  zoom.value = 1
}
function move(delta) {
  const next = simulation.value.index + delta
  if (next >= 0 && next < course.value.steps.length && next <= simulation.value.completed) {
    simulation.value.index = next
  }
}
function adjustZoom(delta) {
  zoom.value = Math.min(zoomMax, Math.max(zoomMin, Number((zoom.value + delta).toFixed(1))))
}
async function fullScreen() {
  if (document.fullscreenElement) await document.exitFullscreen()
  else if (stage.value?.requestFullscreen) await stage.value.requestFullscreen()
}
</script>

<template>
  <div class="training-view" :class="{ 'motion-on': motionEnabled }">
    <div class="workspace-header">
      <div>
        <div class="eyebrow">CDU-01 <span></span> SOP CMYZ-FM-3019</div>
        <h1>液冷分配单元 <span class="latin">CDU</span></h1>
        <p>开机、关机与参数调整实训</p>
      </div>
      <button class="button outline" @click="modal = 'help'; showDialog()"><BookOpen :size="16" /> 演示前检查</button>
    </div>

    <div class="training-grid">
      <section class="card simulator">
        <header class="viewport-heading">
          <h2><Crosshair :size="17" /> 设备视窗</h2>
          <span class="status" :class="{ running }"><span></span>{{ activeStatus }}</span>
        </header>
        <div ref="stage" class="stage" :class="{ 'circuit-running': running }">
          <div class="scope-frame" aria-hidden="true"></div>
          <div class="scene">
            <canvas ref="canvas" aria-label="CDU 设备仿真示意图"></canvas>
            <span class="view-axis axis-horizontal" aria-hidden="true"></span>
            <span class="view-axis axis-vertical" aria-hidden="true"></span>
            <button v-for="point in hotspots" :key="point.id" :class="['hotspot', { target: point.id === target }]"
              :title="point.name" :aria-label="point.name" :style="markerPosition(point, zoom)" @click="inspect(point.id)">
              <span class="hotspot-core" aria-hidden="true"></span>
              <template v-if="point.id === target">
                <span :key="'ring-' + step.number" class="hotspot-pulse" aria-hidden="true"></span>
                <strong :key="'name-' + step.number">{{ point.name }}</strong>
                <Pointer v-if="!modal" :key="'hand-' + step.number" class="guide-hand" :size="25" aria-hidden="true" />
              </template>
              <template v-if="tap?.target === point.id">
                <span :key="'tap-' + tap.id" class="hotspot-tap" aria-hidden="true"></span>
                <Pointer :key="'tap-hand-' + tap.id" class="guide-hand tap-hand" :size="25" aria-hidden="true" />
              </template>
              <Check v-if="completion?.target === point.id" :key="'done-' + completion.step" class="hotspot-complete" :size="20" aria-hidden="true" />
            </button>
          </div>
          <div class="scene-label"><span></span> CDU-01 <b>/</b> 设备示意</div>
          <button v-if="!reducedMotion" class="motion-toggle" type="button" :aria-label="paused ? '恢复动画' : '暂停动画'"
            :title="paused ? '恢复动画' : '暂停动画'" @click="paused = !paused">
            <Play v-if="paused" :size="15" /><Pause v-else :size="15" />
          </button>
          <div class="scene-legend">
            <span v-if="target" class="target-key">当前操作位置</span>
            <span v-if="running" class="flow-key"><i></i> 循环液流</span>
          </div>
          <div class="zoom-bar">
            <button aria-label="缩小" title="缩小" :disabled="zoom <= zoomMin" @click="adjustZoom(-0.1)"><Minus :size="16" /></button>
            <button aria-label="恢复原始大小" title="恢复原始大小" @click="zoom = 1">{{ Math.round(zoom * 100) }}%</button>
            <button aria-label="放大" title="放大" :disabled="zoom >= zoomMax" @click="adjustZoom(0.1)"><Plus :size="16" /></button>
            <button aria-label="切换全屏" title="切换全屏" @click="fullScreen"><Expand :size="15" /></button>
          </div>
        </div>
        <footer class="sim-footer">
          <dl class="telemetry" aria-label="仿真设定">
            <div v-for="metric in metrics" :key="metric.key" class="telemetry-item">
              <dt><component :is="metric.icon" :size="14" /> {{ metric.label }}</dt>
              <dd>{{ readings[metric.key] }} <small>{{ metric.unit }}</small></dd>
            </div>
          </dl>
          <button class="text-button" @click="restart"><RotateCcw :size="15" /> 重置演示</button>
        </footer>
      </section>

      <aside class="card control-deck" aria-label="流程控制">
        <div class="card-heading deck-heading">
          <div class="section-title"><span class="title-icon"><Settings2 :size="18" /></span><div><h2>流程控制</h2><p>选择实训场景</p></div></div>
        </div>
        <div class="procedure-tabs lesson-tabs" aria-label="演示流程">
          <button v-for="item in modes" :key="item.id" :class="{ active: mode === item.id }" :aria-pressed="mode === item.id" @click="mode = item.id">
            <component :is="item.icon" :size="15" /> {{ procedures[item.id].label }}
          </button>
        </div>

        <section class="step-detail deck-section">
          <div class="deck-section-heading">
            <h2>{{ finished ? '演示已完成' : '当前操作' }}</h2>
            <span class="step-tag">SOP {{ step.number }}</span>
          </div>
          <div :key="step.number + finished" class="detail-text"><h3>{{ step.title }}</h3><p>{{ step.detail }}</p></div>
          <div class="detail-actions">
            <button class="button outline" :disabled="simulation.index === 0" @click="move(-1)"><ArrowLeft :size="15" /> 上一步</button>
            <button v-if="alreadyDone && simulation.index + 1 < course.steps.length" class="button primary" @click="move(1)">下一步 <ArrowRight :size="16" /></button>
            <button v-else-if="finished" class="button primary" @click="restart"><RotateCcw :size="15" /> 重新演示</button>
            <button v-else class="button primary perform-step" @click="inspect(step.target)">执行操作 <ArrowRight :size="16" /></button>
          </div>
        </section>

        <section class="guide deck-section">
          <div class="deck-section-heading">
            <h2><ListChecks :size="15" /> 操作步骤</h2>
            <span class="counter">{{ simulation.completed }} / {{ course.steps.length }} 已完成</span>
          </div>
          <div class="training-progress" role="progressbar" aria-label="演示进度" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="percent">
            <span :style="{ width: percent + '%' }"></span>
          </div>
          <ol ref="stepList" class="step-list" :key="mode">
            <li v-for="(item, index) in course.steps" :key="item.number">
              <button :class="{ current: simulation.index === index, done: index < simulation.completed, 'just-done': completion?.step === item.number }"
                :aria-current="simulation.index === index ? 'step' : undefined" :disabled="index > simulation.completed"
                @click="simulation.index = index">
                <span class="step-number"><Check v-if="index < simulation.completed" :size="14" /><template v-else>{{ String(index + 1).padStart(2, '0') }}</template></span>
                <span>{{ item.title }}</span>
                <span class="step-code">{{ item.number }}</span>
              </button>
            </li>
          </ol>
        </section>

        <section class="reference deck-section">
          <div class="deck-section-heading"><h2><FileImage :size="15" /> SOP 参考</h2><span class="step-tag">V1.0</span></div>
          <div v-if="references.length" class="reference-body">
            <button v-for="item in references" :key="item.file" class="thumbnail" @click="viewImage(item)">
              <img :src="'/sop/' + item.file" :alt="item.caption" @error="hideMissingImage(item.file)"><span>{{ item.caption }} <Expand :size="13" /></span>
            </button>
          </div>
          <p v-else>参照 SOP 第 {{ step.number }} 节完成检查。</p>
        </section>
      </aside>
    </div>

    <dialog ref="dialog" :class="{ 'image-dialog': modal === 'image' }" @close="modal = ''" @click.self="closeDialog">
      <section v-if="modal" class="dialog-content">
        <div class="dialog-title"><h2>{{ ['action', 'image', 'help'].includes(modal) ? dialogTitle : hotspots.find(item => item.id === modal)?.name }}</h2>
          <button class="icon-button" aria-label="关闭" @click="closeDialog"><X :size="21" /></button></div>

        <figure v-if="modal === 'image' && activeImage" class="source-image">
          <img :src="'/sop/' + activeImage.file" :alt="activeImage.caption" @error="hideMissingImage(activeImage.file)">
          <figcaption>来源 CMYZ-FM-3019 V1.0 · {{ activeImage.caption }}</figcaption>
        </figure>
        <div v-else-if="modal === 'help'">
          <p>现场操作人员需持制冷操作证。演示中先核对这些条件。</p>
          <ul class="check-info"><li v-for="condition in conditions" :key="condition"><Check :size="16" /> {{ condition }}</li></ul>
          <div class="dialog-actions"><button class="button primary" @click="closeDialog">返回演示</button></div>
        </div>
        <form v-else-if="modal === 'action'" class="stack" @submit.prevent="completeStep">
          <p>{{ step.detail }}</p>
          <div v-if="alreadyDone" class="feedback success">此步骤已完成。</div>
          <div v-else-if="step.checks" class="check-info">
            <label v-for="item in step.checks" :key="item"><input v-model="checked" type="checkbox" :value="item"> {{ item }}</label>
            <p v-if="step.number === '10.5' && simulation.values" class="feedback">
              压差 {{ simulation.values.pressure }} kPa · 流量 {{ simulation.values.flow }} L/min · 供液温度 {{ simulation.values.temperature }} °C
            </p>
          </div>
          <template v-else-if="action === 'unlock'">
            <button v-if="unlockStage === 0" class="button outline" type="button" @click="unlockStage = 1">更多 <ArrowRight :size="16" /></button>
            <button v-else-if="unlockStage === 1" class="button outline" type="button" @click="unlockStage = 2"><LockKeyhole :size="16" /> 密码输入</button>
            <label v-else class="field">演示口令 <input v-model="passcode" type="password" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="输入 0000" required></label>
          </template>
          <label v-else-if="action === 'mode'" class="field">供液模式
            <select v-model="supplyMode" required><option value="" disabled>请选择供液模式</option><option>流量</option><option>压差</option></select>
          </label>
          <template v-else-if="action === 'parameters'">
            <label class="field">压差设定值（kPa）<input v-model.number="parameters.pressure" type="number" min="0" step="any" required></label>
            <label class="field">流量设定值（L/min）<input v-model.number="parameters.flow" type="number" min="0" step="any" required></label>
            <label class="field">供液温度设定值（°C）<input v-model.number="parameters.temperature" type="number" step="any" required></label>
          </template>
          <div v-else class="feedback" :class="{ success: action?.includes('Stop') }"><Power :size="17" /> {{ actionNames[action] }} · CDU-01</div>
          <p v-if="actionError" class="feedback error" role="alert">{{ actionError }}</p>
          <div class="dialog-actions">
            <button class="button outline" type="button" @click="closeDialog">取消</button>
            <button class="button primary" :disabled="!canSubmit">{{ alreadyDone ? '关闭' : actionNames[action] || '确认完成' }}</button>
          </div>
        </form>
        <template v-else>
          <p v-if="modal === 'plate'">设备编号 CDU-01 · 液冷分配单元</p>
          <p v-else-if="modal === 'panel'">设备{{ activeStatus }} · 当前无异常告警</p>
          <p v-else-if="modal === 'pump'">二次侧循环水泵{{ running ? '运行正常' : '已停止' }}。</p>
          <p v-else>一次侧与二次侧管道阀门状态正常。</p>
          <div class="dialog-actions"><button class="button primary" @click="closeDialog">返回演示</button></div>
        </template>
      </section>
    </dialog>
  </div>
</template>

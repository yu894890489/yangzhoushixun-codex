<script setup>
import { computed, onActivated, ref } from 'vue'
import { ClipboardList, Database, Download, FileSpreadsheet, Layers3, LockKeyhole, LogOut, Plus, UploadCloud } from 'lucide-vue-next'
import { api, localDate } from './api'

const loggedIn = ref(false)
const loading = ref(true)
const busy = ref(false)
const error = ref('')
const status = ref('')
const password = ref('')
const tab = ref('banks')
const banks = ref([])
const papers = ref([])
const attempts = ref([])
const tag = ref('')
const file = ref(null)
const fileInput = ref()
const paperName = ref('')
const counts = ref({})
const tabs = [
  { id: 'banks', label: '题库管理', icon: Database },
  { id: 'papers', label: '试卷管理', icon: Layers3 },
  { id: 'results', label: '考试成绩', icon: ClipboardList },
]
const totalQuestions = computed(() => Object.values(counts.value).reduce((total, count) => total + (Number(count) || 0), 0))

async function refresh() {
  const session = await api('/teacher/session')
  loggedIn.value = session.teacher
  if (session.teacher) {
    const [bankList, paperList, attemptList] = await Promise.all([api('/banks'), api('/papers'), api('/teacher/attempts')])
    banks.value = bankList
    papers.value = paperList
    attempts.value = attemptList
  }
}
onActivated(async () => {
  try { await refresh() }
  catch (failure) { error.value = failure.message }
  finally { loading.value = false }
})

async function perform(work) {
  busy.value = true
  error.value = ''
  status.value = ''
  try { await work() }
  catch (failure) { error.value = failure.message }
  finally { busy.value = false }
}
function login() {
  return perform(async () => {
    await api('/teacher/session', { method: 'POST', body: { password: password.value } })
    password.value = ''
    await refresh()
  })
}
function logout() {
  return perform(async () => {
    await api('/teacher/session', { method: 'DELETE' })
    loggedIn.value = false
  })
}
function upload() {
  return perform(async () => {
    if (!file.value) throw new Error('请选择 Excel 文件')
    const body = new FormData()
    body.append('tag', tag.value)
    body.append('file', file.value)
    const saved = await api('/banks', { method: 'POST', body })
    tag.value = ''
    file.value = null
    fileInput.value.value = ''
    banks.value = await api('/banks')
    status.value = `已导入「${saved.tag}」，共 ${saved.question_count} 题。`
  })
}
function generate() {
  return perform(async () => {
    const selections = banks.value.filter(bank => Number(counts.value[bank.id]) > 0)
      .map(bank => ({ bank_id: bank.id, count: Number(counts.value[bank.id]) }))
    const paper = await api('/teacher/papers', { method: 'POST', body: { name: paperName.value, selections } })
    counts.value = {}
    paperName.value = ''
    papers.value = await api('/papers')
    status.value = `已生成「${paper.name}」，考生可在在线考试中选卷。`
  })
}
function switchTab(id) {
  tab.value = id
  status.value = ''
  error.value = ''
  if (id === 'results') perform(async () => { attempts.value = await api('/teacher/attempts') })
}
</script>

<template>
  <div class="workspace-header">
    <div><div class="eyebrow"><span></span> 考核管理 / 教师入口</div><h1>教师工作台</h1><p>导入题库、按标签抽题组卷，并查看考试成绩。</p></div>
    <button v-if="loggedIn" class="button outline" :disabled="busy" @click="logout"><LogOut :size="17" /> 退出登录</button>
  </div>

  <p v-if="error" class="feedback error" role="alert">{{ error }}</p>
  <p v-if="status" class="feedback success" role="status">{{ status }}</p>
  <p v-if="loading">正在加载教师工作台…</p>
  <section v-else-if="!loggedIn" class="card form-card login-card">
    <div class="section-title"><span class="title-icon"><LockKeyhole :size="21" /></span><div><h2>教师登录</h2><p>输入教师口令进入题库与试卷管理。</p></div></div>
    <form class="stack" @submit.prevent="login">
      <label class="field">教师口令<input v-model="password" type="password" autocomplete="current-password" placeholder="请输入教师口令" required></label>
      <button class="button primary" :disabled="busy">进入教师工作台</button>
    </form>
  </section>

  <template v-else>
    <div class="procedure-tabs" aria-label="教师工作台功能">
      <button v-for="item in tabs" :key="item.id" :class="{ active: tab === item.id }" :disabled="busy" :aria-pressed="tab === item.id" @click="switchTab(item.id)">
        <component :is="item.icon" :size="17" /> {{ item.label }}
      </button>
    </div>

    <div v-if="tab === 'banks'" class="management-grid">
      <section class="card form-card">
        <div class="section-title"><span class="title-icon"><UploadCloud :size="20" /></span><div><h2>导入 Excel 题库</h2><p>每次上传保存为一个独立的题库批次。</p></div></div>
        <form class="stack" @submit.prevent="upload">
          <label class="field">题库标签<input v-model="tag" placeholder="例如 CDU 开机流程" maxlength="60" required></label>
          <label class="file-field"><FileSpreadsheet :size="23" /><strong>{{ file?.name || '选择 Excel 文件' }}</strong><small>支持 .xlsx 和 .xls，文件和请求不超过 10 MB</small>
            <input ref="fileInput" type="file" accept=".xlsx,.xls" required @change="file = $event.target.files[0] || null">
          </label>
          <div class="button-row"><button class="button primary" :disabled="busy"><UploadCloud :size="16" /> 导入题库</button>
            <a class="button outline" href="/api/template"><Download :size="16" /> 下载模板</a></div>
        </form>
      </section>
      <section class="card form-card">
        <div class="section-title"><span class="title-icon"><Database :size="19" /></span><div><h2>已导入题库</h2><p>{{ banks.length }} 个批次</p></div></div>
        <div v-if="!banks.length" class="empty">导入第一份题库后，即可前往试卷管理组卷。</div>
        <div v-else class="data-list">
          <article v-for="bank in banks" :key="bank.id"><div><strong>{{ bank.tag }}</strong><small>{{ bank.filename }} · {{ localDate(bank.created_at) }}</small></div><span>{{ bank.question_count }} 题</span></article>
        </div>
      </section>
    </div>

    <div v-else-if="tab === 'papers'" class="management-grid">
      <section class="card form-card">
        <div class="section-title"><span class="title-icon"><Plus :size="20" /></span><div><h2>生成试卷</h2><p>设置各题库抽取数量，填 0 表示跳过。</p></div></div>
        <div v-if="!banks.length" class="empty">请先导入题库。</div>
        <form v-else class="stack" @submit.prevent="generate">
          <label class="field">试卷名称<input v-model="paperName" placeholder="例如 CDU 实训结业考试" maxlength="100" required></label>
          <div class="bank-picker">
            <label v-for="bank in banks" :key="bank.id"><span><strong>{{ bank.tag }}</strong><small>{{ bank.filename }} · 可抽 {{ bank.question_count }} 题</small></span>
              <input v-model.number="counts[bank.id]" type="number" min="0" :max="bank.question_count" placeholder="0" :aria-label="bank.tag + '抽题数'"></label>
          </div>
          <div class="button-row"><button class="button primary" :disabled="busy || totalQuestions < 1"><Plus :size="17" /> 生成并发布</button><span>共抽取 {{ totalQuestions }} 题</span></div>
        </form>
      </section>
      <section class="card form-card">
        <div class="section-title"><span class="title-icon"><Layers3 :size="19" /></span><div><h2>已发布试卷</h2><p>{{ papers.length }} 份试卷</p></div></div>
        <div v-if="!papers.length" class="empty">还没有已发布的试卷。</div>
        <div v-else class="data-list">
          <article v-for="paper in papers" :key="paper.id"><div><strong>{{ paper.name }}</strong><small>{{ paper.sources.map(source => source.tag + ' × ' + source.count).join(' · ') }}</small></div><span>{{ paper.question_count }} 题</span></article>
        </div>
      </section>
    </div>

    <section v-else class="card form-card">
      <div class="section-title"><span class="title-icon"><ClipboardList :size="20" /></span><div><h2>交卷记录</h2><p>{{ attempts.length }} 条考试记录</p></div></div>
      <div v-if="!attempts.length" class="empty">考生交卷后，成绩会显示在这里。</div>
      <div v-else class="table-wrap"><table><thead><tr><th scope="col">考生</th><th scope="col">试卷</th><th scope="col">成绩</th><th scope="col">交卷时间</th></tr></thead>
        <tbody><tr v-for="entry in attempts" :key="entry.id"><td>{{ entry.candidate }}</td><td>{{ entry.name }}</td><td>{{ entry.score }} / {{ entry.total }}</td><td>{{ localDate(entry.created_at) }}</td></tr></tbody></table></div>
    </section>
  </template>
</template>

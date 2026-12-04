<script setup>
import { computed, nextTick, onActivated, ref } from 'vue'
import { ArrowLeft, ArrowRight, CheckCircle2, ClipboardList, FileText, Send } from 'lucide-vue-next'
import { api } from './api'

const papers = ref([])
const loading = ref(true)
const busy = ref(false)
const error = ref('')
const candidate = ref('')
const selected = ref(null)
const paper = ref(null)
const answers = ref({})
const attemptId = ref('')
const result = ref(null)
const submitDialog = ref()
const answered = computed(() => Object.values(answers.value).filter(items => items.length).length)

onActivated(async () => {
  if (paper.value) return
  try { papers.value = await api('/papers') }
  catch (failure) { error.value = failure.message }
  finally { loading.value = false }
})

function createAttemptId() {
  // getRandomValues also works on a local network served over HTTP.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

async function start() {
  if (!selected.value || !candidate.value.trim()) return
  busy.value = true
  error.value = ''
  try {
    const data = await api('/papers/' + selected.value.id)
    const id = createAttemptId()
    answers.value = {}
    attemptId.value = id
    paper.value = data
    selected.value = null
  } catch (failure) {
    error.value = failure.message
  } finally {
    busy.value = false
  }
}
function choose(question, key, checked) {
  const current = answers.value[question.id] || []
  answers.value[question.id] = question.kind === '多选'
    ? (checked ? [...current, key] : current.filter(value => value !== key))
    : [key]
}
async function submit() {
  busy.value = true
  error.value = ''
  try {
    result.value = await api('/papers/' + paper.value.id + '/attempts', {
      method: 'POST', body: { candidate: candidate.value, answers: answers.value, attempt_id: attemptId.value },
    })
    submitDialog.value.close()
    await nextTick()
    window.scrollTo(0, 0)
  } catch (failure) {
    error.value = failure.message
    submitDialog.value.close()
  } finally {
    busy.value = false
  }
}
function backToPapers() {
  paper.value = null
  result.value = null
  error.value = ''
}
function goToQuestion(index) {
  document.getElementById('question-' + index)?.scrollIntoView({ block: 'center' })
}
</script>

<template>
  <div class="workspace-header">
    <div><div class="eyebrow"><span></span> 实训考核 / 考生入口</div>
      <h1>{{ paper?.name || '在线考试' }}</h1><p>{{ paper ? candidate + ' · ' + paper.questions.length + ' 道题' : '选择老师发布的试卷，填写姓名后开始答题。' }}</p>
    </div>
    <button v-if="result" class="button outline" @click="backToPapers"><ArrowLeft :size="17" /> 返回试卷列表</button>
  </div>
  <p v-if="error" class="feedback error" role="alert">{{ error }}</p>

  <section v-if="result" class="card result-card">
    <span class="result-icon"><CheckCircle2 :size="35" /></span>
    <h2>交卷成功</h2>
    <div class="score">{{ result.score }} <span>/ {{ result.total }}</span></div>
    <p>答对 {{ result.correct }} / {{ result.question_count }} 题</p>
  </section>

  <div v-else-if="paper" class="test-grid">
    <form id="exam-form" class="questions" @submit.prevent="submitDialog.showModal()">
      <fieldset v-for="(question, index) in paper.questions" :id="'question-' + index" :key="question.id" class="card question">
        <legend><span>{{ index + 1 }}</span> {{ question.kind }}题 · {{ question.points }} 分</legend>
        <h3>{{ question.prompt }}</h3>
        <label v-for="(option, key) in question.options" :key="key" :class="{ chosen: answers[question.id]?.includes(key) }">
          <input :type="question.kind === '多选' ? 'checkbox' : 'radio'" :name="'q-' + question.id" :value="key"
            :checked="answers[question.id]?.includes(key)" @change="choose(question, key, $event.target.checked)">
          <strong>{{ key }}</strong> {{ option }}
        </label>
      </fieldset>
      <button class="button primary"><Send :size="16" /> 提交试卷</button>
    </form>
    <aside class="card form-card answer-sheet">
      <div class="section-title"><span class="title-icon"><ClipboardList :size="20" /></span><div><h2>答题卡</h2><p>已答 {{ answered }} / {{ paper.questions.length }} 题</p></div></div>
      <div class="question-links"><button v-for="(question, i) in paper.questions" :key="question.id"
        :class="{ answered: answers[question.id]?.length }" :aria-label="'前往第 ' + (i + 1) + ' 题'"
        @click="goToQuestion(i)">{{ i + 1 }}</button></div>
      <button class="button primary" form="exam-form"><Send :size="16" /> 提交试卷</button>
    </aside>
  </div>

  <template v-else>
    <section v-if="loading || !papers.length" class="card form-card">
      <div class="section-title"><span class="title-icon"><FileText :size="20" /></span><div><h2>可参加的考试</h2></div></div>
      <div class="empty">{{ loading ? '正在加载试卷…' : '当前暂无已发布的试卷。' }}</div>
    </section>
    <div v-else class="papers-grid">
      <article v-for="item in papers" :key="item.id" class="card form-card">
        <div class="section-title"><span class="title-icon"><FileText :size="20" /></span><div><h2>{{ item.name }}</h2><p>{{ item.question_count }} 题 · 满分 {{ item.total }} 分</p></div></div>
        <button class="button outline" @click="selected = item">选择试卷 <ArrowRight :size="16" /></button>
      </article>
    </div>
    <section v-if="selected" class="card form-card candidate-form">
      <form class="stack" @submit.prevent="start">
        <h2>{{ selected.name }}</h2>
        <label class="field">考生姓名<input v-model="candidate" maxlength="60" placeholder="请输入姓名" required></label>
        <div class="button-row"><button class="button primary" :disabled="busy">开始考试 <ArrowRight :size="16" /></button>
          <button class="button outline" type="button" :disabled="busy" @click="selected = null">取消</button></div>
      </form>
    </section>
  </template>

  <dialog ref="submitDialog" @cancel.prevent="busy || submitDialog.close()">
    <section class="dialog-content">
      <h2>确认交卷</h2>
      <p v-if="paper">已作答 {{ answered }} 题，未作答 {{ paper.questions.length - answered }} 题。交卷后将生成成绩。</p>
      <div class="dialog-actions"><button class="button outline" :disabled="busy" @click="submitDialog.close()">继续答题</button>
        <button class="button primary" :disabled="busy" @click="submit">确认交卷</button></div>
    </section>
  </dialog>
</template>

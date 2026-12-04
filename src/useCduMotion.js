import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue'
import { drawCdu } from './drawCdu'

export const defaultReadings = Object.freeze({ temperature: 22, pressure: 35, flow: 70 })
const readingNames = Object.keys(defaultReadings)
const frameInterval = 1000 / 32

export function useCduMotion({ canvas, stage, scenario, running, zoom, target, values }) {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
  const reducedMotion = ref(preference.matches)
  const paused = ref(false)
  const motionEnabled = computed(() => !reducedMotion.value && !paused.value)
  const readings = { ...defaultReadings }
  let active = false
  let visible = true
  let observer
  let frame = null
  let lastFrame = null
  let time = 0
  let speed = 0
  let distance = 0
  let rotor = 0

  function paint() {
    if (!canvas.value || !active) return
    drawCdu(canvas.value, {
      zoom: zoom.value, target: target.value, running: running.value,
      time, speed, distance, rotor, readings,
      circulation: speed * Math.min(1, readings.flow / 20),
    })
  }

  function updateModel(blend) {
    const targetSpeed = Number(running.value)
    speed += (targetSpeed - speed) * blend
    if (Math.abs(speed - targetSpeed) < 0.005) speed = targetSpeed
    for (const name of readingNames) {
      const reading = values.value?.[name] ?? defaultReadings[name]
      readings[name] += (reading - readings[name]) * blend
      if (Math.abs(reading - readings[name]) < 0.04) readings[name] = reading
    }
  }

  function animate(timestamp) {
    lastFrame ??= timestamp
    if (timestamp - lastFrame >= frameInterval) {
      const elapsed = Math.min(0.08, (timestamp - lastFrame) / 1000)
      lastFrame = timestamp
      time += elapsed
      updateModel(1 - Math.exp(-elapsed * 5))
      distance = (distance + elapsed * 105 * speed * Math.min(2, readings.flow / 70)) % 40
      rotor = (rotor + elapsed * 10 * speed) % (Math.PI * 2)
      paint()
    }
    frame = requestAnimationFrame(animate)
  }

  function stop() {
    if (frame !== null) cancelAnimationFrame(frame)
    frame = null
    lastFrame = null
  }

  function refresh() {
    if (active && visible && !document.hidden && motionEnabled.value) {
      if (frame === null) frame = requestAnimationFrame(animate)
    } else {
      stop()
      updateModel(1)
    }
    paint()
  }

  function updatePreference(event) {
    reducedMotion.value = event.matches
  }

  watch(scenario, () => {
    updateModel(1)
    time = distance = rotor = 0
    paint()
  })
  watch([running, zoom, target, values, motionEnabled], refresh)

  onMounted(() => {
    active = true
    updateModel(1)
    preference.addEventListener('change', updatePreference)
    document.addEventListener('visibilitychange', refresh)
    if (typeof IntersectionObserver === 'function') {
      observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting
        refresh()
      })
      if (stage.value) observer.observe(stage.value)
    }
    refresh()
  })
  onActivated(() => {
    active = true
    refresh()
  })
  onDeactivated(() => {
    active = false
    stop()
  })
  onBeforeUnmount(() => {
    active = false
    stop()
    observer?.disconnect()
    preference.removeEventListener('change', updatePreference)
    document.removeEventListener('visibilitychange', refresh)
  })

  return { motionEnabled, paused, reducedMotion }
}

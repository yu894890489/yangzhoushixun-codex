const W = 900
const H = 445
const origin = { x: 450, y: 222 }
const viewCenter = { x: 398, y: 222 }
const fittedScale = 1.23
const cabinet = [[284, 117], [365, 84], [636, 84], [636, 322], [551, 358], [284, 358]]
const pipes = [
  { points: [[546, 95], [546, 72], [665, 72], [665, 263], [634, 275]], base: '#258fb9', edge: '#71e2f2', core: '#d4fff9', direction: -1 },
  { points: [[580, 91], [580, 99], [696, 99], [696, 288], [640, 309]], base: '#85594b', edge: '#ed9e75', core: '#fff2c3', direction: 1 },
]
const valves = [[665, 166, '#63d1e1'], [696, 197, '#ef9e72']]
const focusAreas = {
  plate: [303, 151, 90, 44],
  panel: [415, 141, 109, 75],
  valves: [651, 141, 68, 65],
  pump: [428, 249, 102, 83],
}
const backgrounds = new WeakMap()

function zoomEquipment(ctx, zoom) {
  const scale = zoom * fittedScale
  ctx.translate(viewCenter.x, viewCenter.y)
  ctx.scale(scale, scale)
  ctx.translate(-origin.x, -origin.y)
}

export function markerPosition({ x, y }, zoom) {
  const scale = zoom * fittedScale
  return {
    left: ((viewCenter.x + (x - origin.x) * scale) / W * 100) + '%',
    top: ((viewCenter.y + (y - origin.y) * scale) / H * 100) + '%',
  }
}

function drawBackground(ctx, zoom) {
  const polygon = (points, fill, stroke) => {
    ctx.beginPath()
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = 1
      ctx.stroke()
    }
  }
  const line = (points, color, width = 1) => {
    ctx.beginPath()
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }
  const gradient = (x1, y1, x2, y2, stops) => {
    const fill = ctx.createLinearGradient(x1, y1, x2, y2)
    stops.forEach(([position, color]) => fill.addColorStop(position, color))
    return fill
  }
  const rect = (x, y, w, h, fill, r = 0) => {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
    ctx.fillStyle = fill
    ctx.fill()
  }
  const circle = (x, y, r, fill) => {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, 2 * Math.PI)
    ctx.fillStyle = fill
    ctx.fill()
  }
  const label = (value, x, y, color, size) => {
    ctx.font = `600 ${size}px Consolas, monospace`
    ctx.fillStyle = color
    ctx.fillText(value, x, y)
  }
  const brushed = (x, y, width, height) => {
    for (let row = 0; row < height; row += 0.92) {
      const start = (Math.sin(row * 1.67) + 1) * width * 0.12
      const end = (Math.cos(row * 2.09) + 1) * width * 0.16
      const grain = row % 3 < 1 ? '#eef7ff24' : '#121b2436'
      line([[x + start, y + row], [x + width - end, y + row]], grain, 0.39)
    }
  }
  const screw = (x, y) => {
    circle(x + 0.25, y + 0.4, 2.45, '#202934')
    circle(x, y, 1.95, gradient(x - 1.8, y - 1.9, x + 1.8, y + 1.9,
      [[0, '#f2f7fb'], [0.48, '#8d9aa4'], [1, '#57636f']]))
    line([[x - 0.95, y + 0.6], [x + 0.95, y - 0.6]], '#374451', 0.75)
  }

  const glow = ctx.createRadialGradient(460, 223, 50, 460, 223, 455)
  glow.addColorStop(0, '#272e36')
  glow.addColorStop(0.57, '#14191f')
  glow.addColorStop(1, '#0a0b0a')
  rect(0, 0, W, H, glow)
  for (let y = 15; y < H; y += 15) {
    for (let x = 15; x < W; x += 15) circle(x, y, 0.55, '#8ba5b934')
  }
  const floor = gradient(0, 267, 0, H, [[0, '#17202900'], [1, '#202a3780']])
  polygon([[0, 265], [W, 265], [W, H], [0, H]], floor)
  for (let x = -520; x < 1550; x += 82) line([[450 + (x - 450) * 0.48, 266], [x, H]], '#7795ac35')
  for (const y of [277, 293, 315, 344, 382, 429]) line([[0, y], [W, y]], '#7795ac35')
  ctx.save()
  ctx.lineWidth = 1
  ctx.strokeStyle = '#8fc2db46'
  for (const [rx, ry] of [[257, 55], [290, 66]]) {
    ctx.beginPath()
    ctx.ellipse(454, 346, rx, ry, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([2, 5])
  }
  ctx.restore()

  ctx.save()
  zoomEquipment(ctx, zoom)

  ctx.save()
  ctx.filter = 'blur(11px)'
  polygon([[278, 358], [422, 395], [695, 346], [621, 303]], '#030504dd')
  ctx.restore()

  // Two external circuits and their couplings.
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const pipe = (coords, base, highlight) => {
    line(coords, '#0a1019', 19)
    line(coords, base, 14)
    line(coords.map(([x, y]) => [x + 3, y + 3]), '#090e1970', 3.1)
    line(coords.map(([x, y]) => [x - 2, y - 2]), highlight, 3.2)
    line(coords.map(([x, y]) => [x - 3, y - 3]), '#f7fcff93', 0.65)
  }
  pipes.forEach(({ points, base, edge }) => pipe(points, base, edge))
  for (const [x, y, color] of valves) {
    const collar = gradient(x - 10, 0, x + 10, 0,
      [[0, '#41515b'], [0.24, '#e0e9ed'], [0.44, color], [0.7, '#a8b6bf'], [1, '#495762']])
    rect(x - 11, y - 5, 22, 10, '#26343f', 2)
    rect(x - 10, y - 4, 20, 8, collar, 2)
    line([[x - 8, y - 3.4], [x + 8, y - 3.4]], '#f5fbfdb8', 0.65)
    line([[x, y - 4], [x, y - 19], [x + 15, y - 19]], color, 3)
    circle(x + 15, y - 19, 3, color)
  }

  // Cabinet panels, faceplate, and lower louvres.
  const top = gradient(284, 82, 632, 119, [[0, '#76818c'], [0.22, '#f0f3f5'], [0.43, '#9ca8b3'], [0.61, '#dfe5ea'], [0.81, '#a5b1bc'], [1, '#515e69']])
  const side = gradient(549, 180, 646, 193, [[0, '#84909a'], [0.13, '#4d5965'], [0.53, '#2a3440'], [0.86, '#505e6a'], [1, '#1f2732']])
  const face = gradient(284, 129, 560, 338, [[0, '#e3eaf0'], [0.16, '#a2adba'], [0.36, '#d0d7df'], [0.6, '#737f8c'], [0.83, '#9da9b4'], [1, '#54636f']])
  polygon([[284, 117], [365, 84], [636, 84], [551, 117]], top, '#bdc9d1')
  ctx.save()
  ctx.clip()
  brushed(285, 85, 352, 32)
  ctx.restore()
  polygon([[551, 117], [636, 84], [636, 322], [551, 358]], side, '#83929e')
  polygon([[284, 117], [551, 117], [551, 358], [284, 358]], face, '#b6c2cc')
  brushed(286, 120, 264, 232)
  line([[285, 119], [550, 119], [635, 85]], '#f3f8fc', 1.25)
  line([[285, 121], [548, 121]], '#f3f8fc70', 0.8)
  line([[551, 119], [551, 354]], '#d6e0e9', 1.2)
  line([[553, 121], [553, 350]], '#293844b0', 0.9)
  line([[286, 123], [286, 345]], '#e7eef5a0', 0.8)
  polygon([[343, 103], [370, 92], [585, 92], [558, 103]], '#687275', '#9ba4a4')
  for (let x = 368; x < 568; x += 13) line([[x, 94], [x - 16, 101]], '#4b5459')

  polygon([[567, 137], [624, 113], [624, 301], [567, 324]], '#30393c', '#626e74')
  for (let i = 0; i < 11; i += 1) {
    const y = 212 + i * 7
    polygon([[574,y], [617,y-18], [617,y-15], [574,y+3]], '#1c2529')
  }
  polygon([[576, 154], [619, 136], [619, 174], [576, 192]], '#3d4749', '#5f6c6e')
  line([[588, 168], [605, 160]], '#8d989e', 3)

  rect(294, 130, 247, 106, '#35424e', 2)
  rect(296, 131, 243, 103, gradient(296,132,539,227,
    [[0,'#aebac5'],[0.2,'#8493a1'],[0.4,'#a3afb9'],[0.66,'#717e89'],[1,'#586773']]), 2)
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(296, 132, 243, 101, 2)
  ctx.clip()
  brushed(296, 132, 243, 101)
  polygon([[388, 132], [436, 132], [365, 233], [317, 233]], '#edf7ff0d')
  ctx.restore()
  line([[296, 234], [538, 234]], '#d4e0e88a', 0.9)
  for (const [x, y] of [[301, 139], [534, 139], [301, 224], [534, 224]]) screw(x, y)
  rect(307, 156, 82, 35, '#3b4649', 3)
  rect(311, 160, 74, 27, '#1b2324', 2)
  rect(317, 165, 3, 17, '#c8fa71', 1)
  label('CDU-01', 325, 179, '#ecf4fb', 13)
  rect(417, 144, 105, 70, '#333f4c', 5)
  rect(419, 145, 101, 67, gradient(419,145,520,212,
    [[0,'#6c8597'],[0.16,'#264454'],[0.48,'#122631'],[1,'#20313c']]), 5)
  rect(425, 151, 89, 55, '#102f46', 2)
  rect(425, 151, 89, 10, '#167282', 2)
  label('CDU CONTROL', 430, 159, '#b7ffff', 6)
  for (let i = 0; i < 3; i += 1) {
    rect(430, 166 + i * 11, 30, 8, '#1b465c', 1)
    rect(464, 166 + i * 11, 43, 8, '#1a4157', 1)
  }
  polygon([[425, 151], [461, 151], [438, 206], [425, 206]], '#bbebff14')
  label('LIQUID COOLING DISTRIBUTION UNIT', 308, 221, '#edf5fb', 8)

  rect(294, 242, 247, 102, '#374550', 2)
  rect(296, 244, 243, 97, gradient(296,244,539,341,
    [[0,'#87939f'],[0.22,'#626f7b'],[0.44,'#9daab6'],[0.7,'#46535f'],[1,'#768491']]), 2)
  brushed(297, 245, 241, 95)
  for (const [x, y] of [[301, 249], [534, 249], [301, 335], [534, 335]]) screw(x, y)
  for (const x of [311, 429]) {
    rect(x - 2, 251, 104, 79, gradient(x, 251, x + 98, 328,
      [[0, '#c7d2db'], [0.38, '#53626f'], [0.73, '#42505e'], [1, '#b0bfc9']]), 3)
    rect(x, 253, 100, 75, '#141d26', 2)
    const fin = gradient(x + 5, 0, x + 95, 0,
      [[0, '#465665'], [0.27, '#84929d'], [0.55, '#3a4855'], [1, '#697987']])
    for (let i = 0; i < 12; i += 1) {
      rect(x + 5, 257 + i * 5.5, 90, 1.9, fin, 0.55)
      rect(x + 5, 259 + i * 5.5, 90, 1, '#151c1f', 1)
    }
  }
  rect(411, 274, 9, 32, '#20374a', 3)
  rect(413, 277, 3, 26, '#afbfca', 1)
  rect(284, 348, 267, 10, gradient(284, 348, 284, 358,
    [[0,'#d4e1eb'],[0.15,'#687580'],[0.6,'#273641'],[1,'#161d26']]))
  polygon([[551, 350], [636, 314], [636, 322], [551, 358]], '#20364a')
  for (const x of [300, 521, 609]) rect(x, x === 609 ? 325 : 358, 18, 8, '#111d2c', 1)
  ctx.restore()
}

function drawFlow(ctx, amount, offset) {
  ctx.save()
  const visible = new Path2D()
  visible.rect(-W, -H, 3 * W, 3 * H)
  cabinet.forEach(([x, y], i) => i ? visible.lineTo(x, y) : visible.moveTo(x, y))
  visible.closePath()
  for (const [x, y] of valves) visible.rect(x - 11, y - 5, 22, 10)
  ctx.clip(visible, 'evenodd')
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const { points, edge, core, direction } of pipes) {
    const route = new Path2D()
    points.forEach(([x, y], i) => i ? route.lineTo(x, y) : route.moveTo(x, y))
    ctx.globalAlpha = amount * 0.75
    ctx.strokeStyle = edge
    ctx.lineWidth = 7
    ctx.setLineDash([17, 23])
    ctx.lineDashOffset = direction * offset
    ctx.stroke(route)
    ctx.globalAlpha = amount
    ctx.strokeStyle = core
    ctx.lineWidth = 2
    ctx.setLineDash([4, 36])
    ctx.lineDashOffset = direction * offset - 8
    ctx.stroke(route)
  }
  ctx.restore()
}

function drawPump(ctx, speed, angle, focused) {
  if (speed < 0.005 && !focused) return
  ctx.save()
  ctx.translate(480, 296)
  ctx.beginPath()
  ctx.arc(0, 0, 24, 0, Math.PI * 2)
  ctx.fillStyle = '#0d2034df'
  ctx.strokeStyle = speed > 0.005 ? '#63d8de' : '#8ca5bb'
  ctx.lineWidth = 1.5
  ctx.fill()
  ctx.stroke()
  ctx.rotate(angle)
  ctx.fillStyle = speed > 0.005 ? '#70d9d8c4' : '#738ba1'
  for (let blade = 0; blade < 5; blade += 1) {
    ctx.beginPath()
    ctx.moveTo(3, 1)
    ctx.quadraticCurveTo(5, -14, 16, -15)
    ctx.quadraticCurveTo(22, -8, 14, -2)
    ctx.closePath()
    ctx.fill()
    ctx.rotate(Math.PI * 0.4)
  }
  ctx.beginPath()
  ctx.arc(0, 0, 4, 0, Math.PI * 2)
  ctx.fillStyle = '#aad7e6'
  ctx.fill()
  ctx.restore()
}

function drawPanel(ctx, state) {
  const { running, time, readings } = state
  const light = (Math.sin(time * 3.2) + 1) / 2
  const values = [readings.temperature, readings.pressure, readings.flow]
  const units = ['°C', 'kPa', 'L/min']
  ctx.save()
  ctx.font = '600 6px Consolas, monospace'
  ctx.fillStyle = '#b5f7ed'
  values.forEach((value, i) => ctx.fillText(`${Number(value.toFixed(1))} ${units[i]}`, 468, 172 + i * 11, 36))
  if (running) {
    const scan = ctx.createLinearGradient(0, 0, 28, 0)
    scan.addColorStop(0, '#44d9cd09')
    scan.addColorStop(1, '#44d9cd95')
    ctx.save()
    ctx.translate(431, 0)
    ctx.fillStyle = scan
    ctx.globalAlpha = 0.7 + light * 0.3
    for (let i = 0; i < values.length; i += 1) {
      ctx.fillRect(0, 168 + i * 11, 8 + light * 14, 4)
    }
    ctx.restore()
  }
  ctx.beginPath()
  ctx.arc(519, 218, 2.8, 0, Math.PI * 2)
  ctx.fillStyle = running ? '#72f2b9' : '#96aec4'
  ctx.shadowColor = running ? '#55f4ac' : '#a1bacc'
  ctx.shadowBlur = (running ? 12 : 4) * (0.6 + light * 0.4)
  ctx.fill()
  ctx.restore()
}

function drawFocus(ctx, target, time) {
  const area = focusAreas[target]
  if (!area) return
  const [x, y, w, h] = area
  ctx.save()
  ctx.globalAlpha = 0.45 + (1 + Math.sin(time * 3.3)) * 0.22
  ctx.strokeStyle = '#deffab'
  ctx.lineWidth = 1.4
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const cornerX = dx > 0 ? x : x + w
    const cornerY = dy > 0 ? y : y + h
    ctx.moveTo(cornerX, cornerY + dy * 9)
    ctx.lineTo(cornerX, cornerY)
    ctx.lineTo(cornerX + dx * 9, cornerY)
  }
  ctx.stroke()
  ctx.restore()
}

export function drawCdu(canvas, state) {
  const scale = Math.min(window.devicePixelRatio || 1, 2)
  const { zoom, circulation, distance, speed, rotor, target, time } = state
  let background = backgrounds.get(canvas)
  if (!background || background.zoom !== zoom || background.scale !== scale) {
    const bitmap = document.createElement('canvas')
    bitmap.width = Math.round(W * scale)
    bitmap.height = Math.round(H * scale)
    const base = bitmap.getContext('2d')
    base.scale(scale, scale)
    drawBackground(base, zoom)
    background = { bitmap, zoom, scale }
    backgrounds.set(canvas, background)
    if (canvas.width !== bitmap.width || canvas.height !== bitmap.height) {
      canvas.width = bitmap.width
      canvas.height = bitmap.height
    }
  }
  const ctx = canvas.getContext('2d')
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.drawImage(background.bitmap, 0, 0, W, H)
  ctx.save()
  zoomEquipment(ctx, zoom)
  if (circulation > 0.005) drawFlow(ctx, circulation, distance)
  drawPump(ctx, speed, rotor, target === 'pump')
  drawPanel(ctx, state)
  drawFocus(ctx, target, time)
  ctx.restore()
}

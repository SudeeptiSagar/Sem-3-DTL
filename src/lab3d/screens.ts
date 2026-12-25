import * as THREE from 'three'

type Draw = (c: CanvasRenderingContext2D) => void
const w = 256
const h = 144
const sharpness = 2

function fill(c: CanvasRenderingContext2D, color: string) { c.fillStyle = color; c.fillRect(0, 0, w, h) }
/** Repeatable pseudo-random number in 0..1. */
const noise = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x) }

const editor: Draw = c => {
  fill(c, '#17452b')
  c.fillStyle = '#0f3320'; c.fillRect(0, 0, 34, h)
  for (let line = 0; line < 10; line++) {
    let x = 46 + Math.floor(noise(line) * 4) * 12
    for (let k = 0; k < 4; k++) {
      const width = 12 + noise(line * 7 + k) * 42
      c.fillStyle = ['#d5fb77', '#8ff0b2', '#f4fbe6', '#6fd8a0'][Math.floor(noise(line * 3 + k) * 4)]
      if (x + width < w - 12) c.fillRect(x, line * 13 + 10, width, 6)
      x += width + 7
    }
  }
}
const wave: Draw = c => {
  fill(c, '#123c2a')
  c.lineWidth = 1; c.strokeStyle = '#2a6245'
  for (let x = 0; x <= w; x += 32) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke() }
  ;([['#8ff0b2', 24, .4], ['#d5fb77', 36, 2.2]] as const).forEach(([color, size, shift]) => {
    c.beginPath(); c.lineWidth = 4; c.strokeStyle = color
    for (let x = 0; x <= w; x += 3) c.lineTo(x, h / 2 + Math.sin(x / 26 + shift) * size * Math.sin(x / w * Math.PI))
    c.stroke()
  })
}
/** The luminous ring from the FixTrack artwork. */
const ring: Draw = c => {
  fill(c, '#0f3421')
  c.lineWidth = 2.5
  for (let k = 0; k < 4; k++) {
    c.beginPath(); c.strokeStyle = ['#e9ffb0', '#d5fb77', '#8ff0b2', '#5fc98a'][k]
    for (let a = 0; a <= 6.35; a += .06) {
      const r = 46 + Math.sin(a * 3 + 1.6 + k) * 6 * (k + 1) / 2
      c.lineTo(w / 2 + Math.cos(a) * r * 1.15, h / 2 + Math.sin(a) * r)
    }
    c.stroke()
  }
}
const bars: Draw = c => {
  fill(c, '#16422c')
  for (let i = 0; i < 9; i++) {
    const tall = 28 + (Math.sin(2.6 + i * .9) + 1) * 38
    c.fillStyle = i % 3 ? '#8ff0b2' : '#d5fb77'
    c.fillRect(22 + i * 25, h - 18 - tall, 15, tall)
  }
}
const repair: Draw = c => {
  fill(c, '#5a3605')
  c.lineWidth = 13; c.strokeStyle = '#8a5a14'
  c.beginPath(); c.arc(w / 2, 62, 34, 0, 7); c.stroke()
  c.strokeStyle = '#ffc453'; c.beginPath(); c.arc(w / 2, 62, 34, -1.57, 2.4); c.stroke()
  c.fillStyle = '#8a5a14'; c.fillRect(48, 120, w - 96, 9)
  c.fillStyle = '#ffc453'; c.fillRect(48, 120, (w - 96) * .63, 9)
}
const dead: Draw = c => {
  fill(c, '#3b0a08')
  c.lineWidth = 17; c.lineCap = 'round'; c.strokeStyle = '#ff5a43'
  c.beginPath(); c.moveTo(w / 2 - 32, h / 2 - 32); c.lineTo(w / 2 + 32, h / 2 + 32)
  c.moveTo(w / 2 + 32, h / 2 - 32); c.lineTo(w / 2 - 32, h / 2 + 32); c.stroke()
}

/** Places of the pictures on the sheet. Working systems share the first four. */
export const picture = { working: 4, repair: 4, dead: 5 }

/** One sheet with every screen picture, drawn once and shared by all the monitors. */
export const screenSheet = () => canvasTexture(w * sharpness * 3, h * sharpness * 2, c => [editor, wave, ring, bars, repair, dead].forEach((draw, i) => {
  c.save()
  c.setTransform(sharpness, 0, 0, sharpness, i % 3 * w * sharpness, Math.floor(i / 3) * h * sharpness)
  c.beginPath(); c.rect(0, 0, w, h); c.clip()
  draw(c)
  c.restore()
}))

/** Points one flat panel, whose corners start at `first`, at a picture on the sheet. */
export function showPicture(uv: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, first: number, which: number) {
  const edge = .003
  const left = which % 3 / 3 + edge; const right = left + 1 / 3 - edge * 2
  const top = 1 - Math.floor(which / 3) / 2 - edge; const bottom = top - .5 + edge * 2
  ;[[left, top], [right, top], [left, bottom], [right, bottom]].forEach(([u, v], i) => uv.setXY(first + i, u, v))
  uv.needsUpdate = true
}

export function canvasTexture(width: number, height: number, paint: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width; canvas.height = height
  paint(canvas.getContext('2d')!)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

import jsQR from 'jsqr'
import qrcode from 'qrcode-generator'
import type { Computer } from './data'

export const demoLabelIds = ['LAB-PC-053', 'LAB-PC-103']
export const labelText = (computer: Computer) => `FixTrack\n${computer.lab}\n${computer.id}`

export function workstationQr(computer: Computer) {
  const code = qrcode(0, 'M')
  code.addData(labelText(computer))
  code.make()
  return code
}

export function matchLabel(payload: string, inventory: Computer[]) {
  const contents = payload.replaceAll('\r\n', '\n').trim()
  return inventory.find(computer => labelText(computer) === contents)
}

export function readQrFrame(context: CanvasRenderingContext2D, source: CanvasImageSource, width: number, height: number) {
  if (!width || !height) return ''
  const scale = Math.min(1, 1280 / Math.max(width, height))
  const w = Math.max(1, Math.round(width * scale))
  const h = Math.max(1, Math.round(height * scale))
  if (context.canvas.width !== w || context.canvas.height !== h) {
    context.canvas.width = w
    context.canvas.height = h
  }
  context.fillStyle = '#fff'
  context.fillRect(0, 0, w, h)
  context.drawImage(source, 0, 0, w, h)
  const image = context.getImageData(0, 0, w, h)
  return jsQR(image.data, w, h, { inversionAttempts: 'dontInvert' })?.data ?? ''
}

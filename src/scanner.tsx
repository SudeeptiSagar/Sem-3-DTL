import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { Camera, ImageUp, QrCode, ScanLine, VideoOff } from 'lucide-react'
import type { Computer } from './data'
import { demoLabelIds, labelText, matchLabel, readQrFrame, workstationQr } from './qr'
import { Modal } from './ui'

export function QRMark({ computer }: { computer: Computer }) {
  const src = useMemo(() => workstationQr(computer).createDataURL(4, 16), [computer])
  return <img className="qr-mark" src={src} alt={`FixTrack QR code for ${computer.lab}, ${computer.id}`} />
}

type ScanMode = 'idle' | 'starting' | 'camera' | 'reading'

export function Scanner({ computers, select, close }: {
  computers: Computer[]; select: (computer: Computer) => void; close: () => void
}) {
  const [mode, setMode] = useState<ScanMode>('idle')
  const [error, setError] = useState('')
  const preview = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const operation = useRef(0)
  const samples = demoLabelIds.flatMap(id => computers.filter(computer => computer.id === id))

  const stopCamera = useCallback(() => {
    window.clearInterval(timer.current)
    stream.current?.getTracks().forEach(track => track.stop())
    stream.current = null
    if (preview.current) preview.current.srcObject = null
  }, [])

  useEffect(() => () => {
    operation.current += 1
    stopCamera()
  }, [stopCamera])

  function accept(payload: string) {
    const workstation = matchLabel(payload, computers)
    if (!workstation) {
      setError('This QR code does not match a FixTrack computer.')
      return
    }
    operation.current += 1
    stopCamera()
    select(workstation)
  }

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access is unavailable here. Upload a QR image to scan it.')
      return
    }
    const id = ++operation.current
    setError('')
    setMode('starting')
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      const video = preview.current
      if (!video || id !== operation.current) {
        media.getTracks().forEach(track => track.stop())
        return
      }
      stream.current = media
      video.srcObject = media
      await video.play()
      if (id !== operation.current) return
      const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
      if (!context) throw new Error('Video frame capture unavailable')
      setMode('camera')
      timer.current = window.setInterval(() => {
        const payload = readQrFrame(context, video, video.videoWidth, video.videoHeight)
        if (payload) accept(payload)
      }, 170)
    } catch {
      if (id !== operation.current) return
      stopCamera()
      setMode('idle')
      setError('The camera could not start. Check browser permissions or upload a QR image.')
    }
  }

  async function scanImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const id = ++operation.current
    stopCamera()
    setError('')
    setMode('reading')
    try {
      const bitmap = await createImageBitmap(file)
      try {
        if (id !== operation.current) return
        const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
        const payload = context && readQrFrame(context, bitmap, bitmap.width, bitmap.height)
        if (payload) accept(payload)
        else setError('No QR code was found. Choose a clear image that shows the full label.')
      } finally {
        bitmap.close()
      }
    } catch {
      if (id === operation.current) setError('That image could not be opened. Try a PNG or JPG.')
    } finally {
      if (id === operation.current) setMode('idle')
    }
  }

  return <Modal title="Scan a workstation" close={close}>
    <div className={`scanner ${mode === 'camera' ? 'scanner-live' : ''}`}>
      <video ref={preview} className="scanner-video" muted playsInline aria-label="Live camera preview" />
      <div className="scanner-grid" aria-hidden="true"><div className="scan-target"><QrCode size={63} strokeWidth={1.25} /><span /></div></div>
      <span className="hero-eyebrow">{mode === 'camera' ? 'CAMERA ON' : 'WORKSTATION QR'}</span>
    </div>
    <p className="dialog-copy">Scan the label to fill in its lab and computer ID.</p>
    <div className="scanner-actions">
      {mode === 'camera' ? <button type="button" className="button outline" onClick={() => {
        operation.current += 1
        stopCamera()
        setMode('idle')
      }}><VideoOff size={17} /> Stop camera</button> :
        <button type="button" className="button primary" disabled={mode !== 'idle'} onClick={startCamera}><Camera size={17} />{mode === 'starting' ? 'Waiting for camera…' : 'Use camera'}</button>}
      <label className="button outline qr-upload"><ImageUp size={17} />{mode === 'reading' ? 'Reading QR image…' : 'Upload QR image'}
        <input aria-label="Upload QR image" type="file" accept="image/*" disabled={mode === 'reading'} onChange={scanImage} />
      </label>
    </div>
    {error && <p className="form-error scanner-error" role="alert">{error}</p>}
    {samples.length > 0 && <div className="scanner-samples"><span className="field-label">Try a demo label</span><div className="form-grid">{samples.map(computer =>
      <button className="qr-sample" type="button" key={computer.id} aria-label={`Try demo label for ${computer.lab}, ${computer.id}`} onClick={() => accept(labelText(computer))}>
        <QRMark computer={computer} /><span><strong>{computer.lab}</strong><small className="mono">{computer.id}</small></span><ScanLine size={15} />
      </button>)}
    </div></div>}
  </Modal>
}

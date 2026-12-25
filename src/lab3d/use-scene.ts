import { useEffect, useRef, useState, type RefObject } from 'react'
import type { LabScene } from './scene'

type Handlers = { onHover?: (id: string) => void; onSelect?: (id: string) => void; onTakeover?: () => void }

let room: LabScene | undefined

/** Loads the 3D room on demand, so pages without it never download the 3D library. */
export function useLabScene(host: RefObject<HTMLElement | null>, enabled: boolean, handlers: Handlers = {}, decor = false) {
  const [scene, setScene] = useState<LabScene | null>(null)
  const [failed, setFailed] = useState(false)
  const latest = useRef(handlers)
  latest.current = handlers
  useEffect(() => {
    if (!enabled) return
    let live = true
    let shown = false
    // The whiteboard and number plates are painted with the app's font, so wait for it.
    Promise.all([import('./scene'), document.fonts.load('800 62px "Manrope Variable"').catch(() => [])]).then(([module]) => {
      if (!live || !host.current) return
      room ??= new module.LabScene()
      room.show(host.current, {
        decor, reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        onHover: id => latest.current.onHover?.(id), onSelect: id => latest.current.onSelect?.(id), onTakeover: () => latest.current.onTakeover?.(),
      })
      shown = true
      setScene(room)
    }).catch(() => { if (live) setFailed(true) })
    return () => { live = false; if (shown) room?.hide(); setScene(null) }
  }, [enabled, decor, host])
  return { scene, failed }
}

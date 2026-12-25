import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import {
  Box, DoorOpen, Expand, Flame, Footprints, Lightbulb, LightbulbOff, Minus, Monitor, MonitorX, Pause, Play, Plus, Presentation,
  RotateCcw, Route, Search, Shrink, SquareDashed, Wrench, X, type LucideIcon,
} from 'lucide-react'
import {
  assistants, changeTicket, conditionAt, conditionOf, conditions, dateTime, isOpen, labs, load, seatsPerRow, seatsPerSide, type Condition,
} from './data'
import type { LabScene } from './lab3d/scene'
import { useLabScene } from './lab3d/use-scene'
import { PageHead } from './ui'
import { pcUrl, ticketUrl, useWorkspace } from './workspace'

export const conditionLooks: Record<Condition, { icon: LucideIcon; tone: string }> = {
  Working: { icon: Monitor, tone: 'green' },
  'Under Maintenance': { icon: Wrench, tone: 'amber' },
  'Not working': { icon: MonitorX, tone: 'red' },
}
const day = 86400000
const replayDays = 30
const seatNumber = (id: string) => (Number(id.slice(-3)) - 1) % (seatsPerSide * 2) + 1
const lightsKey = 'fixtrack-lights'

function Pin({ scene, at, height, className = '', children }: { scene: LabScene; at: number | 'door' | 'desk'; height?: number; className?: string; children: ReactNode }) {
  const element = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => scene.pin(element.current!, at, height), [scene, at, height])
  return <div className={`pin ${className}`} ref={element}><div>{children}</div></div>
}

function Tool({ icon: Icon, label, on, hint, onClick }: { icon: LucideIcon; label: string; on?: boolean; hint?: string; onClick: () => void }) {
  return <button type="button" className="stage-tool" aria-pressed={on} title={hint} onClick={onClick}><Icon size={17} /><span>{label}</span></button>
}
function Round({ icon: Icon, label, on, onClick }: { icon: LucideIcon; label: string; on?: boolean; onClick: () => void }) {
  return <button type="button" className="stage-round" aria-pressed={on} aria-label={label} title={label} onClick={onClick}><Icon size={18} /></button>
}

/** The room as seen from the door: teacher's desk on the right, a central pathway, and 25 systems on each side. */
export function LabMap({ focus = '' }: { focus?: string }) {
  const { data, session, user, save, notify } = useWorkspace()
  const student = session.role === 'student'
  const [lab, setLab] = useState(() => data.computers.find(pc => pc.id === focus)?.lab ?? assistants.find(item => item.name === session.assistant)?.lab ?? labs[0])
  const [selectedId, setSelected] = useState('')
  const [hoverId, setHover] = useState('')
  const [plan, setPlan] = useState(false)
  const [lights, setLights] = useState(() => load(lightsKey, () => false))
  const [heat, setHeat] = useState(false)
  const [filter, setFilter] = useState<Condition | ''>('')
  const [replay, setReplay] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [tour, setTour] = useState(-1)
  const [wide, setWide] = useState(false)
  const [number, setNumber] = useState('')
  const stage = useRef<HTMLElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const suggestion = useRef(0)
  const { scene, failed } = useLabScene(host, !plan, {
    onHover: setHover, onTakeover: () => setTour(-1),
    onSelect: id => { setTour(-1); if (id) choose(id); else { setSelected(''); scene?.select('') } },
  })
  const flat = plan || failed

  const computers = data.computers.map(pc => ({
    ...pc, condition: replay === null ? conditionOf(pc, data.tickets) : conditionAt(pc, data.tickets, replay),
    heat: data.tickets.filter(ticket => ticket.pc === pc.id && (replay === null || Date.parse(ticket.created) <= replay)).length,
  }))
  const room = computers.filter(pc => pc.lab === lab)
  const problems = room.filter(pc => pc.condition !== 'Working')
  const most = Math.max(1, ...room.map(pc => pc.heat))
  const selected = room.find(pc => pc.id === selectedId)
  const hovered = room.find(pc => pc.id === hoverId)
  const issue = selected && data.tickets.find(ticket => ticket.pc === selected.id && (replay === null ? isOpen(ticket)
    : Date.parse(ticket.created) <= replay && !ticket.events.some(event => event.status === 'Resolved' && Date.parse(event.at) <= replay)))
  const signature = room.map(pc => `${pc.id}${pc.condition}${pc.heat}`).join()

  function choose(id: string, how: 'fly' | 'walk' = 'fly') {
    const next = data.computers.find(pc => pc.id === id)
    if (!next) return
    if (next.lab !== lab) { scene?.clearRoute(); setLab(next.lab) }
    setSelected(id)
    if (how === 'walk') { scene?.select(id, false); scene?.walk(id) }
    else { scene?.clearRoute(); scene?.select(id) }
  }
  function home() { setTour(-1); setSelected(''); scene?.clearRoute(); scene?.select(''); scene?.view('home') }
  function visit(name: string) { setLab(name); setSelected(''); setTour(-1); scene?.select(''); scene?.view('home') }

  // Keep the room in step with the data. Replays and the return from one change quietly.
  const replayed = useRef(false)
  useEffect(() => {
    scene?.setRoom(lab, room, replay !== null || replayed.current)
    replayed.current = replay !== null
  }, [scene, lab, signature, replay === null])
  useEffect(() => { scene?.setHeat(heat) }, [scene, heat])
  useEffect(() => { scene?.setFilter(filter) }, [scene, filter])
  useEffect(() => { scene?.setClock(() => replay ?? Date.now()) }, [scene, replay])
  const lit = useRef(false)
  useEffect(() => { if (scene) scene.setDay(lights, !lit.current); lit.current = Boolean(scene) }, [scene, lights])

  // Links such as #/lab-map/LAB-PC-023 open on that system once its screen is on, and #/lab-map/find picks a working one.
  useEffect(() => {
    if (!focus || (!scene && !flat)) return
    const timer = window.setTimeout(() => focus === 'find' ? suggest() : choose(focus), 900)
    return () => window.clearTimeout(timer)
  }, [scene, focus, flat])

  // Time machine playback: 30 days in about 15 seconds.
  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => setReplay(at => {
      const next = (at ?? Date.now() - replayDays * day) + replayDays * day / 190
      if (next < Date.now()) return next
      setPlaying(false)
      return null
    }), 80)
    return () => window.clearInterval(timer)
  }, [playing])

  // The tour stops at each system that needs attention.
  useEffect(() => {
    if (tour < 0) return
    if (tour >= problems.length) { home(); return }
    choose(problems[tour].id)
    const timer = window.setTimeout(() => setTour(tour + 1), 4600)
    return () => window.clearTimeout(timer)
  }, [tour])

  // On a wall display, turn to whatever just changed, in any lab.
  const live = data.computers.map(pc => conditionOf(pc, data.tickets))
  const before = useRef(live)
  useEffect(() => {
    const changed = live.findIndex((condition, i) => condition !== before.current[i])
    before.current = live
    if (changed < 0 || !wide || replay !== null) return
    const timer = window.setTimeout(() => choose(data.computers[changed].id), 700)
    return () => window.clearTimeout(timer)
  }, [live.join()])
  useEffect(() => {
    const change = () => setWide(document.fullscreenElement === stage.current)
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [])

  function switchLights() {
    setLights(!lights)
    try { localStorage.setItem(lightsKey, JSON.stringify(!lights)) } catch { /* The switch still works for this visit. */ }
  }
  /** Suggests working systems with the fewest past complaints first, then the ones nearest the door. */
  function suggest() {
    const best = room.filter(pc => pc.condition === 'Working').sort((a, b) => a.heat - b.heat || (seatNumber(a.id) - 1) % seatsPerSide - (seatNumber(b.id) - 1) % seatsPerSide)
    if (!best.length) { notify(`No systems are working in ${lab} right now. Try another lab.`, true); return }
    choose(best[suggestion.current++ % best.length].id, 'walk')
  }
  function find(event: FormEvent) {
    event.preventDefault()
    const pc = room[Number(number) - 1]
    if (pc) { setTour(-1); choose(pc.id); setNumber('') }
  }
  function startWork() {
    if (issue && save(changeTicket(data, issue, { status: 'In Progress' }, user))) notify(`Work started on ${issue.id}.`)
  }

  const from = Date.now() - replayDays * day
  const marks = data.tickets.filter(ticket => room.some(pc => pc.id === ticket.pc)).flatMap(ticket => [
    { at: Date.parse(ticket.created), tone: 'red' }, ...ticket.events.filter(event => event.status === 'Resolved').map(event => ({ at: Date.parse(event.at), tone: 'green' })),
  ]).filter(mark => mark.at > from)
  const pinned = heat ? [...room].sort((a, b) => b.heat - a.heat).slice(0, 3).filter(pc => pc.heat) : problems.filter(pc => !filter || pc.condition === filter)

  const side = (name: string, seats: typeof room) => <div className="lab-side" role="group" aria-label={`${name} side`}>
    <span className="lab-side-label">{name}, {seats.length} systems</span>
    {/* Row 1 is nearest the door, so the furthest row is drawn first. */}
    {Array.from({ length: seatsPerSide / seatsPerRow }, (_, row) => seats.slice(row * seatsPerRow, (row + 1) * seatsPerRow)).reverse().flat().map(pc => {
      const { icon: Icon, tone } = conditionLooks[pc.condition]
      return <button key={pc.id} type="button" className={`seat ${heat ? 'seat-heat' : tone} ${filter && filter !== pc.condition ? 'seat-dim' : ''}`} style={{ '--heat': `${pc.heat / most * 100}%` } as CSSProperties}
        aria-pressed={pc.id === selectedId} aria-label={`${pc.id}, ${pc.condition}${heat ? `, ${pc.heat} complaints` : ''}`} title={`${pc.id}, ${pc.condition}`}
        onClick={() => setSelected(pc.id === selectedId ? '' : pc.id)}>{heat ? <b>{pc.heat || ''}</b> : <Icon size={17} />}<span>{seatNumber(pc.id)}</span></button>
    })}
  </div>

  return <section className="stage" ref={stage} data-lights={lights ? 'on' : 'off'} aria-label="Live lab map">
    <div className="stage-inner">
      {flat ? <div className="stage-room stage-plan"><div className="lab-floor">
        {side('Left', room.slice(0, seatsPerSide))}
        <div className="lab-aisle"><span>Pathway</span></div>
        {side('Right', room.slice(seatsPerSide))}
        <div className="lab-door"><DoorOpen size={19} /><span>Entrance</span></div>
        <div className="lab-desk"><Presentation size={18} /><span>Teacher’s desk</span></div>
      </div></div> : <div className="stage-room" ref={host}>
        {scene ? <>
          <Pin scene={scene} at="door" className="pin-place">Entrance</Pin>
          <Pin scene={scene} at="desk" className="pin-place">Teacher’s desk</Pin>
          {pinned.map(pc => <Pin scene={scene} at={seatNumber(pc.id) - 1} height={heat ? 1 + pc.heat / most * 2.7 : undefined} key={pc.id} className={pc.id === selectedId ? 'pin-chosen' : ''}>
            <button type="button" className={`pin-flag ${heat ? 'pin-heat' : conditionLooks[pc.condition].tone}`} aria-label={`${pc.id}, ${heat ? `${pc.heat} complaints` : pc.condition}`} onClick={() => { setTour(-1); choose(pc.id) }}>
              {heat ? `${pc.heat} reports` : seatNumber(pc.id)}</button></Pin>)}
          {selected && !pinned.includes(selected) && <Pin scene={scene} at={seatNumber(selected.id) - 1} className="pin-chosen"><span className="pin-flag green">{seatNumber(selected.id)}</span></Pin>}
          {hovered && !pinned.includes(hovered) && hovered.id !== selectedId && <Pin scene={scene} at={seatNumber(hovered.id) - 1} className="pin-hover"><strong>{hovered.id}</strong> {hovered.condition}</Pin>}
        </> : <p className="stage-loading" role="status">Opening the lab…</p>}
      </div>}

      <div className="stage-bar">
        <div className="stage-labs" role="group" aria-label="Choose a lab">{labs.map(name => {
          const seats = computers.filter(pc => pc.lab === name)
          const working = seats.filter(pc => pc.condition === 'Working').length
          return <button key={name} type="button" aria-pressed={name === lab} onClick={() => visit(name)}>
            <strong>{name}</strong><span className="stage-meter"><i style={{ width: `${working / seats.length * 100}%` }} /></span><small>{working} of {seats.length} working</small></button>
        })}</div>
        <div className="stage-rounds">
          <Round icon={lights ? Lightbulb : LightbulbOff} label={lights ? 'Turn the lab lights off' : 'Turn the lab lights on'} on={lights} onClick={switchLights} />
          {!failed && <Round icon={plan ? Box : SquareDashed} label={plan ? 'Show the 3D room' : 'Show the flat plan'} onClick={() => { setPlan(!plan); setTour(-1) }} />}
          <Round icon={wide ? Shrink : Expand} label={wide ? 'Leave full screen' : 'Show full screen, for a wall display'} onClick={() => { if (wide) void document.exitFullscreen(); else void stage.current?.requestFullscreen?.() }} />
        </div>
      </div>

      <div className="stage-key" role="group" aria-label="Highlight systems by condition">{conditions.map(condition => {
        const { icon: Icon, tone } = conditionLooks[condition]
        return <button key={condition} type="button" aria-pressed={filter === condition} onClick={() => setFilter(filter === condition ? '' : condition)}>
          <i className={tone}><Icon size={16} /></i><strong>{room.filter(pc => pc.condition === condition).length}</strong><span>{condition}</span></button>
      })}</div>

      {selected && <aside className={`stage-card ${conditionLooks[selected.condition].tone}-edge`} aria-live="polite">
        <button type="button" className="stage-close" aria-label="Close system details" onClick={home}><X size={17} /></button>
        <h3>System {seatNumber(selected.id)}</h3>
        <p>{selected.id}, {selected.seat.replaceAll(' · ', ', ').toLowerCase()}</p>
        <div className={`stage-state ${conditionLooks[selected.condition].tone}`}>{selected.condition}{replay !== null && ` on ${dateTime(new Date(replay).toISOString())}`}</div>
        {!student && issue && <div className="stage-issue"><strong>{issue.issue}</strong><span>{issue.assigned} has this one. {issue.priority} priority.</span></div>}
        {student && selected.condition !== 'Working' && <p>The lab team knows about this one. Try another system.</p>}
        {!student && !issue && selected.condition !== 'Working' && <p>Marked by lab staff. There is no open complaint.</p>}
        <p>{selected.name}. {selected.heat ? `${selected.heat} ${selected.heat === 1 ? 'complaint' : 'complaints'} so far.` : 'No complaints so far.'}</p>
        <div className="stage-actions">
          {session.role === 'staff' && replay === null && issue?.assigned === user && issue.status !== 'In Progress' && <button type="button" className="button primary" onClick={startWork}><Wrench size={16} /> Start work</button>}
          {!flat && <button type="button" className="button hud" onClick={() => { setTour(-1); choose(selected.id, 'walk') }}><Footprints size={16} /> Walk there</button>}
          {student ? <a className="button hud" href={`#/report/${selected.id}`}>Report an issue</a> : <>
            {issue && <a className="button hud" href={ticketUrl(issue.id)}>Open {issue.id}</a>}
            <a className="button hud" href={pcUrl(selected.id)}>Computer details</a></>}
        </div>
      </aside>}

      <div className="stage-tools">
        <form onSubmit={find}><Search size={16} /><input type="number" min={1} max={room.length} required inputMode="numeric" aria-label="Go to system number" placeholder="System 1–50" value={number} onChange={event => setNumber(event.target.value)} /></form>
        <Tool icon={Footprints} label="Find a working system" hint="Picks a working system with the fewest past complaints" onClick={() => { setTour(-1); suggest() }} />
        {!flat && !student && problems.length > 0 && <Tool icon={Route} label={tour >= 0 ? 'Stop tour' : 'Tour the problems'} on={tour >= 0} onClick={() => { if (tour >= 0) home(); else setTour(0) }} />}
        <Tool icon={Flame} label="Trouble spots" on={heat} hint="Shows which systems get the most complaints" onClick={() => setHeat(!heat)} />
        {!flat && <span className="stage-zoom"><Round icon={Minus} label="Zoom out" onClick={() => scene?.zoom(1.35)} /><Round icon={Plus} label="Zoom in" onClick={() => scene?.zoom(.7)} /><Round icon={RotateCcw} label="Reset the view" onClick={home} /></span>}
      </div>

      <div className="stage-time">
        <Round icon={playing ? Pause : Play} label={playing ? 'Pause the replay' : 'Replay the last 30 days'} onClick={() => { if (!playing && replay === null) setReplay(from); setPlaying(!playing) }} />
        <div className="stage-track">
          {marks.map((mark, i) => <i key={i} className={mark.tone} style={{ left: `${(mark.at - from) / (replayDays * day) * 100}%` }} />)}
          <input type="range" aria-label="Look back through the last 30 days" min={0} max={replayDays * 24} step={1} value={replay === null ? replayDays * 24 : Math.round((replay - from) / 3600000)}
            aria-valuetext={replay === null ? 'Live' : dateTime(new Date(replay).toISOString())}
            onChange={event => { const hours = Number(event.target.value); setPlaying(false); setReplay(hours >= replayDays * 24 ? null : from + hours * 3600000) }} />
        </div>
        {replay === null ? <span className="stage-live"><i /> Live</span>
          : <button type="button" className="stage-live" onClick={() => { setPlaying(false); setReplay(null) }}>{dateTime(new Date(replay).toISOString())}<b>Back to live</b></button>}
      </div>
    </div>
  </section>
}

export function LabMapPage({ focus }: { focus: string }) {
  return <>
    <PageHead title="Live lab map" description="Drag to look around, click a system to fly to it, then scroll to zoom." />
    <LabMap focus={focus} />
  </>
}

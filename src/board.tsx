import { useState, type DragEvent } from 'react'
import { Check, MapPin, Wrench } from 'lucide-react'
import { assistants, changeTicket, dateLabel, isOpen, ticketCounts, type Ticket } from './data'
import { Avatar, Badge, PanelHead } from './ui'
import { go, mapUrl, ticketUrl, useWorkspace, visibleTickets } from './workspace'

/** Every report as one bar, split by how far its repair has got. */
export function RepairFlow({ tickets, title }: { tickets: Ticket[]; title: string }) {
  const { session } = useWorkspace()
  const counts = ticketCounts(tickets)
  const paths = session.role === 'student' ? ['#/complaints/Pending', '#/complaints/In%20Progress', '#/complaints/Resolved'] : ['#/pending', '#/in-progress', '#/resolved']
  const parts = [
    { label: 'Waiting', count: counts.pending, tone: 'amber' }, { label: 'Being fixed', count: counts.active, tone: 'blue' }, { label: 'Fixed', count: counts.resolved, tone: 'green' },
  ]
  return <section className="flow" aria-label={title}>
    <a className="flow-total" href="#/complaints"><strong>{counts.total}</strong><span>{title}</span></a>
    <div className="flow-bar">{parts.map(({ label, count, tone }, i) => <a key={label} href={paths[i]} className={tone} style={{ flexGrow: Math.max(count, counts.total * .06) }}><strong>{count}</strong><span>{label}</span></a>)}</div>
  </section>
}

/** Who is fixing what, and who the next report will go to. */
export function Workload() {
  const { data } = useWorkspace()
  const people = assistants.map(person => ({ ...person, open: data.tickets.filter(ticket => ticket.assigned === person.name && isOpen(ticket)) }))
  const least = Math.min(...people.map(person => person.open.length))
  // On a tie, the lab's own assistant gets the report, so nobody is next until one arrives.
  const tied = people.filter(person => person.open.length === least).length > 1
  return <section className="panel">
    <PanelHead title="Who’s fixing what" description="New reports go to whoever has the fewest open issues" />
    <ul className="workload">{people.map(({ name, open }) => <li key={name}>
      <Avatar name={name} />
      <div><strong>{name}</strong><span>{open.length ? `${open.length} open` : 'Nothing open'}{open.length === least && <b>{tied ? 'Tied for next' : 'Next in line'}</b>}</span></div>
      <div className="workload-jobs">{open.map(ticket => <a key={ticket.id} href={ticketUrl(ticket.id)} className={ticket.status === 'In Progress' ? 'blue' : 'amber'} title={`${ticket.id}: ${ticket.issue}, ${ticket.status}`} aria-label={`${ticket.id}: ${ticket.issue}, ${ticket.status}`}>{Number(ticket.pc.slice(-3))}</a>)}</div>
    </li>)}</ul>
  </section>
}

type Column = 'start' | 'working' | 'fixed'

/** The assistant's repair board. Drag a card, or use its button. */
export function RepairBoard() {
  const { data, session, user, save, notify } = useWorkspace()
  const [dragged, setDragged] = useState('')
  const [over, setOver] = useState<Column | ''>('')
  const mine = visibleTickets(data, session)
  const columns: { key: Column; title: string; empty: string; tickets: Ticket[] }[] = [
    { key: 'start', title: 'To start', empty: 'New reports land here automatically.', tickets: mine.filter(ticket => isOpen(ticket) && ticket.status !== 'In Progress') },
    { key: 'working', title: 'Working on', empty: 'Drag a card here to start work on it.', tickets: mine.filter(ticket => ticket.status === 'In Progress') },
    { key: 'fixed', title: 'Fixed', empty: 'Finished repairs show up here.', tickets: mine.filter(ticket => !isOpen(ticket)).slice(0, 3) },
  ]
  function move(ticket: Ticket, to: Column) {
    // Finishing needs a resolution note, which is written on the complaint itself.
    if (to === 'fixed' && isOpen(ticket)) { go(ticketUrl(ticket.id)); notify('Add a resolution note, then select Mark resolved.'); return }
    if (to === 'working' && ticket.status !== 'In Progress' && isOpen(ticket) && save(changeTicket(data, ticket, { status: 'In Progress' }, user))) notify(`Work started on ${ticket.id}.`)
    if (to === 'start' && ticket.status === 'In Progress' && save(changeTicket(data, ticket, { status: 'Acknowledged' }, user))) notify(`${ticket.id} moved back to To start.`)
  }
  const drop = (event: DragEvent, to: Column) => {
    event.preventDefault()
    const ticket = mine.find(item => item.id === dragged)
    setDragged(''); setOver('')
    if (ticket) move(ticket, to)
  }
  return <section className="board" aria-label="Your repairs">{columns.map(({ key, title, empty, tickets }) =>
    <div key={key} className={`board-column ${over === key ? 'board-over' : ''}`} onDragOver={event => { if (dragged) { event.preventDefault(); setOver(key) } }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setOver('') }} onDrop={event => drop(event, key)}>
      <h2>{title} <span>{key === 'fixed' ? mine.filter(ticket => !isOpen(ticket)).length : tickets.length}</span></h2>
      {tickets.map(ticket => <article key={ticket.id} className={`board-card ${dragged === ticket.id ? 'board-lifted' : ''}`} draggable={isOpen(ticket)}
        onDragStart={event => { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', ticket.id); setDragged(ticket.id) }} onDragEnd={() => { setDragged(''); setOver('') }}>
        <a className="board-title" href={ticketUrl(ticket.id)}>{ticket.issue}</a>
        <p>{ticket.pc}, reported {dateLabel(ticket.created)}</p>
        <div className="board-foot"><Badge value={isOpen(ticket) ? ticket.priority : 'Resolved'} />
          <a className="icon-button" href={mapUrl(ticket.pc)} aria-label={`Show ${ticket.pc} on the map`} title="Show on the map"><MapPin size={17} /></a>
          {key === 'start' && <button type="button" className="button primary compact" onClick={() => move(ticket, 'working')}><Wrench size={15} /> Start work</button>}
          {key === 'working' && <button type="button" className="button outline compact" onClick={() => move(ticket, 'fixed')}><Check size={15} /> Finish</button>}
        </div>
      </article>)}
      {!tickets.length && <p className="board-empty">{empty}</p>}
    </div>)}</section>
}

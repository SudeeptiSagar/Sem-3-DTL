import { useState, type FormEvent } from 'react'
import { Check, ClipboardList, Headset, Monitor, Wrench } from 'lucide-react'
import { dateTime, priorities, staff, statuses, studentById, time, type Priority, type Status, type Ticket } from './data'
import { Avatar, Badge, Modal, PageHead, PanelHead } from './ui'
import { pcUrl, statusCopy, useWorkspace } from './workspace'

function Timeline({ ticket }: { ticket: Ticket }) {
  const stage = statuses.indexOf(ticket.status)
  return <section className="panel">
    <PanelHead title="Repair timeline" description="From first report to final repair" />
    <ol className="timeline">{statuses.map((status, index) => {
      const event = ticket.events.findLast(event => event.status === status)
      return <li key={status} className={index === stage ? 'current' : index < stage ? 'complete' : ''} aria-current={index === stage ? 'step' : undefined}>
        <span className="timeline-dot">{index <= stage ? <Check size={15} /> : index + 1}</span>
        <span><strong>{status}</strong><small>{index <= stage ? (event ? `${dateTime(event.at)} · ${event.by}` : 'Reached during a later update') : 'Awaiting update'}</small></span>
      </li>
    })}</ol>
  </section>
}

function Management({ ticket }: { ticket: Ticket }) {
  const { data, save, notify } = useWorkspace()
  const [assigned, setAssigned] = useState(ticket.assigned)
  const [priority, setPriority] = useState(ticket.priority)
  const [status, setStatus] = useState(ticket.status)
  const [resolution, setResolution] = useState(ticket.resolution)
  const [note, setNote] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  const actors = [...new Set([data.settings.admin, ...staff, ...(ticket.assigned ? [ticket.assigned] : [])])]
  const replace = (updated: Ticket) => save({ ...data, tickets: data.tickets.map(item => item.id === ticket.id ? updated : item) })

  function update(nextStatus: Status) {
    if (statuses.indexOf(nextStatus) >= statuses.indexOf('Assigned') && !assigned) {
      setError('Choose a lab assistant before moving this complaint to that status.')
      return
    }
    if (nextStatus === 'Resolved' && !resolution.trim()) {
      setError('Add a resolution note so the student can see what was fixed.')
      return
    }
    setError('')
    if (nextStatus === 'Resolved' && ticket.status !== 'Resolved' && !confirm) {
      setConfirm(true)
      return
    }
    const events = [...ticket.events]
    const at = time()
    if (assigned && assigned !== ticket.assigned && statuses.indexOf(nextStatus) > 2 && statuses.indexOf(ticket.status) < 2) {
      events.push({ status: 'Assigned', at, by: data.settings.admin })
    }
    if (nextStatus !== ticket.status) events.push({ status: nextStatus, at, by: data.settings.admin })
    if (replace({ ...ticket, priority, assigned, status: nextStatus, resolution: resolution.trim(), events })) {
      setStatus(nextStatus)
      setConfirm(false)
      notify(nextStatus === 'Resolved' && ticket.status !== nextStatus ? `${ticket.id} marked resolved.` : `${ticket.id} updated.`)
    }
  }

  function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!note.trim()) return
    if (replace({ ...ticket, notes: [...ticket.notes, { at: time(), text: note.trim(), by: data.settings.admin }] })) {
      setNote(''); notify('Internal note added.')
    }
  }
  return <>
    <form className="panel" onSubmit={event => { event.preventDefault(); update(status) }}>
      <PanelHead title="Manage complaint" description="Status changes are visible to the student." />
      <div className="form-content">
        <label>Assigned lab assistant<select value={assigned} onChange={event => {
          const value = event.target.value
          setAssigned(value); setError('')
          if (value && statuses.indexOf(status) < 2) setStatus('Assigned')
          if (!value && statuses.indexOf(status) >= 2) setStatus('Acknowledged')
        }}><option value="">Unassigned</option>{actors.map(person => <option key={person}>{person}</option>)}</select></label>
        <div className="form-grid"><label>Status<select aria-label="Status" value={status} onChange={event => { setStatus(event.target.value as Status); setError('') }}>{statuses.map(value => <option key={value}>{value}</option>)}</select></label>
          <label>Priority<select aria-label="Priority" value={priority} onChange={event => setPriority(event.target.value as Priority)}>{priorities.map(value => <option key={value}>{value}</option>)}</select></label></div>
        <label>Resolution notes<textarea rows={3} maxLength={1000} placeholder="Describe the repair for the student." value={resolution} onChange={event => { setResolution(event.target.value); setError('') }} /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
      <div className="form-footer spread"><button type="submit" className="button primary">Save changes</button>{ticket.status !== 'Resolved' && <button className="button outline" type="button" onClick={() => update('Resolved')}><Check size={16} /> Mark resolved</button>}</div>
    </form>
    <form className="panel" onSubmit={addNote}>
      <PanelHead title="Internal notes" description="Visible to lab staff only." />
      <div className="form-content">
        {ticket.notes.map((item, index) => <div className="note" key={index}><strong>{item.by}</strong><span>{dateTime(item.at)}</span><p>{item.text}</p></div>)}
        <label>New internal note<textarea required rows={3} maxLength={1000} placeholder="Record a diagnosis or handoff." value={note} onChange={event => setNote(event.target.value)} /></label>
        <button className="button outline fit" type="submit">Add note</button>
      </div>
    </form>
    {confirm && <Modal title={`Resolve ${ticket.id}?`} close={() => setConfirm(false)}>
      <p className="dialog-copy">The complaint will be marked as resolved and the student will see your resolution notes.</p>
      <div className="dialog-actions"><button type="button" className="button outline" onClick={() => setConfirm(false)}>Cancel</button><button type="button" className="button primary" onClick={() => update('Resolved')}>Confirm resolution</button></div>
    </Modal>}
  </>
}

export function TicketDetail({ ticket }: { ticket: Ticket }) {
  const { data, session } = useWorkspace()
  const admin = session.role === 'staff'
  const student = studentById(ticket.student)
  const pc = data.computers.find(item => item.id === ticket.pc)
  return <>
    <a className="back-link" href="#/complaints">← {admin ? 'All complaints' : 'My complaints'}</a>
    <PageHead title={ticket.id} description={ticket.issue} actions={<><Badge value={ticket.status} /><Badge value={ticket.priority} /></>} />
    <div className="detail-grid">
      <div className="content-stack">
        <section className="panel">
          <PanelHead title="Complaint details" actions={<span className="stat-icon green"><ClipboardList size={18} /></span>} />
          <div className="form-content">
            <dl className="meta-grid"><div><dt>Computer</dt><dd>{admin ? <a className="data-link mono" href={pcUrl(ticket.pc)}>{ticket.pc}</a> : <span className="mono">{ticket.pc}</span>}</dd></div>
              <div><dt>Category</dt><dd>{ticket.category}</dd></div><div><dt>Reported</dt><dd>{dateTime(ticket.created)}</dd></div>
              <div><dt>Assigned to</dt><dd>{ticket.assigned || 'Awaiting assignment'}</dd></div></dl>
            <div className="detail-description"><h3>Reported issue</h3><p>{ticket.description}</p></div>
            {ticket.attachment && <div className="detail-description"><h3>Attached image</h3><figure className="detail-image"><img src={ticket.attachment.url} alt="Image provided with the complaint" /><figcaption>{ticket.attachment.name}</figcaption></figure></div>}
          </div>
        </section>
        {ticket.status === 'Resolved' && ticket.resolution && <section className="panel resolution"><span className="stat-icon green"><Check size={19} /></span><div><h2>Resolution notes</h2><p>{ticket.resolution}</p></div></section>}
        {admin && <Management key={ticket.id} ticket={ticket} />}
        <section className="panel"><PanelHead title="Status history" description="Recorded updates to this complaint" />
          <div className="history-list">{[...ticket.events].reverse().map((event, i) => <div className="history-row" key={i}><Badge value={event.status} /><div><strong>{statusCopy[event.status]}</strong><span>{event.by} · {dateTime(event.at)}</span></div></div>)}</div>
        </section>
      </div>
      <aside className="dashboard-rail">
        <Timeline ticket={ticket} />
        {admin && <section className="panel padded help-card"><h2>Reported by</h2><div className="person-row"><Avatar name={student.name} /><div><strong>{student.name}</strong><small>{student.id}</small></div></div><p>{student.email}</p></section>}
        {pc && <section className="panel padded help-card"><span className="stat-icon blue"><Monitor size={19} /></span><h2>{pc.id}</h2><p>{pc.name}<br />{pc.lab} · {pc.seat}</p>{admin && <a className="text-link" href={pcUrl(pc.id)}>View computer history</a>}</section>}
        {!admin && <section className="panel support-panel"><span className="stat-icon green">{ticket.status === 'Resolved' ? <Check size={18} /> : ticket.assigned ? <Wrench size={18} /> : <Headset size={18} />}</span><div><h3>Lab support</h3><p>{ticket.assigned ? `${ticket.assigned} is the assistant assigned to this report.` : 'The lab team will review and assign your complaint.'}</p></div></section>}
      </aside>
    </div>
  </>
}

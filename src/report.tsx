import { useState, type ChangeEvent, type FormEvent } from 'react'
import { CheckCircle2, CircleHelp, ImagePlus, Monitor, QrCode, ScanLine, X } from 'lucide-react'
import { autoAssign, autoAssigner, categories, issueOptions, priorities, time, type Category, type Computer, type Priority, type Ticket } from './data'
import { demoLabelIds } from './qr'
import { QRMark, Scanner } from './scanner'
import { IconButton, Modal, PageHead, PanelHead } from './ui'
import { go, ticketUrl, useWorkspace } from './workspace'

type Location = { lab: string; computer: string }

function WorkstationPicker({ computers, location, change, required = false }: {
  computers: Computer[]; location: Location; change: (location: Location) => void; required?: boolean
}) {
  const labs = [...new Set(computers.map(computer => computer.lab))]
  return <div className="form-grid">
    <label>Lab<select aria-label="Lab" required={required} value={location.lab} onChange={event => change({ lab: event.target.value, computer: '' })}>
      <option value="">Select a lab</option>{labs.map(lab => <option key={lab}>{lab}</option>)}
    </select></label>
    <label>Computer ID<select aria-label="Computer ID" required={required} disabled={!location.lab} value={location.computer}
      onChange={event => change({ ...location, computer: event.target.value })}>
      <option value="">{location.lab ? 'Select a computer' : 'Choose a lab first'}</option>
      {computers.filter(computer => computer.lab === location.lab).map(computer => <option key={computer.id}>{computer.id}</option>)}
    </select></label>
  </div>
}

async function readImage(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type) || file.size > 8 * 1024 * 1024) {
    throw new Error('Choose a JPG, PNG, WebP or GIF image under 8 MB.')
  }
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Image preview is unavailable.')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return { name: file.name, url: canvas.toDataURL('image/webp', .72) }
  } finally {
    bitmap.close()
  }
}

export function Report({ scanInitially, initialPc }: { scanInitially: boolean; initialPc: string }) {
  const { data, session, user, save } = useWorkspace()
  const [location, setLocation] = useState<Location>(() => {
    const pc = data.computers.find(item => item.id === initialPc)
    return { lab: pc?.lab ?? '', computer: pc?.id ?? '' }
  })
  const [category, setCategory] = useState<Category | ''>('')
  const [issue, setIssue] = useState('')
  const [priority, setPriority] = useState<Priority>('Medium')
  const [description, setDescription] = useState('')
  const [attachment, setAttachment] = useState<Ticket['attachment']>()
  const [reading, setReading] = useState(false)
  const [fileError, setFileError] = useState('')
  const [error, setError] = useState('')
  const [scan, setScan] = useState(scanInitially)
  const [scanned, setScanned] = useState(false)
  const [created, setCreated] = useState('')
  const submitted = data.tickets.find(ticket => ticket.id === created)
  const sample = data.computers.find(computer => computer.id === demoLabelIds[0])

  async function attach(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setReading(true); setFileError('')
    try { setAttachment(await readImage(file)) }
    catch (error) { setFileError(error instanceof Error && error.name === 'Error' ? error.message : 'The image could not be opened.') }
    finally { setReading(false) }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!data.computers.some(item => item.id === location.computer && item.lab === location.lab)) {
      setError('Choose a lab and one of its workstations, or use Scan QR.')
      return
    }
    if (!category || !issue || description.trim().length < 10) {
      setError('Select a category and specific issue, then describe the problem in at least 10 characters.')
      return
    }
    const id = `FT-${Math.max(1000, ...data.tickets.map(ticket => Number(ticket.id.slice(3)))) + 1}`
    const at = time()
    const assigned = autoAssign(data.tickets, location.lab)
    const ticket: Ticket = {
      id, student: session.student, pc: location.computer, category, issue, description: description.trim(),
      priority, status: 'Assigned', assigned, created: at, attachment, resolution: '', notes: [],
      events: [{ status: 'Submitted', at, by: user }, { status: 'Assigned', at, by: autoAssigner, to: assigned }],
    }
    if (save({ ...data, tickets: [ticket, ...data.tickets] })) setCreated(id)
  }
  const closeScan = () => { setScan(false); if (scanInitially) window.history.replaceState(null, '', '#/report') }
  const openCreated = () => go(ticketUrl(created))
  return <>
    <PageHead title="Report an issue" description="Tell the lab team what happened and which computer needs attention." />
    <div className="detail-grid">
      <form className="panel issue-form" onSubmit={submit}>
        <PanelHead title="Workstation and issue" description="Fields are required unless marked optional." />
        <div className="form-content">
          <div className="report-location">
            <WorkstationPicker computers={data.computers} location={location} change={next => {
              setLocation(next); setScanned(false); setError('')
            }} required />
            <button type="button" className="button outline" onClick={() => setScan(true)}><ScanLine size={17} /> Scan QR</button>
          </div>
          {scanned && <div className="scan-result" role="status"><CheckCircle2 size={19} /><span>Workstation identified <strong>{location.lab} · {location.computer}</strong></span></div>}
          <div className="form-grid">
            <label>Issue category<select required value={category} onChange={event => { setCategory(event.target.value as Category); setIssue(''); setError('') }}>
              <option value="">Select a category</option>{categories.map(value => <option key={value}>{value}</option>)}</select></label>
            <label>Specific issue<select required disabled={!category} value={issue} onChange={event => { setIssue(event.target.value); setError('') }}>
              <option value="">Select an issue</option>{category && issueOptions[category].map(value => <option key={value}>{value}</option>)}</select></label>
          </div>
          <label>Issue description<textarea required minLength={10} maxLength={1000} rows={5} value={description} placeholder="What happened, and what were you trying to do?" onChange={event => { setDescription(event.target.value); setError('') }} /><small className="field-hint end">{description.length} / 1000 characters</small></label>
          <label>Priority<select aria-label="Priority" value={priority} onChange={event => setPriority(event.target.value as Priority)}>{priorities.map(value => <option key={value}>{value}</option>)}</select></label>
          <div><span className="field-label">Image attachment <span className="muted">(optional)</span></span>
            {attachment ? <div className="attachment-preview"><img src={attachment.url} alt="Attached issue preview" /><span>{attachment.name}</span><IconButton icon={X} label="Remove attachment" onClick={() => setAttachment(undefined)} /></div>
              : <label className="upload-box"><ImagePlus size={22} /><span><strong>{reading ? 'Preparing image…' : 'Choose an image'}</strong><small>JPG, PNG, WebP or GIF up to 8 MB</small></span><input aria-label="Choose an image" disabled={reading} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={attach} /></label>}
            {fileError && <p className="form-error" role="alert">{fileError}</p>}
          </div>
          {error && <p role="alert" className="form-error">{error}</p>}
        </div>
        <div className="form-footer"><a className="button outline" href="#/overview">Cancel</a><button className="button primary" type="submit" disabled={reading}>Submit complaint</button></div>
      </form>
      <aside className="dashboard-rail">
        <section className="panel padded help-card"><span className="stat-icon green"><Monitor size={21} /></span><h2>Find the workstation label</h2><p>Check the monitor or tower for the QR label or computer ID.</p>{sample && <div className="sample-id"><QRMark computer={sample} /><div><strong className="mono">{sample.id}</strong><small>{sample.lab} · Demo label</small></div></div>}</section>
        <section className="panel padded help-card"><span className="stat-icon blue"><CircleHelp size={20} /></span><h2>What happens next?</h2><p>A lab assistant is assigned automatically and the teacher is notified. Follow the repair under My complaints.</p><a className="text-link" href="#/complaints">Open my complaints</a></section>
      </aside>
    </div>
    {scan && <Scanner computers={data.computers} select={computer => {
      setLocation({ lab: computer.lab, computer: computer.id }); setScanned(true); setError(''); closeScan()
    }} close={closeScan} />}
    {created && <Modal title="Complaint submitted" close={openCreated}>
      <div className="success-icon"><CheckCircle2 size={36} /></div>
      <p className="dialog-copy"><strong>{submitted?.assigned}</strong> has been assigned to fix <strong>{submitted?.pc}</strong>, and the teacher has been notified.</p>
      <div className="success-id"><span>Complaint ID</span><strong>{created}</strong></div>
      <div className="dialog-actions"><button className="button primary" onClick={openCreated}>View submitted complaint</button></div>
    </Modal>}
  </>
}

import { useState, type FormEvent } from 'react'
import { CalendarDays, MapPin, Monitor, Search, Wrench } from 'lucide-react'
import { conditions, dateLabel, time, type Computer, type Condition } from './data'
import { QRMark } from './scanner'
import { TicketTable } from './tickets'
import { Badge, Empty, PageHead, PanelHead, RowLink, Stat } from './ui'
import { pcUrl, useWorkspace } from './workspace'

const available = (condition: Condition) => condition === 'Working' ? 'Available' : 'Unavailable'

export function Inventory({ reportedOnly }: { reportedOnly: boolean }) {
  const { data } = useWorkspace()
  const [search, setSearch] = useState('')
  const [condition, setCondition] = useState('')
  const [lab, setLab] = useState('')
  const labs = [...new Set(data.computers.map(pc => pc.lab))]
  const results = data.computers.filter(pc => (!condition || pc.condition === condition) && (!lab || pc.lab === lab)
    && [pc.id, pc.lab, pc.name, pc.seat].some(value => value.toLowerCase().includes(search.trim().toLowerCase()))
    && (!reportedOnly || data.tickets.some(ticket => ticket.pc === pc.id && ticket.status !== 'Resolved')))
  return <>
    <PageHead title={reportedOnly ? 'Computers with open issues' : 'Computer inventory'} description="View workstation availability, repair records, and complaint history."
      actions={reportedOnly && <a className="button outline" href="#/inventory">All computers</a>} />
    <div className="three-grid inventory-stats">
      <Stat icon={Monitor} label="Workstations" value={data.computers.length} hint={`Across ${labs.length} computer labs`} />
      <Stat icon={MapPin} label="Available" value={data.computers.filter(pc => pc.condition === 'Working').length} hint="Ready for use" />
      <Stat icon={Wrench} label="Unavailable" value={data.computers.filter(pc => pc.condition !== 'Working').length} hint="Faulty or under maintenance" tone="amber" />
    </div>
    <section className="panel">
      <div className="filter-bar"><label className="search-field"><Search size={18} /><input aria-label="Search computers" placeholder="Search by computer, lab, or device…" value={search} onChange={event => setSearch(event.target.value)} /></label>
        <div className="filter-controls"><select aria-label="Filter by computer condition" value={condition} onChange={event => setCondition(event.target.value)}><option value="">All conditions</option>{conditions.map(value => <option key={value}>{value}</option>)}</select>
          <select aria-label="Filter by laboratory" value={lab} onChange={event => setLab(event.target.value)}><option value="">All labs</option>{labs.map(value => <option key={value}>{value}</option>)}</select></div>
      </div>
      {results.length ? <div className="table-wrap"><table className="responsive-table">
        <thead><tr>{['Computer', 'Lab', 'Device', 'Availability', 'Condition', 'Complaints', 'Last maintenance', 'Details'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{results.map(pc => <tr key={pc.id}>
          <td data-label="Computer"><a className="data-link mono" href={pcUrl(pc.id)}>{pc.id}</a></td>
          <td data-label="Lab">{pc.lab}</td><td data-label="Device">{pc.name}</td><td data-label="Availability"><Badge value={available(pc.condition)} /></td>
          <td data-label="Condition"><Badge value={pc.condition} /></td><td data-label="Complaints">{data.tickets.filter(ticket => ticket.pc === pc.id).length}</td>
          <td data-label="Last maintenance">{pc.service.length ? dateLabel(pc.service[0].at, true) : '—'}</td>
          <td data-label="Details"><RowLink to={pcUrl(pc.id)} label={`View computer ${pc.id}`} /></td>
        </tr>)}</tbody>
      </table></div> : <Empty title="No matching workstations" description="Try another search or condition." action={<button className="button outline" onClick={() => { setSearch(''); setCondition(''); setLab('') }}>Reset filters</button>} />}
      <div className="pagination"><span>{results.length} {results.length === 1 ? 'workstation' : 'workstations'}</span></div>
    </section>
  </>
}

export function ComputerDetail({ pc }: { pc: Computer }) {
  const { data, save, notify } = useWorkspace()
  const [condition, setCondition] = useState(pc.condition)
  const [service, setService] = useState('')
  const tickets = data.tickets.filter(ticket => ticket.pc === pc.id)

  function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const record = service.trim()
    const history = record ? [{ at: time(), text: record }, ...pc.service] : pc.service
    if (save({ ...data, computers: data.computers.map(item => item.id === pc.id ? { ...pc, condition, service: history } : item) })) {
      setService(''); notify(`${pc.id} updated.`)
    }
  }
  return <>
    <a className="back-link" href="#/inventory">← Computer inventory</a>
    <PageHead title={pc.id} description={`${pc.name} · ${pc.lab}`} actions={<><Badge value={available(pc.condition)} /><Badge value={pc.condition} /></>} />
    <div className="detail-grid">
      <div className="content-stack">
        <section className="panel"><PanelHead title="Computer information" /><div className="form-content"><dl className="meta-grid">
          <div><dt>Device name</dt><dd>{pc.name}</dd></div>
          <div><dt>Lab location</dt><dd>{pc.lab}</dd></div>
          <div><dt>Physical location</dt><dd>{pc.seat}</dd></div>
          <div><dt>Current availability</dt><dd>{available(pc.condition)}</dd></div>
        </dl></div></section>
        <section className="panel"><PanelHead title="Complaint history" description={`${tickets.length} recorded reports for this workstation`} /><TicketTable tickets={tickets} variant="history" /></section>
        <section className="panel"><PanelHead title="Maintenance history" />
          <div className="history-list">{pc.service.map((item, i) => <div className="history-row" key={i}><span className="event-icon blue"><CalendarDays size={17} /></span><div><strong>{item.text}</strong><span>{dateLabel(item.at, true)}</span></div></div>)}</div></section>
      </div>
      <aside className="dashboard-rail">
        <form className="panel" onSubmit={update}><PanelHead title="Manage workstation" />
          <div className="form-content"><label>Current condition<select value={condition} onChange={event => setCondition(event.target.value as Condition)}>{conditions.map(value => <option key={value}>{value}</option>)}</select></label>
            <label>Maintenance entry <span className="muted">(optional)</span><textarea rows={3} maxLength={500} value={service} onChange={event => setService(event.target.value)} placeholder="Describe the work completed." /></label>
            <button className="button primary fit">Save workstation</button></div>
        </form>
        <section className="panel padded help-card"><h2>Workstation identifier</h2><p>Scan this label from the student report form.</p><div className="sample-id"><QRMark computer={pc} /><div><strong className="mono">{pc.id}</strong><small>{pc.lab}</small></div></div></section>
      </aside>
    </div>
  </>
}

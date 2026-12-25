import { useState, type CSSProperties } from 'react'
import { ChartNoAxesColumnIncreasing, CheckCircle2, Clock3, Layers3 } from 'lucide-react'
import { categories, dayKey, statusGroup, ticketCounts, type Ticket } from './data'
import { Empty, PageHead, PanelHead, Stat } from './ui'
import { pcUrl, useWorkspace } from './workspace'

const chartColors = ['#a9d64e', '#799d56', '#5e8ab8', '#b99ce5', '#e9b56a']

export function Trend({ tickets }: { tickets: Ticket[] }) {
  const [active, setActive] = useState<number | null>(null)
  const date = new Date()
  const months = Array.from({ length: 6 }, (_, index) => {
    const month = new Date(date.getFullYear(), date.getMonth() - (5 - index), 15)
    const key = dayKey(month.toISOString()).slice(0, 7)
    return { label: month.toLocaleDateString('en', { month: 'short' }), value: tickets.filter(item => dayKey(item.created).startsWith(key)).length }
  })
  const max = Math.max(4, Math.ceil(Math.max(...months.map(item => item.value)) / 4) * 4)
  return <section className="panel chart-panel">
    <PanelHead title="Complaints over time" description="Reports received each month" actions={<span className="quiet-chip">Last 6 months</span>} />
    <div className="bar-chart">
      <div className="chart-axis" aria-hidden="true">{[max, max * .75, max * .5, max * .25, 0].map(value => <span key={value}>{value}</span>)}</div>
      <div className="chart-plot">
        <div className="grid-lines" aria-hidden="true">{[0, 1, 2, 3, 4].map(item => <i key={item} />)}</div>
        {months.map(({ label, value }, i) => <div className="bar-month" key={label}>
          <div className="bar-slot"><button className={`chart-bar ${i === (active ?? 5) ? 'chosen' : ''}`} style={{ '--bar': `${value / max * 100}%` } as CSSProperties}
            type="button" aria-label={`${label}, ${value} complaints`} aria-pressed={i === active} onClick={() => setActive(i)}>
            <span>{value}</span></button></div>
          <span>{label}</span>
        </div>)}
      </div>
    </div>
    <div className="chart-caption"><i />{active === null ? 'Reported complaints' : `${months[active].label} · ${months[active].value} reported complaints`}</div>
  </section>
}

export function Distribution({ tickets, by = 'category' }: { tickets: Ticket[]; by?: 'category' | 'status' }) {
  const labels = by === 'category' ? categories : ['Pending', 'In Progress', 'Resolved']
  const colors = by === 'category' ? chartColors : [chartColors[4], chartColors[2], chartColors[0]]
  const [selected, setSelected] = useState('')
  let offset = 0
  const items = labels.map((label, i) => ({
    label, color: colors[i],
    count: tickets.filter(item => (by === 'category' ? item.category : statusGroup(item.status)) === label).length,
  }))
  const segments = items.map(({ color, count }) => {
    const start = offset
    offset += count / (tickets.length || 1) * 100
    return `${color} ${start}% ${offset}%`
  })
  const highlight = items.find(item => item.label === selected)
  return <section className="panel chart-panel">
    <PanelHead title={by === 'category' ? 'Issues by category' : 'Complaint status'} description={by === 'category' ? 'What students are reporting' : 'Progress across all reported issues'} />
    <div className="donut-content">
      <div className="donut" style={{ background: tickets.length ? `conic-gradient(${segments.join(',')})` : 'var(--surface-muted)' }}>
        <div><strong>{highlight?.count ?? tickets.length}</strong><span>{highlight?.label ?? 'Complaints'}</span></div>
      </div>
      <div className="chart-legend">{items.map(({ label, color, count }) => <button key={label} type="button" aria-pressed={label === selected} onClick={() => setSelected(label === selected ? '' : label)}>
        <i style={{ background: color }} /><span>{label}</span><strong>{count}</strong>
      </button>)}</div>
    </div>
  </section>
}

export function Ranking({ tickets, machines = false }: { tickets: Ticket[]; machines?: boolean }) {
  const counts = new Map<string, number>()
  tickets.forEach(ticket => { const key = machines ? ticket.pc : ticket.issue; counts.set(key, (counts.get(key) ?? 0) + 1) })
  const items = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5)
  return <section className="panel padded ranking">
    <PanelHead title={machines ? 'Most reported computers' : 'Most common issues'} description={machines ? 'Workstations with the most reports' : 'Recurring problems worth investigating'} />
    {!items.length && <Empty title="No data yet" description="Reports will appear as they come in." />}
    {items.map(([label, count]) => <div className="rank-row" key={label}>
      <div>{machines ? <a className="data-link mono" href={pcUrl(label)}>{label}</a> : <span>{label}</span>}<strong>{count}</strong></div>
      <div className="rank-track"><i style={{ width: `${count / items[0][1] * 100}%` }} /></div>
    </div>)}
  </section>
}

export function Analytics() {
  const { data } = useWorkspace()
  const { tickets } = data
  const counts = ticketCounts(tickets)
  const durations = tickets.filter(ticket => ticket.status === 'Resolved').flatMap(ticket => {
    const resolved = ticket.events.findLast(event => event.status === 'Resolved')
    return resolved ? [(Date.parse(resolved.at) - Date.parse(ticket.created)) / 3600000] : []
  })
  const hours = durations.length ? durations.reduce((total, value) => total + value, 0) / durations.length : null
  return <>
    <PageHead title="Analytics" description="Understand how issues are reported and resolved across the labs." />
    <div className="stat-grid">
      <Stat label="Total complaints" value={counts.total} hint="All reports in this workspace" icon={Layers3} />
      <Stat label="Resolved complaints" value={counts.resolved} hint="Repairs marked complete" icon={CheckCircle2} tone="green" />
      <Stat label="Avg. resolution time" value={hours === null ? '—' : `${hours.toFixed(1)} h`} hint="Calculated from demo timestamps" icon={Clock3} tone="amber" />
      <Stat label="Resolution rate" value={`${counts.total ? Math.round(counts.resolved / counts.total * 100) : 0}%`} hint="Resolved share of all reports" icon={ChartNoAxesColumnIncreasing} tone="blue" />
    </div>
    <div className="two-grid chart-grid"><Trend tickets={tickets} /><Distribution tickets={tickets} /></div>
    <div className="two-grid"><Ranking tickets={tickets} /><Ranking machines tickets={tickets} /></div>
    <Distribution tickets={tickets} by="status" />
  </>
}

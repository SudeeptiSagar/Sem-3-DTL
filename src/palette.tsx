import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { ClipboardList, LogOut, Monitor, Moon, Search, Sun, type LucideIcon } from 'lucide-react'
import { conditionOf } from './data'
import { Empty, Modal } from './ui'
import { go, mapUrl, ticketUrl, useWorkspace, visibleTickets } from './workspace'

type Command = { key: string; group: string; icon: LucideIcon; label: string; hint?: string; run: () => void }

/** Jump to any page, complaint or computer, or run an action, without leaving the keyboard. */
export function Palette({ pages, switchTheme, close }: { pages: { label: string; path: string; icon: LucideIcon }[]; switchTheme: () => void; close: () => void }) {
  const { data, session, logout } = useWorkspace()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  // The dialog focuses its first button as it opens, so take focus back once it has.
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [])
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const matches = (...fields: string[]) => { const text = fields.join(' ').toLowerCase(); return words.every(word => text.includes(word)) }
  const light = data.settings.theme === 'light'
  const commands: Command[] = [
    ...pages.map(({ label, path, icon }) => ({ key: path, group: 'Pages', icon, label, run: () => go(`#/${path}`) })).filter(item => matches(item.label)),
    ...(words.length ? visibleTickets(data, session).filter(ticket => matches(ticket.id, ticket.pc, ticket.issue, ticket.status)).slice(0, 5)
      .map(ticket => ({ key: ticket.id, group: 'Complaints', icon: ClipboardList, label: `${ticket.id} ${ticket.issue}`, hint: ticket.status, run: () => go(ticketUrl(ticket.id)) })) : []),
    ...(words.length ? data.computers.filter(pc => matches(pc.id, pc.name, pc.lab, conditionOf(pc, data.tickets))).slice(0, 6)
      .map(pc => ({ key: pc.id, group: 'Fly to a computer', icon: Monitor, label: pc.id, hint: `${pc.lab}, ${conditionOf(pc, data.tickets).toLowerCase()}`, run: () => go(mapUrl(pc.id)) })) : []),
    ...[
      { key: 'theme', group: 'Actions', icon: light ? Moon : Sun, label: light ? 'Switch to dark mode' : 'Switch to light mode', run: switchTheme },
      { key: 'logout', group: 'Actions', icon: LogOut, label: 'Sign out', run: logout },
    ].filter(item => matches(item.label)),
  ]
  const current = Math.min(active, commands.length - 1)
  const run = (command?: Command) => { if (command) { close(); command.run() } }
  function key(event: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (step && commands.length) {
      event.preventDefault()
      const next = (current + step + commands.length) % commands.length
      setActive(next)
      document.getElementById(`command-${next}`)?.scrollIntoView({ block: 'nearest' })
    }
    if (event.key === 'Enter') { event.preventDefault(); run(commands[current]) }
  }
  return <Modal title="Go anywhere" close={close}>
    <label className="search-field global-search"><Search size={20} /><input ref={input} role="combobox" aria-expanded="true" aria-controls="command-list" aria-activedescendant={commands.length ? `command-${current}` : undefined}
      aria-label="Search pages, complaints and computers" placeholder="Try “23”, “keyboard” or “not working”" value={query} onChange={event => { setQuery(event.target.value); setActive(0) }} onKeyDown={key} /></label>
    <div className="search-results" id="command-list" role="listbox" aria-label="Results">{commands.map((command, i) => <div key={command.group + command.key} role="presentation">
      {command.group !== commands[i - 1]?.group && <h3>{command.group}</h3>}
      <div id={`command-${i}`} role="option" aria-selected={i === current} className="command" onPointerMove={() => setActive(i)} onClick={() => run(command)}>
        <command.icon size={18} /><strong>{command.label}</strong>{command.hint && <span>{command.hint}</span>}</div>
    </div>)}</div>
    {!commands.length && <Empty title="Nothing matches" description="Try a computer number, a complaint ID or a page name." />}
  </Modal>
}

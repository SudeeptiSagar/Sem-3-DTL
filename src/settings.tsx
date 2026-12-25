import { useState, type FormEvent } from 'react'
import { Bell, LogOut, Moon, RotateCcw, Sun, UserRound } from 'lucide-react'
import { seed } from './data'
import { Avatar, Modal, PageHead, PanelHead } from './ui'
import { go, useWorkspace } from './workspace'

export function Settings() {
  const { data, save, notify, logout } = useWorkspace()
  const [teacher, setTeacher] = useState(data.settings.teacher)
  const [lab, setLab] = useState(data.settings.lab)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!teacher.trim() || !lab.trim()) { setError('Enter your name and institution.'); return }
    if (save({ ...data, settings: { ...data.settings, teacher: teacher.trim(), lab: lab.trim() } })) notify('Workspace profile saved.')
  }
  return <>
    <PageHead title="Settings" description="Manage the lab workspace and your demo preferences." />
    <div className="two-grid">
      <form className="panel" onSubmit={saveProfile}>
        <PanelHead title="Profile and laboratory" actions={<Avatar name={data.settings.teacher} />} />
        <div className="form-content"><label>Teacher name<input required maxLength={60} value={teacher} onChange={event => { setTeacher(event.target.value); setError('') }} /></label>
          <label>Institution<input required maxLength={80} value={lab} onChange={event => { setLab(event.target.value); setError('') }} /></label>
          <div className="person-row"><UserRound size={18} /><span>Teacher · Demo account</span></div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button primary fit">Save profile</button></div>
      </form>
      <section className="panel">
        <PanelHead title="Preferences" />
        <div className="form-content">
          <div className="preference"><Bell size={19} /><div><strong>Notification alerts</strong><small>Show unread markers and pop-up alerts in every workspace.</small></div>
            <button role="switch" aria-label="Notification alerts" aria-checked={data.settings.notifications} type="button" className="switch" onClick={() => save({ ...data, settings: { ...data.settings, notifications: !data.settings.notifications } })}><span /></button></div>
          <div><span className="field-label">Color theme</span><div className="theme-control">{(['light', 'dark'] as const).map(theme => {
            const Icon = theme === 'light' ? Sun : Moon
            return <button key={theme} className="button outline" type="button" aria-pressed={theme === data.settings.theme} onClick={() => save({ ...data, settings: { ...data.settings, theme } })}><Icon size={17} /> {theme === 'light' ? 'Light' : 'Dark'}</button>
          })}</div></div>
        </div>
      </section>
    </div>
    <section className="panel padded settings-demo">
      <div><h2>Demo workspace</h2><p>Restore the original workstations, tickets, and preferences.</p></div>
      <div className="page-actions"><button type="button" className="button outline" onClick={() => setConfirm(true)}><RotateCcw size={16} /> Reset demo data</button><button type="button" className="button outline" onClick={logout}><LogOut size={17} /> Sign out</button></div>
    </section>
    {confirm && <Modal title="Reset demo data?" close={() => setConfirm(false)}>
      <p className="dialog-copy">This will remove complaints, notes, and preferences added in this browser and restore the sample workspace.</p>
      <div className="dialog-actions"><button className="button outline" onClick={() => setConfirm(false)}>Cancel</button><button className="button danger" onClick={() => {
        if (save(seed())) { setConfirm(false); notify('Demo data restored.'); go('#/overview') }
      }}>Reset workspace</button></div>
    </Modal>}
  </>
}

import { useState, type FormEvent } from 'react'
import { ArrowUpRight, Eye, EyeOff, GraduationCap, Headset, LockKeyhole, ScanLine } from 'lucide-react'
import { assistantEmail, institution, students, type Role, type Session } from './data'
import { Brand, IconButton } from './ui'

export function Login({ signIn }: { signIn: (session: Session) => void }) {
  const [role, setRole] = useState<Role>('student')
  const [identifier, setIdentifier] = useState(students[0].id)
  const [password, setPassword] = useState('fixtrack-demo')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')

  function choose(next: Role) {
    setRole(next)
    setIdentifier(next === 'student' ? students[0].id : assistantEmail)
    setError('')
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const login = identifier.trim().toLowerCase()
    if (!login || !password.trim()) {
      setError('Enter a demo ID and password to continue.')
      return
    }
    const student = students.find(item => [item.id.toLowerCase(), item.email].includes(login))
    if (role === 'student' && !student) {
      setError(`Choose a demo account or enter ${students[0].id}.`)
      return
    }
    if (role === 'staff' && login !== assistantEmail) {
      setError(`Use ${assistantEmail} for the lab assistant role.`)
      return
    }
    signIn({ role, student: student?.id ?? students[0].id })
  }

  return <main className="login">
    <section className="login-visual" aria-label="FixTrack computer lab maintenance">
      <Brand />
      <div className="login-visual-copy">
        <span className="hero-eyebrow"><ScanLine size={15} /> COMPUTER LAB MAINTENANCE</span>
        <h1>Keep the lab<br /><em>in motion.</em></h1>
        <p>Report workstation issues, follow the repair, and get back to what you came to do.</p>
      </div>
      <div className="visual-caption"><span /><span>RVCE · LAB WORKSPACE</span></div>
    </section>
    <section className="login-main">
      <div className="login-top"><Brand /><span className="demo-pill"><span /> Demo workspace</span></div>
      <div className="login-form">
        <span className="auth-icon"><LockKeyhole size={23} /></span>
        <h2>Welcome to FixTrack.</h2>
        <p>Select a role to explore the lab workspace.</p>
        <div className="role-picker" aria-label="Demo role">
          <button type="button" aria-pressed={role === 'student'} onClick={() => choose('student')}><span className="role-icon"><GraduationCap size={22} /></span><span><strong>Student</strong><small>Report and track issues</small></span></button>
          <button type="button" aria-pressed={role === 'staff'} onClick={() => choose('staff')}><span className="role-icon"><Headset size={21} /></span><span><strong>Lab assistant</strong><small>Manage lab operations</small></span></button>
        </div>
        <form onSubmit={submit}>
          <label>{role === 'student' ? 'Email or USN' : 'Email'}<input required value={identifier} onChange={event => { setIdentifier(event.target.value); setError('') }} autoComplete="off" spellCheck={false} /></label>
          <label>Demo password<span className="password-field"><input required type={visible ? 'text' : 'password'} value={password} onChange={event => { setPassword(event.target.value); setError('') }} autoComplete="off" /><IconButton icon={visible ? EyeOff : Eye} label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)} /></span></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="button primary login-submit">Enter demo workspace <ArrowUpRight size={19} /></button>
        </form>
        <p className="login-note"><LockKeyhole size={14} /> Demo credentials are prefilled. Use the sample account.</p>
      </div>
      <p className="login-footer">FixTrack <span>·</span> {institution}</p>
    </section>
  </main>
}

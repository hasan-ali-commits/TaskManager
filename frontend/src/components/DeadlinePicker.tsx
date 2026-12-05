import React, { useRef } from 'react'
import { toYMD, dueText } from './Deadlines'

function addDays(d: Date, n: number) {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

// the coming Friday (today if it is Friday)
function thisFriday(today: Date) {
  return addDays(today, (5 - today.getDay() + 7) % 7)
}

// One-click deadline: quick buttons counted from today, or pick any date.
// value is YYYY-MM-DD, or '' for no deadline.
export default function DeadlinePicker({ value, onChange, workDate }: { value: string; onChange: (ymd: string) => void; workDate?: string }) {
  const dateRef = useRef<HTMLInputElement>(null)
  const today = new Date()
  const choices = [
    { label: 'Today', ymd: toYMD(today) },
    { label: 'Tomorrow', ymd: toYMD(addDays(today, 1)) },
    { label: 'This Fri', ymd: toYMD(thisFriday(today)) },
    { label: 'Next week', ymd: toYMD(addDays(today, 7)) },
    { label: 'In 2 weeks', ymd: toYMD(addDays(today, 14)) },
  ]
  // "This Fri" can equal "Today" on a Friday: keep only the first button with each date
  const shown = choices.filter((c, i) => choices.findIndex(o => o.ymd === c.ymd) === i)
  const isQuick = shown.some(c => c.ymd === value)

  function openCalendar() {
    const el = dateRef.current
    if (!el) return
    try { (el as any).showPicker ? (el as any).showPicker() : el.focus() } catch { el.focus() }
  }

  const pretty = value ? new Date(`${value}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : ''

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }} role="group" aria-label="Deadline">
        <span className="small" style={{ marginRight: 2 }}>⏰ Deadline</span>
        <button type="button" className={`btn dl-quick ${!value ? 'active' : ''}`} aria-pressed={!value} onClick={() => onChange('')}>None</button>
        {shown.map(c => (
          <button key={c.label} type="button" className={`btn dl-quick ${value === c.ymd ? 'active' : ''}`} aria-pressed={value === c.ymd} onClick={() => onChange(c.ymd)}>
            {c.label}
          </button>
        ))}
        <button type="button" className={`btn dl-quick ${value && !isQuick ? 'active' : ''}`} onClick={openCalendar}>
          📅 {value && !isQuick ? pretty : 'Pick date'}
        </button>
        {/* hidden date box behind "Pick date": opens the browser's calendar */}
        <input
          ref={dateRef}
          type="date"
          aria-label="Pick a deadline date"
          value={value}
          onChange={e => onChange(e.target.value)}
          style={{ position: 'absolute', opacity: 0, width: 1, height: 1, pointerEvents: 'none' }}
          tabIndex={-1}
        />
      </div>
      {value && (
        <div className="small">
          ⏰ Due <strong style={{ color: '#fca5a5' }}>{pretty}</strong> ({dueText(value).replace(/^Due /, '').toLowerCase()})
          {workDate && value < workDate && <span style={{ color: '#fbbf24' }}> · heads up: this is before the task's date</span>}
        </div>
      )}
    </div>
  )
}

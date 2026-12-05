import React, { useEffect, useRef, useState } from 'react'
import { createDeadline, updateDeadline, deleteDeadline } from '../api'
import DeadlinePicker from './DeadlinePicker'
import { Deadline } from './Deadlines'

// Small pop-up to add or edit a deadline: just a name and a date (plus "done" when editing)
export default function DeadlineModal({ deadline, initialDate, onClose, onSaved }: { deadline?: Deadline | null; initialDate?: string; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(deadline?.title || '')
  const [date, setDate] = useState(deadline?.date || initialDate || '')
  const [done, setDone] = useState(Boolean(deadline?.done))
  const [saving, setSaving] = useState(false)

  // Esc closes, like the side quests note
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return alert('Give the deadline a name')
    if (!date) return alert('Pick a date')
    setSaving(true)
    try {
      if (deadline) await updateDeadline(deadline.id, { title, date, done })
      else await createDeadline({ title, date })
      onSaved()
      onClose()
    } catch (err: any) {
      alert(err?.message || 'Saving the deadline failed')
    } finally { setSaving(false) }
  }

  async function remove() {
    if (!deadline || !window.confirm(`Delete the deadline "${deadline.title}"?`)) return
    try {
      await deleteDeadline(deadline.id)
      onSaved()
      onClose()
    } catch (err: any) {
      alert(err?.message || 'Deleting the deadline failed')
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="task-card" style={{ width: 400 }} role="dialog" aria-modal="true" aria-label={deadline ? 'Edit deadline' : 'New deadline'} onClick={e => e.stopPropagation()}>
        <h3 className="task-heading">⏰ {deadline ? 'Edit deadline' : 'New deadline'}</h3>
        <form onSubmit={save}>
          <input className="login-input task-title" placeholder="What is due? (e.g. Project submission)" value={title} onChange={e => setTitle(e.target.value)} autoFocus />
          <div className="task-field" style={{ marginBottom: 12 }}>
            <span className="task-label">Due date</span>
            <DeadlinePicker value={date} onChange={setDate} />
          </div>
          {deadline && (
            <label className="task-repeat">
              <input type="checkbox" checked={done} onChange={e => setDone(e.target.checked)} />
              Done
            </label>
          )}
          <div className="task-actions">
            <div className="task-actions-left">
              {deadline && <button type="button" className="btn-text danger" onClick={remove}>Delete deadline</button>}
            </div>
            <div className="task-actions-right">
              <button type="button" className="btn" onClick={onClose}>Cancel</button>
              <button type="submit" className="btn primary" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}

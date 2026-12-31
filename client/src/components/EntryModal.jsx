import React, { useEffect, useState } from 'react';
import { X, Trash2 } from 'lucide-react';
import { getTodayStr, isFutureDate } from '../utils';

const STATUS_OPTIONS = [
  { value: 'done', label: 'Done' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'blocked', label: 'Blocked' },
];

export default function EntryModal({ isOpen, entry, defaultDate, onClose, onSave, onDelete }) {
  const [date, setDate] = useState(defaultDate || getTodayStr());
  const [status, setStatus] = useState('done');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (entry) {
      setDate(entry.date);
      setStatus(entry.status);
      setTitle(entry.title);
      setContent(entry.content || '');
    } else {
      const today = getTodayStr();
      setDate(defaultDate && defaultDate <= today ? defaultDate : today);
      setStatus('done');
      setTitle('');
      setContent('');
    }
  }, [isOpen, entry, defaultDate]);

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (isFutureDate(date)) {
      setError("You can't add or move work to future dates.");
      return;
    }
    if (!title.trim() && !content.trim()) {
      setError('Enter a short summary of your work.');
      return;
    }
    setSaving(true);
    try {
      await onSave({ date, status, title: title.trim(), content: content.trim() });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!entry) return;
    setSaving(true);
    try {
      await onDelete(entry.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-box" role="dialog" aria-modal="true" aria-labelledby="entry-modal-title">
        <div className="modal-top">
          <h3 id="entry-modal-title">{entry ? 'Edit entry' : 'New entry'}</h3>
          <button type="button" className="icon-btn-flat" onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="stack-form">
          <div className="form-split">
            <label className="field">
              <span>Date</span>
              <input
                type="date"
                value={date}
                max={getTodayStr()}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </label>

            <div className="field">
              <span>Status</span>
              <div className="segmented">
                {STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={status === opt.value ? 'active' : ''}
                    onClick={() => setStatus(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <label className="field">
            <span>Summary</span>
            <input
              type="text"
              placeholder="What did you work on?"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              required
              autoFocus
            />
          </label>

          <label className="field">
            <div className="field-label-row">
              <span>Notes</span>
              <span className="field-note">Optional</span>
            </div>
            <textarea
              rows={4}
              placeholder="Links, details, or blockers…"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              maxLength={4000}
            />
          </label>

          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}

          <div className="modal-bottom">
            {entry ? (
              <button
                type="button"
                className="btn-danger-flat btn-xs"
                onClick={handleDelete}
                disabled={saving}
              >
                <Trash2 size={13} />
                <span>Delete</span>
              </button>
            ) : (
              <span />
            )}
            <div className="modal-bottom-right">
              <button type="button" className="btn-secondary btn-xs" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn-primary btn-xs" disabled={saving}>
                {saving ? 'Saving…' : entry ? 'Save changes' : 'Add entry'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

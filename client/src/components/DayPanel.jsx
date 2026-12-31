import React from 'react';
import { Plus, Lock } from 'lucide-react';
import {
  formatLongDate,
  formatTime,
  initials,
  isFutureDate,
  relativeDayLabel,
  statusMeta,
} from '../utils';

export default function DayPanel({
  selectedDate,
  entries,
  currentUserId,
  filterUserId,
  onAddWork,
  onEditWork,
}) {
  const future = isFutureDate(selectedDate);
  const dayEntries = entries
    .filter((e) => e.date === selectedDate)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return (
    <aside className="day-section" aria-label="Selected day entries">
      <div className="day-head">
        <div>
          <span className="day-kicker">{relativeDayLabel(selectedDate)}</span>
          <h3 className="day-title">{formatLongDate(selectedDate)}</h3>
        </div>
        <button
          type="button"
          className="btn-primary btn-xs"
          onClick={onAddWork}
          disabled={future}
          title={future ? "Cannot log work for future dates" : 'Add work'}
        >
          <Plus size={14} />
          <span>Add</span>
        </button>
      </div>

      {future ? (
        <div className="day-empty">
          <Lock size={16} className="muted-icon" />
          <p className="empty-title">Future date</p>
          <p className="empty-sub">Entries open once this day arrives.</p>
        </div>
      ) : dayEntries.length === 0 ? (
        <div className="day-empty">
          <p className="empty-title">
            {filterUserId === 'all' ? 'No entries yet' : 'No entries for this person'}
          </p>
          <p className="empty-sub">
            {filterUserId === 'all'
              ? 'Add what you worked on for this day.'
              : 'Switch to Everyone to see other updates.'}
          </p>
          <button type="button" className="btn-secondary btn-xs" onClick={onAddWork}>
            <Plus size={13} />
            <span>Add entry</span>
          </button>
        </div>
      ) : (
        <div className="log-list">
          {dayEntries.map((entry) => {
            const isMine = entry.userId === currentUserId;
            const status = statusMeta(entry.status);
            const edited = entry.updatedAt !== entry.createdAt;
            return (
              <article key={entry.id} className="log-item">
                <div className="log-meta">
                  <div className="log-author">
                    <span
                      className="avatar-sq"
                      style={{ background: entry.authorColor }}
                    >
                      {initials(entry.authorName)}
                    </span>
                    <span className="log-name">{entry.authorName}</span>
                    {isMine && <span className="tag-you">you</span>}
                    <span className="log-time">
                      {formatTime(entry.updatedAt)}{edited ? ' · edited' : ''}
                    </span>
                  </div>
                  <span className={`status-tag ${status.className}`}>{status.label}</span>
                </div>

                <h4 className="log-title">{entry.title}</h4>
                {entry.content && <p className="log-body">{entry.content}</p>}

                {isMine && (
                  <div className="log-actions">
                    <button type="button" className="link-btn" onClick={() => onEditWork(entry)}>
                      Edit
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </aside>
  );
}

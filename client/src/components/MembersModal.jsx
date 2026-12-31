import React from 'react';
import { X, Copy, Lock } from 'lucide-react';
import { initials } from '../utils';

export default function MembersModal({
  isOpen,
  room,
  members,
  entries,
  currentUserId,
  onClose,
  onCopyInvite,
}) {
  if (!isOpen || !room) return null;

  const statsByUser = new Map();
  for (const e of entries) {
    if (!statsByUser.has(e.userId)) {
      statsByUser.set(e.userId, { days: new Set(), count: 0 });
    }
    const s = statsByUser.get(e.userId);
    s.days.add(e.date);
    s.count += 1;
  }

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-box" role="dialog" aria-modal="true" aria-labelledby="members-modal-title">
        <div className="modal-top">
          <h3 id="members-modal-title">Members ({members.length})</h3>
          <button type="button" className="icon-btn-flat" onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </div>

        <div className="share-row">
          <div>
            <span className="share-kicker">Lobby code</span>
            <span className="share-code mono">{room.code}</span>
          </div>
          <button type="button" className="btn-secondary btn-xs" onClick={onCopyInvite}>
            <Copy size={13} />
            <span>Copy link</span>
          </button>
        </div>

        <ul className="member-rows">
          {members.map((m) => {
            const st = statsByUser.get(m.id);
            const isMe = m.id === currentUserId;
            return (
              <li key={m.id} className="member-row">
                <div className="member-row-left">
                  <span className="avatar-sq" style={{ background: m.color }}>
                    {initials(m.name)}
                  </span>
                  <div>
                    <div className="member-name-line">
                      <strong>{m.name}</strong>
                      {isMe && <span className="tag-you">you</span>}
                      {m.hasPin && <Lock size={11} className="muted-icon" title="PIN protected" />}
                    </div>
                    <span className="member-meta">
                      {st
                        ? `${st.days.size} day${st.days.size === 1 ? '' : 's'} · ${st.count} log${st.count === 1 ? '' : 's'}`
                        : 'No entries this month'}
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

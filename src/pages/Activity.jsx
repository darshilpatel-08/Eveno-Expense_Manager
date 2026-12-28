import React, { useMemo, useState } from 'react';
import { Check, FolderPlus, ReceiptText, UserPlus } from 'lucide-react';
import { formatActivityTime } from '../store/constants.js';

const TYPE_ICONS = {
  expense: ReceiptText,
  settlement: Check,
  member: UserPlus,
  group: FolderPlus,
};

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'expense', label: 'Expenses' },
  { id: 'settlement', label: 'Settlements' },
  { id: 'group', label: 'Groups' },
];

export default function ActivityPage({ activity, searchQuery }) {
  const [filter, setFilter] = useState('all');
  const q = searchQuery.trim().toLowerCase();

  const visible = useMemo(
    () =>
      activity.filter((item) => {
        if (filter === 'group' && item.type !== 'group' && item.type !== 'member') return false;
        if (filter !== 'all' && filter !== 'group' && item.type !== filter) return false;
        if (q) {
          return (
            item.title.toLowerCase().includes(q) ||
            item.detail.toLowerCase().includes(q)
          );
        }
        return true;
      }),
    [activity, filter, q],
  );

  return (
    <section className="panel activity-feed">
      <div className="panel-header">
        <div>
          <h2>Recent activity</h2>
          <p>{visible.length} update{visible.length === 1 ? '' : 's'}</p>
        </div>
        <div className="tab-pills" role="tablist" aria-label="Filter activity">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              className={`tab-pill ${filter === f.id ? 'active' : ''}`}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="empty-state">
          <p>No activity events match your filter.</p>
        </div>
      ) : (
        <div className="timeline">
          {visible.map((event) => {
            const Icon = TYPE_ICONS[event.type] || ReceiptText;
            return (
              <article className="timeline-item" key={event.id}>
                <div className={`timeline-icon ${event.tone || 'coral'}`}>
                  <Icon size={18} />
                </div>
                <div>
                  <h3>{event.title}</h3>
                  <p>{event.detail}</p>
                </div>
                <time>{formatActivityTime(event.timestamp)}</time>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  MessageSquareShare,
  Pause,
  Pencil,
  Play,
  Plus,
  ReceiptText,
  Repeat,
  Share2,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  formatMinorMoney,
  formatMoney,
  formatShortDate,
} from '../store/constants.js';

export default function Groups({
  rooms,
  roomDetails,
  memberNameMap,
  groupStats,
  currentUserId,
  searchQuery,
  selectedRoomId,
  onSelectRoom,
  onOpenCreateRoom,
  onJoinByInviteCode,
  onAddExpenseForRoom,
  onEditExpense,
  onDeleteExpense,
  onAddMember,
  onDeactivateMember,
  onOpenSettle,
  onUpdateSettlementStatus,
  onUpdateRecurringBill,
  onDeleteRecurringBill,
  onRunDueRecurring,
  onShowToast,
}) {
  const [inviteInput, setInviteInput] = useState('');
  const [joinOpen, setJoinOpen] = useState(false);
  const [joining, setJoining] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberUpi, setNewMemberUpi] = useState('');
  const [addingMember, setAddingMember] = useState(false);
  const [expenseScope, setExpenseScope] = useState('all'); // 'all' | 'mine' | 'recurring'

  const q = searchQuery.trim().toLowerCase();
  const selectedRoom = rooms.find((r) => r._id === selectedRoomId) || null;

  const filteredRooms = useMemo(() => {
    if (!q) return rooms;
    return rooms.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.inviteCode?.toLowerCase().includes(q) ||
        r.members.some((m) => m.name.toLowerCase().includes(q)),
    );
  }, [rooms, q]);

  const getShareLink = (inviteCode) =>
    `${window.location.origin}/?invite=${encodeURIComponent(inviteCode)}`;

  const copyText = (text, message) => {
    navigator.clipboard?.writeText(text).then(
      () => onShowToast(message),
      () => onShowToast('Unable to copy to clipboard', 'info'),
    );
  };

  const shareRoomLink = async (room) => {
    const url = getShareLink(room.inviteCode);
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Join "${room.name}" on Eveno`,
          text: `Use this link to join our expense room "${room.name}" on Eveno:`,
          url,
        });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    copyText(url, 'Share link copied!');
  };

  const handleJoinSubmit = async (event) => {
    event.preventDefault();
    if (!inviteInput.trim()) return;
    setJoining(true);
    try {
      const room = await onJoinByInviteCode(inviteInput.trim());
      setInviteInput('');
      setJoinOpen(false);
      onSelectRoom(room._id);
    } catch (err) {
      onShowToast(err.message || 'Room not found for that invite code', 'info');
    } finally {
      setJoining(false);
    }
  };

  if (selectedRoom) {
    const detail = roomDetails[selectedRoom._id] || { expenses: [], settlements: [] };
    const stats = groupStats[selectedRoom._id] || {
      totalSpent: 0,
      zeroSumCheck: true,
      whatsappSummary: '',
      balances: [],
      settlements: [],
    };
    const myMember = selectedRoom.members.find(
      (m) => m.userId && currentUserId && String(m.userId) === String(currentUserId),
    );
    const myMemberId = myMember ? String(myMember._id) : null;

    const roomExpenses = (detail.expenses || []).filter((e) => {
      if (expenseScope === 'mine' && myMemberId) {
        const isPayer = String(e.paidBy) === myMemberId;
        const inSplit = (e.splits || []).some((s) => String(s.memberId) === myMemberId);
        if (!isPayer && !inSplit) return false;
      }
      if (!q) return true;
      const payer = memberNameMap[String(e.paidBy)]?.name || '';
      return e.title.toLowerCase().includes(q) || payer.toLowerCase().includes(q);
    });
    const roomSettlements = detail.settlements || [];
    const recurringBills = detail.recurringBills || [];

    const handleAddMember = async (event) => {
      event.preventDefault();
      if (!newMemberName.trim()) return;
      setAddingMember(true);
      try {
        await onAddMember(selectedRoom._id, {
          name: newMemberName.trim(),
          upiId: newMemberUpi.trim(),
        });
        setNewMemberName('');
        setNewMemberUpi('');
      } catch (err) {
        onShowToast(err.message || 'Failed to add member', 'info');
      } finally {
        setAddingMember(false);
      }
    };

    return (
      <section className="group-detail">
        <div className="section-toolbar">
          <div className="group-detail-title">
            <button
              className="secondary-button"
              type="button"
              onClick={() => onSelectRoom(null)}
            >
              <ArrowLeft size={16} /> Back
            </button>
            <div className="group-icon coral">
              <Users size={20} />
            </div>
            <div>
              <h2>{selectedRoom.name}</h2>
              <p>
                {selectedRoom.members.length} members · {formatMoney(stats.totalSpent, selectedRoom.currency)} total ·{' '}
                <code className="inline-code">{selectedRoom.inviteCode}</code>
              </p>
            </div>
          </div>
          <div className="header-actions">
            <button
              className="secondary-button"
              type="button"
              onClick={() => shareRoomLink(selectedRoom)}
            >
              <Share2 size={15} /> Share link
            </button>
            <button
              className="secondary-button"
              type="button"
              onClick={() => copyText(selectedRoom.inviteCode, 'Invite code copied')}
            >
              <Copy size={15} /> Copy code
            </button>
            <button
              className="secondary-button"
              type="button"
              onClick={() =>
                copyText(stats.whatsappSummary, 'WhatsApp summary copied')
              }
            >
              <MessageSquareShare size={15} /> Copy summary
            </button>
            <button
              className="secondary-button"
              type="button"
              onClick={() => onOpenSettle(selectedRoom._id, null)}
            >
              Settle up
            </button>
            <button
              className="primary-button"
              type="button"
              onClick={() => onAddExpenseForRoom(selectedRoom._id)}
            >
              <Plus size={18} /> Add expense
            </button>
          </div>
        </div>

        <section className="summary-grid four-col room-detail-summary" aria-label="Room summary">
          <article className="summary-card compact-card">
            <div className="card-label">
              <span>Total room expense</span>
              <span className="metric-badge">{stats.expenseCount || 0} txns</span>
            </div>
            <strong>{formatMoney(stats.totalSpent, selectedRoom.currency)}</strong>
          </article>

          <article className="summary-card compact-card">
            <div className="card-label">
              <span>Your share</span>
              <span className="metric-badge">
                {stats.totalSpent > 0
                  ? `${Math.round(((stats.myShare || 0) / stats.totalSpent) * 100)}%`
                  : '0%'}
              </span>
            </div>
            <strong>{formatMoney(stats.myShare || 0, selectedRoom.currency)}</strong>
          </article>

          <article className="summary-card compact-card">
            <div className="card-label">
              <span>{(stats.myNetMinor || 0) < 0 ? 'You have to pay' : 'You are owed'}</span>
              <span className={`metric-badge ${(stats.myNetMinor || 0) < 0 ? 'negative-badge' : 'positive'}`}>
                {(stats.myNetMinor || 0) === 0 ? 'Settled' : (stats.myNetMinor || 0) < 0 ? 'Due' : 'Gets back'}
              </span>
            </div>
            <strong className={(stats.myNetMinor || 0) > 0 ? 'positive' : (stats.myNetMinor || 0) < 0 ? 'negative' : ''}>
              {formatMoney(
                (stats.myNetMinor || 0) >= 0 ? (stats.myOwed || 0) : (stats.myToPay || 0),
                selectedRoom.currency,
              )}
            </strong>
          </article>

          <article className="summary-card compact-card">
            <div className="card-label">
              <span>Transactions needed</span>
              <span className="metric-badge">{stats.myTransfers || 0} yours</span>
            </div>
            <strong>{stats.suggestedCount || 0}</strong>
          </article>
        </section>

        <div className="dashboard-grid">
          <div className="detail-left-col">
            <article className="panel">
              <div className="panel-header compact">
                <h2>Room expenses</h2>
                <div className="tab-pills" role="tablist" aria-label="Expense scope filter">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={expenseScope === 'all'}
                    className={`tab-pill ${expenseScope === 'all' ? 'active' : ''}`}
                    onClick={() => setExpenseScope('all')}
                  >
                    All group expenses
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={expenseScope === 'mine'}
                    className={`tab-pill ${expenseScope === 'mine' ? 'active' : ''}`}
                    onClick={() => setExpenseScope('mine')}
                  >
                    Only involving me
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={expenseScope === 'recurring'}
                    className={`tab-pill ${expenseScope === 'recurring' ? 'active' : ''}`}
                    onClick={() => setExpenseScope('recurring')}
                  >
                    <Repeat size={12} style={{ marginRight: 4, verticalAlign: '-1px' }} />
                    Recurring ({recurringBills.length})
                  </button>
                </div>
              </div>
              <div className="table-wrap">
                {expenseScope === 'recurring' ? (
                  recurringBills.length === 0 ? (
                    <div className="empty-state">
                      <p>No recurring bills in this room yet. Toggle &ldquo;Repeat expense automatically&rdquo; when adding an expense.</p>
                      <button
                        className="primary-button"
                        type="button"
                        onClick={() => onAddExpenseForRoom(selectedRoom._id)}
                      >
                        <Plus size={16} /> Add recurring expense
                      </button>
                    </div>
                  ) : (
                    <div className="balance-list">
                      {recurringBills.map((bill) => {
                        const payerName = memberNameMap[String(bill.paidBy)]?.name || 'Unknown';
                        const intervalLabel = `Every ${bill.intervalValue} ${bill.intervalValue === 1 ? bill.intervalUnit.replace(/s$/, '') : bill.intervalUnit}`;
                        return (
                          <div key={bill._id} className="member-balance-row recurring-row">
                            <span>
                              <strong>
                                {bill.title}{' '}
                                <span className={`recurring-badge ${bill.isActive ? '' : 'paused'}`}>
                                  {bill.isActive ? 'Active' : 'Paused'}
                                </span>
                              </strong>
                              <small>
                                {intervalLabel} · Next due {formatShortDate(bill.nextRunDate)} · Paid by {payerName}
                                {bill.endDate ? ` · Ends ${formatShortDate(bill.endDate)}` : ''}
                              </small>
                            </span>
                            <div className="member-right">
                              <b>{formatMinorMoney(bill.totalBaseAmount, bill.currency)}</b>
                              <button
                                type="button"
                                className="icon-action"
                                title={bill.isActive ? 'Pause' : 'Resume'}
                                onClick={() =>
                                  onUpdateRecurringBill(selectedRoom._id, bill._id, {
                                    isActive: !bill.isActive,
                                  })
                                }
                              >
                                {bill.isActive ? <Pause size={15} /> : <Play size={15} />}
                              </button>
                              <button
                                type="button"
                                className="icon-action danger"
                                title="Delete recurring bill"
                                onClick={() => onDeleteRecurringBill(selectedRoom._id, bill._id)}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                      <div className="recurring-footer">
                        <button
                          type="button"
                          className="secondary-button btn-sm"
                          onClick={() => onRunDueRecurring(selectedRoom._id)}
                        >
                          <Repeat size={14} /> Run due now
                        </button>
                      </div>
                    </div>
                  )
                ) : roomExpenses.length === 0 ? (
                  <div className="empty-state">
                    <p>No expenses in this room yet.</p>
                    <button
                      className="primary-button"
                      type="button"
                      onClick={() => onAddExpenseForRoom(selectedRoom._id)}
                    >
                      Add first expense
                    </button>
                  </div>
                ) : (
                  <table>
                    <thead>
                      <tr>
                        <th>Expense</th>
                        <th>Date</th>
                        <th>Paid by</th>
                        <th className="align-right">Amount</th>
                        <th className="align-right">Split</th>
                        <th className="align-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {roomExpenses.map((exp) => {
                        const payerName = memberNameMap[String(exp.paidBy)]?.name || 'Unknown';
                        const editCount = exp.editHistory?.length || 0;
                        return (
                          <tr key={exp._id}>
                            <td>
                              <div className="expense-name">
                                <span className="expense-icon">
                                  <ReceiptText size={18} />
                                </span>
                                <div>
                                  <strong>
                                    {exp.title}
                                    {exp.recurringBillId && (
                                      <span className="recurring-badge">
                                        <Repeat size={10} /> Recurring
                                      </span>
                                    )}
                                  </strong>
                                  <span>
                                    {editCount > 0 ? `Edited ${editCount}×` : `Split ${exp.splits?.length || 0} ways`}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td>{formatShortDate(exp.date || exp.createdAt)}</td>
                            <td>{payerName}</td>
                            <td className="align-right amount">
                              {formatMinorMoney(exp.totalBaseAmount, exp.currency)}
                            </td>
                            <td className="align-right">
                              <span className="status pending">{exp.splitType}</span>
                            </td>
                            <td className="align-right">
                              <div className="row-actions">
                                <button
                                  className="icon-action"
                                  type="button"
                                  title="Edit"
                                  onClick={() =>
                                    onEditExpense({
                                      ...exp,
                                      roomName: selectedRoom.name,
                                      paidByName: payerName,
                                    })
                                  }
                                >
                                  <Pencil size={15} />
                                </button>
                                <button
                                  className="icon-action danger"
                                  type="button"
                                  title="Delete"
                                  onClick={() => onDeleteExpense(selectedRoom._id, exp._id)}
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </article>

            <article className="panel">
              <div className="panel-header compact">
                <h2>Recorded settlements</h2>
                <span>{roomSettlements.length} record{roomSettlements.length === 1 ? '' : 's'}</span>
              </div>
              {roomSettlements.length === 0 ? (
                <div className="empty-state" style={{ padding: '24px' }}>
                  <p>No settlements recorded yet.</p>
                </div>
              ) : (
                <div className="balance-list">
                  {roomSettlements.map((s) => {
                    const fromName = memberNameMap[String(s.fromMemberId)]?.name || 'Unknown';
                    const toName = memberNameMap[String(s.toMemberId)]?.name || 'Unknown';
                    return (
                      <div key={s._id} className="member-balance-row">
                        <span>
                          <strong>{fromName} → {toName}</strong>
                          <small>
                            {formatShortDate(s.createdAt)}{s.note ? ` · ${s.note}` : ''}
                          </small>
                        </span>
                        <div className="member-right">
                          <b>{formatMinorMoney(s.baseAmount, s.currency)}</b>
                          {s.status === 'pending' ? (
                            <button
                              type="button"
                              className="tab-pill active"
                              onClick={() =>
                                onUpdateSettlementStatus(selectedRoom._id, s._id, 'completed')
                              }
                            >
                              <Check size={12} /> Complete
                            </button>
                          ) : (
                            <span className="status settled">Completed</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          </div>

          <aside className="detail-right-col">
            <div className="panel">
              <div className="panel-header compact">
                <h2>Members & balances</h2>
                <span className={`metric-badge ${stats.zeroSumCheck ? 'positive' : 'negative-badge'}`}>
                  {stats.zeroSumCheck ? 'Zero-sum OK' : 'Check sum'}
                </span>
              </div>
              <div className="balance-list">
                {(stats.balances || []).map((b) => (
                  <div key={b.memberId} className="member-balance-row">
                    <span>
                      <strong>
                        {b.name}{b.isActive ? '' : ' (Inactive)'}
                      </strong>
                      <small>{b.upiId || (b.isActive ? 'No UPI ID' : 'Deactivated')}</small>
                    </span>
                    <div className="member-right">
                      <b className={b.netBaseAmount > 0 ? 'positive' : b.netBaseAmount < 0 ? 'negative' : ''}>
                        {b.netBaseAmount > 0 ? '+' : ''}
                        {b.netAmount}
                      </b>
                      {b.isActive && (
                        <button
                          type="button"
                          className="icon-action danger"
                          title={`Deactivate ${b.name}`}
                          aria-label={`Deactivate ${b.name}`}
                          onClick={() => onDeactivateMember(selectedRoom._id, b.memberId, b.name)}
                        >
                          <UserMinus size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <form className="member-add-form stacked" onSubmit={handleAddMember}>
                <input
                  required
                  value={newMemberName}
                  onChange={(e) => setNewMemberName(e.target.value)}
                  placeholder="New member name..."
                />
                <div className="inline-add-row">
                  <input
                    value={newMemberUpi}
                    onChange={(e) => setNewMemberUpi(e.target.value)}
                    placeholder="UPI ID (optional)"
                    className="mono-input"
                  />
                  <button className="secondary-button" type="submit" disabled={addingMember}>
                    <UserPlus size={15} /> Add
                  </button>
                </div>
              </form>
            </div>

            <div className="panel">
              <div className="panel-header compact">
                <h2>Suggested settlements</h2>
                <div className="header-actions" style={{ gap: 6 }}>
                  {stats.optimization?.transactionsSaved > 0 && (
                    <span className="metric-badge positive">
                      Optimized: {stats.optimization.transactionCount} transfer{stats.optimization.transactionCount === 1 ? '' : 's'} (saved {stats.optimization.transactionsSaved})
                    </span>
                  )}
                  <span>{stats.settlements.length}</span>
                </div>
              </div>
              {stats.optimization?.algorithm === 'greedy-fallback' && (
                <div className="optimizer-note">
                  Greedy fallback (19+ active balances)
                </div>
              )}
              {stats.hasPendingSettlements && (
                <div className="optimizer-warning">
                  <AlertTriangle size={14} />
                  <span>
                    {stats.pendingSettlementsCount} pending settlement{stats.pendingSettlementsCount === 1 ? '' : 's'} already recorded — confirm before paying again.
                  </span>
                </div>
              )}
              {stats.settlements.length === 0 ? (
                <div className="empty-state" style={{ padding: '24px' }}>
                  <p>Everyone is settled up!</p>
                </div>
              ) : (
                <div className="balance-list">
                  {stats.settlements.map((t, idx) => (
                    <div key={`${t.fromMemberId}-${t.toMemberId}-${idx}`} className="member-balance-row suggested-transfer-row">
                      <span>
                        <strong>{t.fromName} pays {t.toName}</strong>
                        <small>{t.toUpiId ? `UPI: ${t.toUpiId}` : 'No UPI ID set'}</small>
                      </span>
                      <div className="member-right transfer-actions">
                        <b className="negative">{t.formattedAmount}</b>
                        {t.toUpiId && (
                          <button
                            type="button"
                            className="icon-action"
                            title="Copy UPI ID"
                            onClick={() => copyText(t.toUpiId, 'UPI ID copied')}
                          >
                            <Copy size={13} />
                          </button>
                        )}
                        {t.upiPayLink && (
                          <a
                            href={t.upiPayLink}
                            className="icon-action"
                            title="Open UPI app to pay"
                          >
                            <ExternalLink size={13} />
                          </a>
                        )}
                        <button
                          type="button"
                          className="secondary-button btn-sm"
                          onClick={() => onOpenSettle(selectedRoom._id, t)}
                        >
                          Mark Paid
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      </section>
    );
  }

  return (
    <section>
      <div className="section-toolbar">
        <div>
          <h2>Expense rooms</h2>
          <p>Stored live in MongoDB Atlas · share invite codes with friends</p>
        </div>
        <div className="header-actions">
          <button
            className="secondary-button"
            type="button"
            onClick={() => setJoinOpen((prev) => !prev)}
          >
            <KeyRound size={16} />
            <span>Join by code</span>
          </button>
          <button className="primary-button" type="button" onClick={onOpenCreateRoom}>
            <Plus size={18} />
            <span>Create room</span>
          </button>
        </div>
      </div>

      {joinOpen && (
        <form className="panel join-bar" onSubmit={handleJoinSubmit}>
          <input
            required
            value={inviteInput}
            onChange={(e) => setInviteInput(e.target.value)}
            placeholder="Paste room invite code (e.g. a1b2c3d4e5f6)"
            className="mono-input"
          />
          <button className="primary-button" type="submit" disabled={joining}>
            {joining ? 'Joining...' : 'Open room'}
          </button>
        </form>
      )}

      {filteredRooms.length === 0 ? (
        <div className="panel empty-state">
          <p>
            {rooms.length === 0
              ? 'No rooms in MongoDB yet. Create your first room to start splitting expenses.'
              : 'No rooms match your search.'}
          </p>
          <button className="primary-button" type="button" onClick={onOpenCreateRoom}>
            <Plus size={16} /> Create room
          </button>
        </div>
      ) : (
        <div className="groups-grid">
          {filteredRooms.map((room, index) => {
            const color = ['coral', 'green', 'blue'][index % 3];
            const stats = groupStats[room._id] || {
              totalSpent: 0,
              suggestedCount: 0,
            };
            return (
              <article className="group-card" key={room._id}>
                <div className={`group-icon ${color}`}>
                  <Users size={22} />
                </div>
                <div className="group-title">
                  <h3>{room.name}</h3>
                  <span>
                    <Users size={14} />
                    {room.members.length} member{room.members.length === 1 ? '' : 's'} · {room.currency}
                  </span>
                </div>
                <div className="group-stats group-stats-three">
                  <div>
                    <span>Total spent</span>
                    <strong>{formatMoney(stats.totalSpent, room.currency)}</strong>
                  </div>
                  <div>
                    <span>Your share</span>
                    <strong>{formatMoney(stats.myShare || 0, room.currency)}</strong>
                  </div>
                  <div>
                    <span>Invite code</span>
                    <strong className="mono-text">{room.inviteCode}</strong>
                  </div>
                </div>
                <div className="group-card-actions">
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => onSelectRoom(room._id)}
                  >
                    Open room
                  </button>
                  <button
                    className="icon-button"
                    type="button"
                    title="Copy share link"
                    aria-label={`Copy share link for ${room.name}`}
                    onClick={() => shareRoomLink(room)}
                  >
                    <Share2 size={16} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  CATEGORY_MAP,
  GROUP_ICONS,
  formatMoney,
  formatShortDate,
  getExpenseDisplayStatus,
  getMemberBalances,
} from '../store/constants.js';

export default function Groups({
  groups,
  expenses,
  groupStats,
  currency,
  searchQuery,
  selectedGroupId,
  onSelectGroup,
  onOpenCreateGroup,
  onAddExpenseForGroup,
  onEditExpense,
  onToggleSettled,
  onDeleteExpense,
  onAddMember,
  onRemoveMember,
  onOpenSettle,
}) {
  const [newMember, setNewMember] = useState('');
  const q = searchQuery.trim().toLowerCase();

  const selectedGroup = groups.find((g) => g.id === selectedGroupId) || null;

  const filteredGroups = useMemo(() => {
    if (!q) return groups;
    return groups.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        g.members.some((m) => m.toLowerCase().includes(q)),
    );
  }, [groups, q]);

  if (selectedGroup) {
    const Icon = GROUP_ICONS[selectedGroup.icon] || Users;
    const stats = groupStats[selectedGroup.id] || {
      totalSpent: 0,
      netBalance: 0,
      pendingAmount: 0,
      openCount: 0,
    };
    const groupExpenses = expenses
      .filter((e) => e.groupId === selectedGroup.id)
      .filter((e) =>
        !q
          ? true
          : e.name.toLowerCase().includes(q) || e.paidBy.toLowerCase().includes(q),
      )
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const memberBalances = getMemberBalances(expenses, selectedGroup);

    const handleAddMember = (event) => {
      event.preventDefault();
      if (!newMember.trim()) return;
      onAddMember(selectedGroup.id, newMember);
      setNewMember('');
    };

    return (
      <section className="group-detail">
        <div className="section-toolbar">
          <div className="group-detail-title">
            <button
              className="secondary-button"
              type="button"
              onClick={() => onSelectGroup(null)}
            >
              <ArrowLeft size={16} /> Back
            </button>
            <div className={`group-icon ${selectedGroup.color}`}>
              <Icon size={20} />
            </div>
            <div>
              <h2>{selectedGroup.name}</h2>
              <p>
                {selectedGroup.members.length} members · {formatMoney(stats.totalSpent, currency)} total spent
              </p>
            </div>
          </div>
          <div className="header-actions">
            <button
              className="secondary-button"
              type="button"
              onClick={() => onOpenSettle(selectedGroup.id)}
            >
              Settle up
            </button>
            <button
              className="primary-button"
              type="button"
              onClick={() => onAddExpenseForGroup(selectedGroup.id)}
            >
              <Plus size={18} /> Add expense
            </button>
          </div>
        </div>

        <div className="dashboard-grid">
          <article className="panel">
            <div className="panel-header compact">
              <h2>Group expenses</h2>
              <span>{groupExpenses.length} item{groupExpenses.length === 1 ? '' : 's'}</span>
            </div>
            <div className="table-wrap">
              {groupExpenses.length === 0 ? (
                <div className="empty-state">
                  <p>No expenses in this group yet.</p>
                  <button
                    className="primary-button"
                    type="button"
                    onClick={() => onAddExpenseForGroup(selectedGroup.id)}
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
                      <th className="align-right">Status</th>
                      <th className="align-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groupExpenses.map((exp) => {
                      const cat = CATEGORY_MAP[exp.category] || CATEGORY_MAP.other;
                      const CatIcon = cat.icon;
                      const statusInfo = getExpenseDisplayStatus(exp);
                      const isSettled = exp.status === 'settled';
                      return (
                        <tr key={exp.id}>
                          <td>
                            <div className="expense-name">
                              <span className="expense-icon">
                                <CatIcon size={18} />
                              </span>
                              <div>
                                <strong>{exp.name}</strong>
                                <span>Split {exp.splitAmong?.length || selectedGroup.members.length} ways</span>
                              </div>
                            </div>
                          </td>
                          <td>{formatShortDate(exp.date)}</td>
                          <td>{exp.paidBy}</td>
                          <td className="align-right amount">{formatMoney(exp.amount, currency)}</td>
                          <td className="align-right">
                            <span className={`status ${statusInfo.className}`}>
                              {statusInfo.label}
                            </span>
                          </td>
                          <td className="align-right">
                            <div className="row-actions">
                              <button
                                className={`icon-action ${isSettled ? 'is-settled' : ''}`}
                                type="button"
                                title={isSettled ? 'Reopen' : 'Mark settled'}
                                onClick={() => onToggleSettled(exp.id)}
                              >
                                <CheckCircle2 size={16} />
                              </button>
                              <button
                                className="icon-action"
                                type="button"
                                title="Edit"
                                onClick={() => onEditExpense(exp)}
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                className="icon-action danger"
                                type="button"
                                title="Delete"
                                onClick={() => onDeleteExpense(exp.id)}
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

          <aside className="panel">
            <div className="panel-header compact">
              <h2>Members & balances</h2>
              <span>{selectedGroup.members.length}</span>
            </div>
            <div className="balance-list">
              {selectedGroup.members.map((member) => {
                const bal = memberBalances[member] || 0;
                return (
                  <div key={member} className="member-balance-row">
                    <span>
                      <strong>{member}</strong>
                      <small>
                        {Math.abs(bal) < 0.01
                          ? 'Settled up'
                          : bal > 0
                            ? 'Gets back'
                            : 'Owes group'}
                      </small>
                    </span>
                    <div className="member-right">
                      <b className={bal > 0.01 ? 'positive' : bal < -0.01 ? 'negative' : ''}>
                        {formatMoney(bal, currency, { showPlus: true })}
                      </b>
                      {member !== 'You' && (
                        <button
                          type="button"
                          className="icon-action danger"
                          title={`Remove ${member}`}
                          aria-label={`Remove ${member}`}
                          onClick={() => onRemoveMember(selectedGroup.id, member)}
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <form className="member-add-form" onSubmit={handleAddMember}>
              <input
                value={newMember}
                onChange={(e) => setNewMember(e.target.value)}
                placeholder="Add member..."
              />
              <button className="secondary-button" type="submit" aria-label="Add member">
                <UserPlus size={15} /> Add
              </button>
            </form>
          </aside>
        </div>
      </section>
    );
  }

  return (
    <section>
      <div className="section-toolbar">
        <div>
          <h2>Expense groups</h2>
          <p>Manage shared trips, homes, and events</p>
        </div>
        <button className="primary-button" type="button" onClick={onOpenCreateGroup}>
          <Plus size={18} />
          <span>Create group</span>
        </button>
      </div>

      {filteredGroups.length === 0 ? (
        <div className="panel empty-state">
          <p>
            {groups.length === 0
              ? 'No groups yet. Create your first group to start splitting expenses.'
              : 'No groups match your search.'}
          </p>
          <button className="primary-button" type="button" onClick={onOpenCreateGroup}>
            <Plus size={16} /> Create group
          </button>
        </div>
      ) : (
        <div className="groups-grid">
          {filteredGroups.map((group) => {
            const Icon = GROUP_ICONS[group.icon] || Users;
            const stats = groupStats[group.id] || {
              totalSpent: 0,
              netBalance: 0,
              pendingAmount: 0,
            };
            let balanceLabel = 'Settled up';
            let balanceClass = '';
            if (stats.netBalance > 0.01) {
              balanceLabel = `Owed ${formatMoney(stats.netBalance, currency, { decimals: 0 })}`;
              balanceClass = 'positive';
            } else if (stats.netBalance < -0.01) {
              balanceLabel = `You owe ${formatMoney(Math.abs(stats.netBalance), currency, { decimals: 0 })}`;
              balanceClass = 'negative';
            } else if (stats.pendingAmount > 0.01) {
              balanceLabel = `Pending ${formatMoney(stats.pendingAmount, currency, { decimals: 0 })}`;
            }

            return (
              <article className="group-card" key={group.id}>
                <div className={`group-icon ${group.color}`}>
                  <Icon size={22} />
                </div>
                <div className="group-title">
                  <h3>{group.name}</h3>
                  <span>
                    <Users size={14} />
                    {group.members.length} member{group.members.length === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="group-stats">
                  <div>
                    <span>Total spent</span>
                    <strong>{formatMoney(stats.totalSpent, currency, { decimals: 0 })}</strong>
                  </div>
                  <div>
                    <span>Balance</span>
                    <strong className={balanceClass}>{balanceLabel}</strong>
                  </div>
                </div>
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => onSelectGroup(group.id)}
                >
                  Open group
                </button>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

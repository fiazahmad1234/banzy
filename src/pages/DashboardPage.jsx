import React, { useMemo, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';

const STATUS_BADGE = {
  Delivered: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'In Transit': 'bg-teal-50 text-[#0f766e] border-teal-200',
  Booked: 'bg-sky-50 text-sky-700 border-sky-200',
  Pending: 'bg-amber-50 text-amber-700 border-amber-200',
  Cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
};

const PAYMENT_STATUS_OPTIONS = ['Pending', 'Done', 'Complete', 'Cancel'];

const PAYMENT_BADGE = {
  Done: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Complete: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Cancel: 'bg-rose-100 text-rose-800 border-rose-200',
  Pending: 'bg-orange-100 text-orange-900 border-orange-200',
};

const PAYMENT_PRIORITY = {
  Done: 0,
  Complete: 0,
  Paid: 0,
  Pending: 1,
  Cancel: 2,
  Cancelled: 3,
};

const ADMIN_MSG_STORAGE_KEY = 'dispatch_admin_message_v1';

const DEFAULT_ADMIN_MSG = {
  text: 'Stay sharp on every lane—fast check-ins, clean ratecons, and zero missed receivables keep our fleet moving.',
  author: 'Admin',
  updatedAt: new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  }),
};

function QuoteIcon() {
  return (
    <span className="select-none text-xl font-black leading-none text-[#ea580c]">
      “”
    </span>
  );
}

const getPaymentStatus = (load) => {
  if (load.paymentStatus && PAYMENT_STATUS_OPTIONS.includes(load.paymentStatus)) {
    return load.paymentStatus;
  }
  if (load.paymentStatus === 'Paid') return 'Complete';
  const paidSum = (load.payments || []).reduce((s, p) => s + Number(p.amount || 0), 0);
  return Number(load.dispatchFee || 0) > 0 && paidSum >= Number(load.dispatchFee)
    ? 'Complete'
    : 'Pending';
};

const isPaymentDone = (load) => {
  const st = getPaymentStatus(load);
  return st === 'Done' || st === 'Complete' || load.paymentStatus === 'Paid';
};

export default function DashboardPage() {
  const { loads, carriers, users, currentUser, authorize } = useStore();
  const [statusFilter, setStatusFilter] = useState('All');
  const [paymentFilter, setPaymentFilter] = useState('All');
  const [search, setSearch] = useState('');

  const [adminMsg, setAdminMsg] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(ADMIN_MSG_STORAGE_KEY) || 'null');
      if (saved && saved.text) return saved;
    } catch (_) {}
    return DEFAULT_ADMIN_MSG;
  });
  const [isEditingMsg, setIsEditingMsg] = useState(false);
  const [draftMsg, setDraftMsg] = useState(adminMsg.text);

  useEffect(() => {
    setDraftMsg(adminMsg.text);
  }, [adminMsg.text]);

  const canEditAdminMsg =
    authorize('settings', 'edit') ||
    authorize('admin', 'edit') ||
    String(currentUser?.role || '').toLowerCase() === 'admin';

  const saveAdminMessage = (e) => {
    e.preventDefault();
    const cleaned = draftMsg.trim();
    if (!cleaned) return;
    const next = {
      text: cleaned,
      author: currentUser?.name || currentUser?.username || 'Admin',
      updatedAt: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
      }),
    };
    setAdminMsg(next);
    try {
      localStorage.setItem(ADMIN_MSG_STORAGE_KEY, JSON.stringify(next));
    } catch (_) {}
    setIsEditingMsg(false);
  };

  const carrierMap = useMemo(() => {
    const map = new Map();
    for (const c of carriers) {
      map.set(String(c.id), c.carrierName || c.company || '');
    }
    return map;
  }, [carriers]);

  const userMap = useMemo(() => {
    const map = new Map();
    for (const u of users) {
      map.set(String(u.id), u.name || u.username || `User #${u.id}`);
    }
    return map;
  }, [users]);

  const getPersonName = (load) => {
    const rawId =
      load.salespersonId ?? load.dispatcherId ?? load.createdById ?? load.userId;
    if (rawId !== undefined && rawId !== null && rawId !== '') {
      const mapped = userMap.get(String(rawId));
      if (mapped) return mapped;
    }
    return (
      load.salespersonName ||
      load.dispatcherName ||
      load.createdByName ||
      load.customerName ||
      '—'
    );
  };

  const metrics = useMemo(() => {
    const activeLoads = loads.filter((l) => l.status !== 'Cancelled');
    const totalDispatchFee = activeLoads.reduce((sum, l) => sum + Number(l.dispatchFee || 0), 0);
    const totalLoadsPrice = activeLoads.reduce((sum, l) => sum + Number(l.rate || 0), 0);

    const collected = activeLoads.reduce((sum, l) => {
      const paid = (l.payments || []).reduce((pSum, p) => pSum + Number(p.amount || 0), 0);
      return sum + paid;
    }, 0);

    const pendingCollection = Math.max(0, totalDispatchFee - collected);
    const deliveredCount = loads.filter((l) => l.status === 'Delivered').length;
    const inTransitCount = loads.filter((l) => l.status === 'In Transit').length;

    const paymentDoneCount = activeLoads.filter((l) => isPaymentDone(l)).length;
    const paymentDonePct =
      activeLoads.length > 0 ? (paymentDoneCount / activeLoads.length) * 100 : 0;

    // Top 3 users ranked strictly by highest number of booked loads (1st, 2nd, 3rd)
    const userStats = new Map();
    for (const l of activeLoads) {
      const rawId =
        l.salespersonId ?? l.dispatcherId ?? l.createdById ?? l.userId;
      const fallbackName =
        l.salespersonName || l.dispatcherName || l.createdByName || l.customerName;
      if (!rawId && rawId !== 0 && !fallbackName) continue;

      const key =
        rawId !== undefined && rawId !== null && rawId !== ''
          ? String(rawId)
          : String(fallbackName).trim().toLowerCase();

      const entry = userStats.get(key) || {
        id: key,
        name: userMap.get(key) || fallbackName || key,
        bookedLoads: 0,
        totalPrice: 0,
      };
      entry.bookedLoads += 1;
      entry.totalPrice += Number(l.rate || 0);
      userStats.set(key, entry);
    }

    const topThreeBookers = Array.from(userStats.values())
      .sort((a, b) => b.bookedLoads - a.bookedLoads || b.totalPrice - a.totalPrice)
      .slice(0, 3);

    const now = new Date();
    const monthYearLabel = now.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });

    return {
      totalLoads: loads.length,
      activeCount: activeLoads.length,
      deliveredCount,
      inTransitCount,
      totalLoadsPrice,
      totalDispatchFee,
      collected,
      pendingCollection,
      paymentDoneCount,
      paymentDonePct,
      activeCarriers: carriers.filter((c) => c.isActive !== false).length,
      teamCount: users.length,
      monthYearLabel,
      topThreeBookers,
    };
  }, [loads, carriers, users, userMap]);

  const filteredLoads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return loads
      .filter((l) => (statusFilter === 'All' ? true : l.status === statusFilter))
      .filter((l) => (paymentFilter === 'All' ? true : getPaymentStatus(l) === paymentFilter))
      .filter((l) => {
        if (!q) return true;
        const cName = l.carrierName || carrierMap.get(String(l.carrierId || '')) || '';
        const pName = getPersonName(l);
        const payLabel = getPaymentStatus(l);
        return (
          String(l.loadNumber || '').toLowerCase().includes(q) ||
          String(pName).toLowerCase().includes(q) ||
          String(l.origin || l.pickup || '').toLowerCase().includes(q) ||
          String(l.destination || l.delivery || '').toLowerCase().includes(q) ||
          String(cName).toLowerCase().includes(q) ||
          String(payLabel).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const payA = PAYMENT_PRIORITY[getPaymentStatus(a)] ?? 99;
        const payB = PAYMENT_PRIORITY[getPaymentStatus(b)] ?? 99;
        if (payA !== payB) return payA - payB;
        return String(b.loadDate || b.createdAt || '').localeCompare(
          String(a.loadDate || a.createdAt || '')
        );
      })
      .slice(0, 12);
  }, [loads, statusFilter, paymentFilter, search, carrierMap, userMap]);

  const kpis = [
    {
      label: 'Total Loads Price',
      value: `$${metrics.totalLoadsPrice.toFixed(2)}`,
      sub: `${metrics.activeCount} Active Loads · ${metrics.totalLoads} Total`,
      border: 'border-t-4 border-t-[#0b1f33]',
    },
    {
      label: 'Payment Done %',
      value: `${metrics.paymentDonePct.toFixed(1)}%`,
      sub: `${metrics.paymentDoneCount} of ${metrics.activeCount} loads payment done`,
      border: 'border-t-4 border-t-emerald-600',
    },
    {
      label: 'Dispatch Fee Revenue',
      value: `$${metrics.totalDispatchFee.toFixed(2)}`,
      sub: `Collected: $${metrics.collected.toFixed(2)}`,
      border: 'border-t-4 border-t-[#0f766e]',
    },
    {
      label: 'Pending Receivables',
      value: `$${metrics.pendingCollection.toFixed(2)}`,
      sub: `${metrics.activeCarriers} Active Carriers`,
      border: 'border-t-4 border-t-[#ea580c]',
    },
  ];

  const rankLabels = ['1st Place', '2nd Place', '3rd Place'];

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div
        style={{ backgroundColor: '#ffffff' }}
        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm sm:px-6 sm:py-5"
      >
        <div>
          <h2 className="m-0 text-xl font-extrabold tracking-tight text-[#0b1f33]">
            Dispatch Operations Dashboard
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Payment-done loads prioritized first · {metrics.monthYearLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {authorize('loads', 'create') && (
            <Link
              to="/loads"
              style={{ backgroundColor: '#0f766e', color: '#ffffff' }}
              className="rounded-lg bg-[#0f766e] px-4 py-2 text-xs font-bold text-white no-underline transition hover:bg-[#0d9488]"
            >
              + Manage Loads
            </Link>
          )}
          {authorize('carriers', 'view') && (
            <Link
              to="/carriers"
              style={{ backgroundColor: '#0b1f33', color: '#ffffff' }}
              className="rounded-lg bg-[#0b1f33] px-4 py-2 text-xs font-bold text-white no-underline transition hover:bg-[#132f4a]"
            >
              Carriers Directory
            </Link>
          )}
        </div>
      </div>

      {/* KPI Grid (Includes Total Loads Price & Payment Done %) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => (
          <div
            key={k.label}
            style={{ backgroundColor: '#ffffff' }}
            className={`rounded-xl border border-slate-200 bg-white px-6 py-5 shadow-sm ${k.border}`}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {k.label}
            </div>
            <div className="mt-2 text-2xl font-extrabold tabular-nums text-[#0b1f33]">
              {k.value}
            </div>
            <div className="mt-1.5 text-xs text-slate-500">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Payment Completion Progress Bar */}
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold uppercase tracking-wider text-[#0b1f33]">
            Payment Done Progress
          </span>
          <span className="font-extrabold text-emerald-700">
            {metrics.paymentDonePct.toFixed(1)}% ({metrics.paymentDoneCount}/{metrics.activeCount} loads)
          </span>
        </div>
        <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-emerald-600 transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(0, metrics.paymentDonePct))}%` }}
          />
        </div>
      </div>

      {/* Loads Queue (Payment Done First) */}
      <div
        style={{ backgroundColor: '#ffffff' }}
        className="rounded-xl border border-slate-200 bg-white px-4 py-4 shadow-sm sm:px-6 sm:py-5"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="m-0 text-base font-bold text-[#0b1f33]">
              Loads Queue · {metrics.paymentDonePct.toFixed(1)}% Payment Done
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Loads with Done / Complete payment status appear first
            </p>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search load #, person, carrier, lane, payment..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-[#0b1f33] outline-none focus:border-[#0f766e] focus:bg-white sm:w-60"
            />
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#0b1f33] outline-none focus:border-[#0f766e] sm:w-auto"
            >
              <option value="All">All Payments</option>
              {PAYMENT_STATUS_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  Payment: {p}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#0b1f33] outline-none focus:border-[#0f766e] sm:w-auto"
            >
              <option value="All">All Statuses</option>
              <option value="Delivered">Delivered</option>
              <option value="Pending">Pending</option>
              <option value="Booked">Booked</option>
              <option value="In Transit">In Transit</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        {/* Mobile Cards (< lg) */}
        <div className="space-y-3 lg:hidden">
          {filteredLoads.length === 0 ? (
            <div className="rounded-lg border border-slate-200 px-4 py-6 text-center text-sm text-slate-400">
              No matching loads found.
            </div>
          ) : (
            filteredLoads.map((l) => {
              const badge =
                STATUS_BADGE[l.status] || 'bg-slate-100 text-slate-700 border-slate-200';
              const payStatus = getPaymentStatus(l);
              const payBadge =
                PAYMENT_BADGE[payStatus] || 'bg-orange-100 text-orange-900 border-orange-200';
              const carrierLabel =
                l.carrierName || carrierMap.get(String(l.carrierId || '')) || 'Unassigned';
              const personLabel = getPersonName(l);
              const pickup = l.origin || l.pickup || '—';
              const drop = l.destination || l.delivery || '—';
              return (
                <div
                  key={l.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/40 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-extrabold text-[#0b1f33]">
                        #{l.loadNumber || l.id}
                      </div>
                      <div className="text-xs font-semibold text-slate-700">{personLabel}</div>
                    </div>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold ${payBadge}`}
                      >
                        {payStatus}
                      </span>
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold ${badge}`}
                      >
                        {l.status || 'Pending'}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500">Carrier</span>
                    <span className="font-semibold text-emerald-800">{carrierLabel}</span>
                  </div>

                  <div className="mt-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0b1f33]">
                    {pickup} <span className="mx-1 text-[#ea580c]">→</span> {drop}
                  </div>

                  <div className="mt-2.5 flex items-center justify-between text-xs">
                    <span className="text-slate-500">
                      Fee:{' '}
                      <strong className="text-[#0f766e]">
                        ${Number(l.dispatchFee || 0).toFixed(2)}
                      </strong>
                    </span>
                    <span className="text-sm font-extrabold text-[#0b1f33]">
                      Rate: ${Number(l.rate || 0).toFixed(2)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table (lg+) */}
        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-[#101D35] text-xs font-bold uppercase tracking-wider text-white">
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Load #</th>
                <th className="px-4 py-3">Person</th>
                <th className="px-4 py-3">Carrier</th>
                <th className="px-4 py-3">Pickup → Drop</th>
                <th className="px-4 py-3">Rate</th>
                <th className="px-4 py-3">Dispatch Fee</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLoads.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-slate-400">
                    No matching loads found.
                  </td>
                </tr>
              ) : (
                filteredLoads.map((l) => {
                  const badge =
                    STATUS_BADGE[l.status] || 'bg-slate-100 text-slate-700 border-slate-200';
                  const payStatus = getPaymentStatus(l);
                  const payBadge =
                    PAYMENT_BADGE[payStatus] ||
                    'bg-orange-100 text-orange-900 border-orange-200';
                  const carrierLabel =
                    l.carrierName || carrierMap.get(String(l.carrierId || '')) || 'Unassigned';
                  const personLabel = getPersonName(l);
                  const pickup = l.origin || l.pickup || '—';
                  const drop = l.destination || l.delivery || '—';
                  return (
                    <tr key={l.id} className="transition hover:bg-slate-50/80">
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold ${payBadge}`}
                        >
                          {payStatus}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold ${badge}`}
                        >
                          {l.status || 'Pending'}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-[#0b1f33]">
                        {l.loadNumber || l.id}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-800">
                        {personLabel}
                      </td>
                      <td className="px-4 py-3 font-semibold text-emerald-800">{carrierLabel}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                        {pickup} <span className="mx-1 text-[#ea580c]">→</span> {drop}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-extrabold tabular-nums text-[#0b1f33]">
                        ${Number(l.rate || 0).toFixed(2)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums text-[#0f766e]">
                        ${Number(l.dispatchFee || 0).toFixed(2)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Top 3 Users by Most Booked Loads (1st, 2nd, 3rd) */}
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-5 shadow-sm sm:px-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h3 className="m-0 text-base font-bold text-[#0b1f33]">Top 3 Users</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              1st, 2nd, and 3rd ranked by most booked loads
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
            Top 3
          </span>
        </div>

        {metrics.topThreeBookers.length === 0 ? (
          <div className="rounded-lg border border-slate-200 px-4 py-6 text-center text-sm text-slate-400">
            No user booking data available yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {metrics.topThreeBookers.map((person, idx) => (
              <div
                key={person.id}
                className={`flex items-center gap-3.5 rounded-xl px-4 py-4 text-white shadow-sm ${
                  idx === 0
                    ? 'bg-[#0b1f33] ring-2 ring-[#ea580c]'
                    : 'bg-[#10243e]'
                }`}
              >
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-sm font-black ${
                    idx === 0
                      ? 'bg-[#ea580c] text-white'
                      : 'bg-white/15 text-[#fb923c]'
                  }`}
                >
                  #{idx + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#fb923c]">
                    {rankLabels[idx]}
                  </div>
                  <div className="truncate text-base font-extrabold text-white">
                    {person.name}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-300">
                    <strong className="text-white">{person.bookedLoads}</strong> loads · $
                    {person.totalPrice.toFixed(2)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Message from Admin */}
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm sm:px-6 sm:py-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50">
              <QuoteIcon />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                MESSAGE FROM ADMIN
              </div>
              {!isEditingMsg ? (
                <>
                  <p className="mt-1 mb-0 text-sm font-bold text-[#0b1f33]">{adminMsg.text}</p>
                  <p className="mt-1 mb-0 text-xs text-slate-400">
                    Posted by {adminMsg.author} on {adminMsg.updatedAt}
                  </p>
                </>
              ) : (
                <form
                  onSubmit={saveAdminMessage}
                  className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center"
                >
                  <input
                    type="text"
                    value={draftMsg}
                    onChange={(e) => setDraftMsg(e.target.value)}
                    className="w-full min-w-[260px] rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-[#0b1f33] outline-none focus:border-[#0f766e]"
                    placeholder="Write motivational message..."
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftMsg(adminMsg.text);
                        setIsEditingMsg(false);
                      }}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

          {canEditAdminMsg && !isEditingMsg && (
            <div className="text-right">
              <button
                type="button"
                onClick={() => setIsEditingMsg(true)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0b1f33] transition hover:bg-slate-50"
              >
                Edit message
              </button>
              <div className="mt-1 text-[10px] text-slate-400">
                Only Admin roles see this button
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
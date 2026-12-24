
import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useStore } from '../context/StoreContext';

const RATE_PCT = 0.1;

const PAYMENT_BADGE = {
  Done: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Complete: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Paid: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Cancel: 'bg-rose-100 text-rose-800 border-rose-200',
  Cancelled: 'bg-rose-100 text-rose-800 border-rose-200',
  Pending: 'bg-orange-100 text-orange-900 border-orange-200',
};

const STATUS_BADGE = {
  Delivered: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'In Transit': 'bg-teal-50 text-[#0f766e] border-teal-200',
  Booked: 'bg-sky-50 text-sky-700 border-sky-200',
  Pending: 'bg-amber-50 text-amber-700 border-amber-200',
  Cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
};

function getExactPaymentState(load) {
  const raw = String(load?.paymentStatus ?? load?.payment_status ?? '').trim();
  if (!raw) return 'Pending';

  const lower = raw.toLowerCase();

  if (lower === 'done') return 'Done';
  if (lower === 'complete' || lower === 'completed') return 'Complete';
  if (lower === 'paid') return 'Paid';
  if (lower === 'cancel' || lower === 'cancelled') return 'Cancel';
  if (lower === 'pending') return 'Pending';

  return raw;
}

function isPaidBucket(state) {
  const lower = String(state || '').toLowerCase();
  return lower === 'done' || lower === 'complete' || lower === 'paid';
}

function clampPct(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.min(parsed, 100);
}

function getCustomerComment(loadsCount, paidTenPct, pendingTenPct) {
  if (loadsCount === 0) {
    return {
      tag: 'No Loads',
      tone: 'border-slate-200 bg-slate-50 text-slate-600',
      text: 'Abhi koi load assign nahi hua.',
    };
  }

  if (pendingTenPct > 0 && paidTenPct === 0) {
    return {
      tag: 'Pending',
      tone: 'border-orange-200 bg-orange-50 text-orange-900',
      text: 'Sab loads Pending mein hain—payment follow-up karo.',
    };
  }

  if (paidTenPct > 0 && pendingTenPct === 0) {
    return {
      tag: 'Cleared',
      tone: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      text: `${loadsCount} loads clear (Done/Complete).`,
    };
  }

  return {
    tag: 'Active',
    tone: 'border-teal-200 bg-teal-50 text-[#0f766e]',
    text: `${loadsCount} loads with mixed Done/Complete & Pending.`,
  };
}

export default function PerformancePage() {
  const { loads = [], carriers = [] } = useStore();

  const [customers, setCustomers] = useState([]);
  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [error, setError] = useState('');
  const [searchCustomer, setSearchCustomer] = useState('');

  const [subPctInput, setSubPctInput] = useState('20');

  const [paymentTab, setPaymentTab] = useState('All');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedLoadId, setSelectedLoadId] = useState('');

  const subPct = useMemo(() => clampPct(subPctInput), [subPctInput]);
  const subFactor = subPct / 100;

  useEffect(() => {
    fetchCustomers();
  }, []);

  async function fetchCustomers() {
    setLoadingCustomers(true);
    setError('');

    const { data, error: err } = await supabase
      .from('customers')
      .select('*')
      .order('created_at', { ascending: false });

    if (err) {
      setError(err.message);
      setCustomers([]);
    } else {
      setCustomers(data || []);
    }

    setLoadingCustomers(false);
  }

  const activeLoads = useMemo(
    () => loads.filter(
      (l) => String(l.status || '').toLowerCase() !== 'cancelled'
    ),
    [loads]
  );

  const carrierMap = useMemo(() => {
    const map = new Map();

    for (const c of carriers) {
      map.set(
        String(c.id),
        c.carrierName || c.company || `Carrier #${c.id}`
      );
    }

    return map;
  }, [carriers]);

  const customerRows = useMemo(() => {
    const rows = customers.map((customer) => {
      const custId = String(customer.id);
      const custName = String(customer.name || '').trim().toLowerCase();

      const bookedLoads = activeLoads.filter((l) => {
        const loadCustId = l.customerId ?? l.customer_id;

        const loadCustName = String(
          l.customerName ?? l.customer_name ?? ''
        ).trim().toLowerCase();

        return (
          (loadCustId !== undefined &&
            loadCustId !== null &&
            String(loadCustId) === custId) ||
          (custName && loadCustName === custName)
        );
      });

      let totalPrice = 0;
      let totalTenPct = 0;
      let totalSubFromTen = 0;

      let paidPrice = 0;
      let pendingPrice = 0;

      let paidTenPct = 0;
      let pendingTenPct = 0;

      let paidSubFromTen = 0;
      let pendingSubFromTen = 0;

      let paidCount = 0;
      let pendingCount = 0;

      const loadRows = bookedLoads.map((l) => {
        const price = Number(
          l.rate ?? l.customerRate ?? l.customer_rate ?? 0
        );

        const tenPct = price * RATE_PCT;
        const subFromTen = tenPct * subFactor;

        const paymentState = getExactPaymentState(l);
        const inPaidBucket = isPaidBucket(paymentState);
        const bucket = inPaidBucket ? 'Paid' : 'Pending';

        totalPrice += price;
        totalTenPct += tenPct;
        totalSubFromTen += subFromTen;

        if (inPaidBucket) {
          paidCount += 1;
          paidPrice += price;
          paidTenPct += tenPct;
          paidSubFromTen += subFromTen;
        } else {
          pendingCount += 1;
          pendingPrice += price;
          pendingTenPct += tenPct;
          pendingSubFromTen += subFromTen;
        }

        return {
          load: l,
          price,
          tenPct,
          subFromTen,
          paymentState,
          bucket,

          paidPrice: inPaidBucket ? price : 0,
          pendingPrice: inPaidBucket ? 0 : price,

          paidTenPct: inPaidBucket ? tenPct : 0,
          pendingTenPct: inPaidBucket ? 0 : tenPct,

          paidSubFromTen: inPaidBucket ? subFromTen : 0,
          pendingSubFromTen: inPaidBucket ? 0 : subFromTen,

          carrierName:
            l.carrierName ||
            l.carrier_name ||
            carrierMap.get(
              String(l.carrierId ?? l.carrier_id ?? '')
            ) ||
            'Unassigned',
        };
      });

      return {
        ...customer,
        id: custId,
        loadRows,
        loadsCount: bookedLoads.length,
        paidCount,
        pendingCount,
        totalPrice,
        totalTenPct,
        totalSubFromTen,
        paidPrice,
        pendingPrice,
        paidTenPct,
        pendingTenPct,
        paidSubFromTen,
        pendingSubFromTen,
      };
    });

    return rows
      .map((c) => ({
        ...c,
        comment: getCustomerComment(
          c.loadsCount,
          c.paidTenPct,
          c.pendingTenPct
        ),
      }))
      .sort(
        (a, b) =>
          b.loadsCount - a.loadsCount ||
          b.totalPrice - a.totalPrice
      );
  }, [customers, activeLoads, carrierMap, subFactor]);

  const filteredCustomers = useMemo(() => {
    const q = searchCustomer.trim().toLowerCase();

    if (!q) return customerRows;

    return customerRows.filter(
      (c) =>
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.email || '').toLowerCase().includes(q) ||
        String(c.city || '').toLowerCase().includes(q)
    );
  }, [customerRows, searchCustomer]);

  useEffect(() => {
    if (!selectedCustomerId && customerRows.length > 0) {
      setSelectedCustomerId(customerRows[0].id);
    }
  }, [customerRows, selectedCustomerId]);

  const selectedCustomer = useMemo(
    () =>
      customerRows.find((c) => c.id === selectedCustomerId) ||
      customerRows[0] ||
      null,
    [customerRows, selectedCustomerId]
  );

  const visibleLoadRows = useMemo(() => {
    const list = selectedCustomer?.loadRows || [];

    if (paymentTab === 'Paid') {
      return list.filter((r) => r.bucket === 'Paid');
    }

    if (paymentTab === 'Pending') {
      return list.filter((r) => r.bucket === 'Pending');
    }

    return list;
  }, [selectedCustomer, paymentTab]);

  useEffect(() => {
    if (visibleLoadRows.length === 0) {
      setSelectedLoadId('');
      return;
    }

    const exists = visibleLoadRows.some(
      (r) => String(r.load.id) === String(selectedLoadId)
    );

    if (!exists) {
      setSelectedLoadId(String(visibleLoadRows[0].load.id));
    }
  }, [visibleLoadRows, selectedLoadId]);

  const activeLoadRow = useMemo(
    () =>
      visibleLoadRows.find(
        (r) => String(r.load.id) === String(selectedLoadId)
      ) ||
      visibleLoadRows[0] ||
      null,
    [visibleLoadRows, selectedLoadId]
  );

  return (
    <div className="space-y-5">

      {/* Customers Roster */}
      <div
        style={{ backgroundColor: '#ffffff' }}
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="m-0 text-lg font-extrabold text-[#0b1f33]">
              Customer Performance ({filteredCustomers.length})
            </h2>

            <p className="mt-0.5 text-xs text-slate-500">
              Exact payment state shown · Done / Complete → Paid · Other states → Pending · Fixed 10% + {subPct}% of 10%
            </p>
          </div>

          <div className="flex w-full items-center gap-2 sm:w-auto">
            <input
              type="text"
              value={searchCustomer}
              onChange={(e) => setSearchCustomer(e.target.value)}
              placeholder="Search customer..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-[#0b1f33] outline-none focus:border-[#0f766e] sm:w-56"
            />

            <button
              type="button"
              onClick={fetchCustomers}
              className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Refresh
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {loadingCustomers ? (
          <div className="py-8 text-center text-sm text-slate-500">
            Loading customers...
          </div>
        ) : filteredCustomers.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-400">
            No customers found.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCustomers.map((c, idx) => {
              const isSelected = selectedCustomer?.id === c.id;

              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelectedCustomerId(c.id);

                    if (c.loadRows[0]?.load?.id) {
                      setSelectedLoadId(
                        String(c.loadRows[0].load.id)
                      );
                    }
                  }}
                  className={`flex flex-col justify-between rounded-xl border p-4 text-left transition ${
                    isSelected
                      ? 'border-[#0f766e] bg-teal-50/70 ring-2 ring-[#0f766e]/25'
                      : 'border-slate-200 bg-slate-50/40 hover:bg-slate-100/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[#0b1f33] text-[10px] font-black text-white">
                          #{idx + 1}
                        </span>

                        <span className="truncate text-sm font-extrabold text-[#0b1f33]">
                          {c.name}
                        </span>
                      </div>

                      <div className="mt-1 text-xs text-slate-600">
                        <strong>{c.loadsCount}</strong> loads ·{' '}
                        <span className="font-bold text-[#1e3a8a]">
                          ${c.totalPrice.toFixed(2)} total
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-[#0f766e]">
                          10%: ${c.totalTenPct.toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${c.comment.tone}`}
                    >
                      {c.comment.tag}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-semibold">
                    <span className="rounded bg-emerald-50 px-2 py-0.5 text-emerald-700">
                      Paid: ${c.paidPrice.toFixed(2)} (${c.paidTenPct.toFixed(2)})
                    </span>

                    <span className="rounded bg-orange-50 px-2 py-0.5 text-orange-800">
                      Pending: ${c.pendingPrice.toFixed(2)} (${c.pendingTenPct.toFixed(2)})
                    </span>
                  </div>

                  <p className="mt-2.5 mb-0 border-t border-slate-200/70 pt-2 text-xs leading-snug text-slate-600">
                    {c.comment.text}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Customer Details */}
      {selectedCustomer && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">

          {/* Left: Load Inspector */}
          <div
            style={{ backgroundColor: '#ffffff' }}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Load Inspector · {selectedCustomer.name}
                </div>

                <h3 className="m-0 text-base font-extrabold text-[#0b1f33]">
                  {activeLoadRow
                    ? `#${activeLoadRow.load.loadNumber || activeLoadRow.load.load_number || activeLoadRow.load.id}`
                    : 'No Load Selected'}
                </h3>
              </div>

              {activeLoadRow && (
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                    PAYMENT_BADGE[activeLoadRow.paymentState] ||
                    'bg-orange-100 text-orange-900 border-orange-200'
                  }`}
                >
                  {activeLoadRow.paymentState}
                </span>
              )}
            </div>

            {!activeLoadRow ? (
              <div className="py-10 text-center text-sm text-slate-400">
                No loads in {paymentTab} for {selectedCustomer.name}.
              </div>
            ) : (
              <div className="mt-4 space-y-3 text-sm">

                <div className="rounded-xl bg-[#10243e] p-4 text-white">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#fb923c]">
                    Customer: {selectedCustomer.name}
                  </div>

                  <div className="mt-1 text-base font-extrabold">
                    {activeLoadRow.load.origin ||
                      activeLoadRow.load.pickup ||
                      activeLoadRow.load.pickup_location ||
                      '—'}{' '}
                    →{' '}
                    {activeLoadRow.load.destination ||
                      activeLoadRow.load.delivery ||
                      activeLoadRow.load.delivery_location ||
                      '—'}
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                    <span>Carrier: {activeLoadRow.carrierName}</span>
                    <span>Payment: {activeLoadRow.paymentState}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">

                  <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3">
                    <div className="text-[10px] font-bold uppercase text-indigo-700">
                      Total Load Price
                    </div>

                    <div className="mt-0.5 text-base font-extrabold tabular-nums text-[#1e3a8a]">
                      ${activeLoadRow.price.toFixed(2)}
                    </div>
                  </div>

                  <div className="rounded-lg border border-teal-200 bg-teal-50/70 p-3">
                    <div className="text-[10px] font-bold uppercase text-[#0f766e]">
                      10% Load Share
                    </div>

                    <div className="mt-0.5 text-base font-extrabold tabular-nums text-[#0f766e]">
                      ${activeLoadRow.tenPct.toFixed(2)}
                    </div>
                  </div>

                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
                    <div className="text-[10px] font-bold uppercase text-emerald-700">
                      Paid Price (10%)
                    </div>

                    <div className="mt-0.5 text-xs font-extrabold tabular-nums text-emerald-800">
                      ${activeLoadRow.paidPrice.toFixed(2)} (${activeLoadRow.paidTenPct.toFixed(2)})
                    </div>
                  </div>

                  <div className="rounded-lg border border-orange-200 bg-orange-50/60 p-3">
                    <div className="text-[10px] font-bold uppercase text-orange-700">
                      Pending Price (10%)
                    </div>

                    <div className="mt-0.5 text-xs font-extrabold tabular-nums text-[#ea580c]">
                      ${activeLoadRow.pendingPrice.toFixed(2)} (${activeLoadRow.pendingTenPct.toFixed(2)})
                    </div>
                  </div>
                </div>

                {/* Percentage Input - Visible Above Load Status */}
                <div
                  style={{
                    display: 'flex',
                    visibility: 'visible',
                    width: '100%',
                    minHeight: '48px',
                    alignItems: 'center',
                  }}
                  className="!flex !visible w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-300 bg-gray-50 px-3.5 py-3 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor="above-status-pct-input"
                      className="font-bold text-gray-700"
                    >
                      New % of ${activeLoadRow.tenPct.toFixed(2)}:
                    </label>

                    <input
                      id="above-status-pct-input"
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      value={subPctInput}
                      onChange={(e) => setSubPctInput(e.target.value)}
                      placeholder="e.g. 20"
                      style={{
                        display: 'block',
                        visibility: 'visible',
                        width: '80px',
                        minWidth: '80px',
                        height: '32px',
                        opacity: 1,
                      }}
                      className="!block !visible w-20 rounded border border-gray-400 bg-white px-2 py-1 text-xs font-extrabold text-gray-900 outline-none focus:border-gray-600"
                    />

                    <span className="font-bold text-gray-700">%</span>
                  </div>

                  <div className="text-sm font-extrabold tabular-nums text-gray-900">
                    ${(activeLoadRow.tenPct * clampPct(subPctInput) / 100).toFixed(2)}
                  </div>
                </div>

                {/* Load Status */}
                <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs">
                  <span className="font-semibold text-slate-500">
                    Load Status
                  </span>

                  <span
                    className={`rounded-full border px-2.5 py-0.5 font-bold ${
                      STATUS_BADGE[activeLoadRow.load.status] ||
                      'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {activeLoadRow.load.status || 'Pending'}
                  </span>
                </div>

              </div>
            )}
          </div>

          {/* Right: Loads Table */}
          <div
            style={{ backgroundColor: '#ffffff' }}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="m-0 text-base font-extrabold text-[#0b1f33]">
                  {selectedCustomer.name} — Loads ({visibleLoadRows.length})
                </h3>

                <p className="mt-0.5 text-xs text-slate-500">
                  Total:{' '}
                  <strong className="text-[#1e3a8a]">
                    ${selectedCustomer.totalPrice.toFixed(2)}
                  </strong>{' '}
                  · 10%:{' '}
                  <strong className="text-[#0f766e]">
                    ${selectedCustomer.totalTenPct.toFixed(2)}
                  </strong>{' '}
                  · {subPct}% of 10%:{' '}
                  <strong className="text-purple-900">
                    ${selectedCustomer.totalSubFromTen.toFixed(2)}
                  </strong>
                </p>
              </div>

              <div className="flex items-center gap-1.5 rounded-lg bg-slate-100 p-1 text-xs font-bold">
                {[
                  { key: 'All', label: `All (${selectedCustomer.loadsCount})` },
                  { key: 'Paid', label: `Paid (${selectedCustomer.paidCount})` },
                  { key: 'Pending', label: `Pending (${selectedCustomer.pendingCount})` },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setPaymentTab(tab.key)}
                    className={`rounded-md px-3 py-1 transition ${
                      paymentTab === tab.key
                        ? 'bg-[#0b1f33] text-white'
                        : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#101D35] text-xs font-bold uppercase tracking-wider text-white">
                    <th className="px-4 py-3">Load #</th>
                    <th className="px-4 py-3">Lane</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">10%</th>
                    <th className="px-4 py-3">{subPct}% of 10%</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {visibleLoadRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-6 text-center text-slate-400"
                      >
                        No loads in {paymentTab} for {selectedCustomer.name}.
                      </td>
                    </tr>
                  ) : (
                    visibleLoadRows.map((row) => {
                      const isActive =
                        String(row.load.id) ===
                        String(activeLoadRow?.load?.id);

                      return (
                        <tr
                          key={row.load.id}
                          onClick={() =>
                            setSelectedLoadId(String(row.load.id))
                          }
                          className={`cursor-pointer transition ${
                            isActive
                              ? 'bg-teal-50/80'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="whitespace-nowrap px-4 py-3 font-extrabold text-[#0b1f33]">
                            #{row.load.loadNumber ||
                              row.load.load_number ||
                              row.load.id}
                          </td>

                          <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                            {row.load.origin ||
                              row.load.pickup ||
                              row.load.pickup_location ||
                              '—'}{' '}
                            →{' '}
                            {row.load.destination ||
                              row.load.delivery ||
                              row.load.delivery_location ||
                              '—'}
                          </td>

                          <td className="whitespace-nowrap px-4 py-3">
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                                PAYMENT_BADGE[row.paymentState] ||
                                'bg-orange-100 text-orange-900 border-orange-200'
                              }`}
                            >
                              {row.paymentState}
                            </span>
                          </td>

                          <td className="whitespace-nowrap px-4 py-3">
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                                STATUS_BADGE[row.load.status] ||
                                'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {row.load.status || 'Pending'}
                            </span>
                          </td>

                          <td className="whitespace-nowrap px-4 py-3 font-extrabold tabular-nums text-[#1e3a8a]">
                            ${row.price.toFixed(2)}
                          </td>

                          <td className="whitespace-nowrap px-4 py-3 font-bold tabular-nums text-[#0f766e]">
                            ${row.tenPct.toFixed(2)}
                          </td>

                          <td className="whitespace-nowrap px-4 py-3 font-bold tabular-nums text-purple-900">
                            ${row.subFromTen.toFixed(2)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

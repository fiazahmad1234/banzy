import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { supabase } from '../lib/supabase';

const emptyForm = {
  loadNumber: '',
  loadDate: new Date().toISOString().slice(0, 10),
  pickup: '',
  delivery: '',
  customerId: '',
  customerName: '',
  carrierId: '',
  equipment: '',
  rate: '',
  dispatchFee: '',
  paymentMethod: '',
  accountDetails: '',
  paymentStatus: 'Pending',
  status: 'Booked',
};

const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100';

const STATUS_OPTIONS = ['Booked', 'In Transit', 'Delivered', 'Cancelled'];
const PAYMENT_STATUS_OPTIONS = ['Pending', 'Done', 'Complete', 'Cancel'];

const paymentBadgeCls = (st) => {
  switch (st) {
    case 'Done':
    case 'Complete':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'Cancel':
      return 'bg-red-100 text-red-800 border-red-200';
    default:
      return 'bg-orange-100 text-orange-900 border-orange-200';
  }
};

const statusBadgeCls = (st) => {
  switch (st) {
    case 'Delivered':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'In Transit':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'Cancelled':
      return 'bg-red-50 text-red-700 border-red-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
};

export default function LoadsPage() {
  const {
    loads,
    carriers,
    createLoad,
    editLoad,
    removeLoad,
    addPayment,
    addLoadDoc,
    removeLoadDoc,
    authorize,
    csrfToken,
  } = useStore();

  const [params] = useSearchParams();
  const [customers, setCustomers] = useState([]);
  const [q, setQ] = useState(params.get('q') || '');
  const [statusFilter, setStatusFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [detailId, setDetailId] = useState(null);
  const [highlightedId, setHighlightedId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payNote, setPayNote] = useState('');
  const [docName, setDocName] = useState('');
  const listRef = useRef(null);

  useEffect(() => {
    const loadCustomers = async () => {
      if (!supabase) return;
      const { data, error: err } = await supabase
        .from('customers')
        .select('id, name, city')
        .order('created_at', { ascending: false });
      if (!err && data) {
        setCustomers(data);
      }
    };
    loadCustomers();
  }, []);

  useEffect(() => {
    setQ(params.get('q') || '');
  }, [params]);

  useEffect(() => {
    if (!highlightedId) return;
    const t = setTimeout(() => setHighlightedId(null), 2500);
    return () => clearTimeout(t);
  }, [highlightedId]);

  const getCustomerName = (l) => {
    if (l.customerName) return l.customerName;
    if (!l.customerId) return '—';
    const found = customers.find((cust) => String(cust.id) === String(l.customerId));
    return found ? found.name : '—';
  };

  const getCarrier = (carrierId) =>
    carriers.find((c) => String(c.id) === String(carrierId));

  const getCarrierName = (c) =>
    c?.carrierName || c?.company || (c?.id != null ? `Carrier #${c.id}` : '—');

  const getCarrierLabel = (l) => {
    const c = getCarrier(l.carrierId);
    return l.carrierName || c?.carrierName || c?.company || '—';
  };

  const paidSum = (l) => (l.payments || []).reduce((s, p) => s + Number(p.amount || 0), 0);

  const payStatus = (l) => {
    if (l.paymentStatus && PAYMENT_STATUS_OPTIONS.includes(l.paymentStatus)) {
      return l.paymentStatus;
    }
    if (l.paymentStatus === 'Paid') return 'Complete';
    return Number(l.dispatchFee || 0) > 0 && paidSum(l) >= Number(l.dispatchFee)
      ? 'Complete'
      : 'Pending';
  };

  const filtered = loads.filter((l) => {
    const c = getCarrier(l.carrierId);
    const mq =
      !q.trim() ||
      [
        l.loadNumber,
        getCustomerName(l),
        l.pickup,
        l.delivery,
        l.equipment,
        l.paymentMethod,
        l.carrierName,
        c?.carrierName,
        c?.company,
      ].some((v) => String(v || '').toLowerCase().includes(q.toLowerCase()));
    const ms = !statusFilter || l.status === statusFilter;
    const mp = !paymentFilter || payStatus(l) === paymentFilter;
    return mq && ms && mp;
  });

  const handleCustomerChange = (e) => {
    const custId = e.target.value;
    const found = customers.find((cust) => String(cust.id) === String(custId));
    setForm((prev) => ({
      ...prev,
      customerId: custId,
      customerName: found ? found.name : '',
    }));
  };

  const handleEditClick = (l) => {
    setError('');
    setEditingId(l.id);
    setForm({
      loadNumber: l.loadNumber ?? '',
      loadDate: l.loadDate ?? new Date().toISOString().slice(0, 10),
      pickup: l.pickup ?? '',
      delivery: l.delivery ?? '',
      customerId: l.customerId != null ? String(l.customerId) : '',
      customerName: l.customerName ?? '',
      carrierId: l.carrierId != null ? String(l.carrierId) : '',
      equipment: l.equipment ?? '',
      rate: l.rate != null ? String(l.rate) : '',
      dispatchFee: l.dispatchFee != null ? String(l.dispatchFee) : '',
      paymentMethod: l.paymentMethod ?? '',
      accountDetails: l.accountDetails ?? '',
      paymentStatus: payStatus(l),
      status: l.status || 'Booked',
    });
  };

  const handleClearForm = () => {
    setEditingId(null);
    setError('');
    setForm(emptyForm);
  };

  const handleQuickStatusChange = async (l, newStatus) => {
    setError('');
    try {
      await editLoad(l.id, { ...l, status: newStatus }, csrfToken);
      if (editingId === l.id) {
        setForm((prev) => ({ ...prev, status: newStatus }));
      }
      setHighlightedId(l.id);
    } catch (err) {
      setError(err?.message || 'Failed to update status.');
    }
  };

  const handleQuickPaymentStatusChange = async (l, newPaymentStatus) => {
    setError('');
    try {
      await editLoad(l.id, { ...l, paymentStatus: newPaymentStatus }, csrfToken);
      if (editingId === l.id) {
        setForm((prev) => ({ ...prev, paymentStatus: newPaymentStatus }));
      }
      setHighlightedId(l.id);
    } catch (err) {
      setError(err?.message || 'Failed to update payment status.');
    }
  };

  const handleDeleteLoad = async (loadId) => {
    if (!window.confirm('Delete this load?')) return;
    setError('');
    try {
      const r = await removeLoad(loadId, csrfToken);
      if (r?.ok === false) setError(r.error || 'Failed to delete load.');
      if (editingId === loadId) handleClearForm();
      if (detailId === loadId) setDetailId(null);
    } catch (err) {
      setError(err?.message || 'Failed to delete load.');
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError('');

    const selectedCustomer = customers.find(
      (cust) => String(cust.id) === String(form.customerId)
    );
    const selectedCarrier = getCarrier(form.carrierId);
    const rateNum = form.rate === '' ? 0 : Number(form.rate);
    const feeNum =
      form.dispatchFee === ''
        ? Number(((rateNum * Number(selectedCarrier?.dispatchFeePct || 0)) / 100).toFixed(2))
        : Number(form.dispatchFee);

    const payload = {
      ...form,
      customerId: form.customerId || null,
      customerName: selectedCustomer?.name || form.customerName || '',
      carrierName: selectedCarrier?.carrierName || selectedCarrier?.company || '',
      rate: rateNum,
      dispatchFee: feeNum,
      paymentStatus: form.paymentStatus || 'Pending',
      status: form.status || 'Booked',
    };

    try {
      if (editingId) {
        const current = loads.find((item) => item.id === editingId);
        const updated = await editLoad(
          editingId,
          { ...current, ...payload },
          csrfToken
        );
        setHighlightedId(updated?.id ?? editingId);
        setEditingId(null);
      } else {
        const docs = Array.from(e.target.docs?.files || []).map((f, i) => ({
          id: Date.now() + i,
          name: f.name,
          uploadedAt: new Date().toLocaleDateString(),
        }));
        const created = await createLoad({ ...payload, documents: docs }, csrfToken);
        if (created?.id) setHighlightedId(created.id);
        if (e.target.docs) e.target.docs.value = '';
      }

      setForm(emptyForm);
      setQ('');
      setStatusFilter('');
      setPaymentFilter('');

      requestAnimationFrame(() => {
        listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    } catch (err) {
      setError(err?.message || 'Failed to save load.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddPayment = async (e) => {
    e.preventDefault();
    if (!detailLoad || !payAmount) return;
    await addPayment(
      detailLoad.id,
      { amount: Number(payAmount), note: payNote.trim(), date: new Date().toISOString().slice(0, 10) },
      csrfToken
    );
    setPayAmount('');
    setPayNote('');
  };

  const handleAddDoc = async (e) => {
    e.preventDefault();
    if (!detailLoad || !docName.trim()) return;
    await addLoadDoc(
      detailLoad.id,
      { id: Date.now(), name: docName.trim(), uploadedAt: new Date().toLocaleDateString() },
      csrfToken
    );
    setDocName('');
  };

  const downloadDoc = (doc) => {
    const name = typeof doc === 'string' ? doc : doc.name;
    const blob = new Blob([`BENZY LOGISTICS Document: ${name}`], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const detailLoad = loads.find((l) => l.id === detailId);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-4 shadow-sm sm:px-6 sm:py-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-xl font-bold text-slate-900">Loads</h2>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            {filtered.length} {filtered.length === 1 ? 'Load' : 'Loads'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[2fr_1fr_1fr]">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search load #, customer, carrier name, pickup, delivery..."
            className={inputCls}
          />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={inputCls}>
            <option value="">All Statuses</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)} className={inputCls}>
            <option value="">All Payments</option>
            {PAYMENT_STATUS_OPTIONS.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">
            {error}
          </div>
        )}
      </div>

      {(editingId ? authorize('loads', 'edit') : authorize('loads', 'add')) && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-4 shadow-sm sm:px-6 sm:py-5">
          <h3 className="mb-3 mt-0 text-base font-bold text-slate-900">
            {editingId ? 'Edit Load' : 'Add Load'}
          </h3>
          <form onSubmit={onSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select value={form.customerId} onChange={handleCustomerChange} required className={inputCls}>
              <option value="">Select Customer</option>
              {customers.map((cust) => (
                <option key={cust.id} value={String(cust.id)}>
                  {cust.name}{cust.city ? ` (${cust.city})` : ''}
                </option>
              ))}
            </select>

            <select value={form.carrierId} onChange={(e) => setForm({ ...form, carrierId: e.target.value })} required className={inputCls}>
              <option value="">Select Carrier</option>
              {carriers.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {getCarrierName(c)}
                </option>
              ))}
            </select>

            <input placeholder="Load #" value={form.loadNumber} onChange={(e) => setForm({ ...form, loadNumber: e.target.value })} required className={inputCls} />
            <input type="date" value={form.loadDate} onChange={(e) => setForm({ ...form, loadDate: e.target.value })} required className={inputCls} />
            <input placeholder="Pickup" value={form.pickup} onChange={(e) => setForm({ ...form, pickup: e.target.value })} required className={inputCls} />
            <input placeholder="Delivery" value={form.delivery} onChange={(e) => setForm({ ...form, delivery: e.target.value })} required className={inputCls} />
            <input placeholder="Equipment" value={form.equipment} onChange={(e) => setForm({ ...form, equipment: e.target.value })} className={inputCls} />
            <input type="number" step="0.01" placeholder="Rate ($)" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} required className={inputCls} />
            <input type="number" step="0.01" placeholder="Dispatch Fee (blank = auto %)" value={form.dispatchFee} onChange={(e) => setForm({ ...form, dispatchFee: e.target.value })} className={inputCls} />
            <input placeholder="Payment Method" value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })} className={inputCls} />
            <input placeholder="Account Details" value={form.accountDetails} onChange={(e) => setForm({ ...form, accountDetails: e.target.value })} className={inputCls} />
            <select value={form.paymentStatus} onChange={(e) => setForm({ ...form, paymentStatus: e.target.value })} className={inputCls}>
              {PAYMENT_STATUS_OPTIONS.map((p) => (
                <option key={p} value={p}>Payment: {p}</option>
              ))}
            </select>
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className={inputCls}>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            {!editingId && <input type="file" name="docs" multiple className={inputCls} />}
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {submitting ? 'Saving...' : editingId ? 'Save Changes' : 'Create Load'}
              </button>
              <button
                type="button"
                onClick={handleClearForm}
                className="rounded-lg bg-slate-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700"
              >
                Clear
              </button>
            </div>
          </form>
        </div>
      )}

      <div ref={listRef}>
        <div className="space-y-3 lg:hidden">
          {filtered.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
              No loads match your filters.
            </div>
          ) : (
            filtered.map((l) => {
              const currentPay = payStatus(l);
              const docs = l.documents || [];
              return (
                <div
                  key={l.id}
                  className={`rounded-xl border bg-white p-4 shadow-sm transition ${
                    highlightedId === l.id
                      ? 'border-emerald-400 ring-2 ring-emerald-100'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <div className="text-base font-bold text-slate-900">
                        Load #{l.loadNumber || '—'}
                      </div>
                      <div className="text-xs text-slate-500">{l.loadDate || '—'}</div>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusBadgeCls(
                        l.status || 'Booked'
                      )}`}
                    >
                      {l.status || 'Booked'}
                    </span>
                  </div>

                  <div className="mt-3 space-y-2 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-500">Customer</span>
                      <span className="font-semibold text-orange-600">{getCustomerName(l)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-500">Carrier</span>
                      <span className="text-right font-semibold text-emerald-800">
                        {getCarrierLabel(l)}
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800">
                      {l.pickup || '—'} <span className="mx-1 text-orange-500">→</span> {l.delivery || '—'}
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
                        <div className="text-[11px] text-slate-500">Rate</div>
                        <div className="font-bold text-slate-900">
                          ${Number(l.rate || 0).toFixed(2)}
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
                        <div className="text-[11px] text-slate-500">Dispatch Fee</div>
                        <div className="font-bold text-slate-900">
                          ${Number(l.dispatchFee || 0).toFixed(2)}
                        </div>
                      </div>
                    </div>

                    {(l.equipment || l.paymentMethod || l.accountDetails) && (
                      <div className="flex flex-wrap gap-1.5 pt-1 text-xs text-slate-600">
                        {l.equipment && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5">
                            Eq: {l.equipment}
                          </span>
                        )}
                        {l.paymentMethod && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5">
                            {l.paymentMethod}
                          </span>
                        )}
                        {l.accountDetails && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5">
                            {l.accountDetails}
                          </span>
                        )}
                      </div>
                    )}

                    {docs.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {docs.map((d, idx) => {
                          const label = typeof d === 'string' ? d : d.name;
                          return (
                            <button
                              key={d?.id ?? `${label}-${idx}`}
                              type="button"
                              onClick={() => downloadDoc(d)}
                              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                    {authorize('loads', 'edit') ? (
                      <>
                        <select
                          value={l.status || 'Booked'}
                          onChange={(e) => handleQuickStatusChange(l, e.target.value)}
                          aria-label="Load status"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                        >
                          {STATUS_OPTIONS.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                        <select
                          value={currentPay}
                          onChange={(e) => handleQuickPaymentStatusChange(l, e.target.value)}
                          aria-label="Payment status"
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold ${paymentBadgeCls(
                            currentPay
                          )}`}
                        >
                          {PAYMENT_STATUS_OPTIONS.map((p) => (
                            <option key={p} value={p} className="bg-white text-slate-900">
                              {p}
                            </option>
                          ))}
                        </select>
                      </>
                    ) : (
                      <span
                        className={`col-span-2 rounded-lg border px-2.5 py-1.5 text-center text-xs font-bold ${paymentBadgeCls(
                          currentPay
                        )}`}
                      >
                        Payment: {currentPay}
                      </span>
                    )}
                  </div>

                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setDetailId(l.id)}
                      className="flex-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      Details
                    </button>
                    {authorize('loads', 'edit') && (
                      <button
                        type="button"
                        onClick={() => handleEditClick(l)}
                        className="flex-1 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                      >
                        Edit
                      </button>
                    )}
                    {authorize('loads', 'delete') && (
                      <button
                        type="button"
                        onClick={() => handleDeleteLoad(l.id)}
                        className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm lg:block">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-[#101D35] text-xs font-bold uppercase tracking-wide text-slate-600">
                <th className="px-3.5 py-3 text-whit">Load #</th>
                <th className="px-3.5 py-3">Date</th>
                <th className="px-3.5 py-3">Customer</th>
                <th className="px-3.5 py-3">Carrier</th>
                <th className="px-3.5 py-3">Route</th>
                <th className="px-3.5 py-3">Equipment</th>
                <th className="px-3.5 py-3">Rate</th>
                <th className="px-3.5 py-3">Fee</th>
                <th className="px-3.5 py-3">Method</th>
                <th className="px-3.5 py-3">Account</th>
                <th className="px-3.5 py-3">Payment</th>
                <th className="px-3.5 py-3">Docs</th>
                <th className="px-3.5 py-3">Status</th>
                <th className="px-3.5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={14} className="px-4 py-10 text-center text-sm text-slate-500">
                    No loads match your filters.
                  </td>
                </tr>
              ) : (
                filtered.map((l) => {
                  const currentPay = payStatus(l);
                  return (
                    <tr
                      key={l.id}
                      className={`transition-colors hover:bg-slate-50/80 ${
                        highlightedId === l.id ? 'bg-emerald-50/80' : ''
                      }`}
                    >
                      <td className="whitespace-nowrap px-3.5 py-3 font-semibold text-slate-900">
                        {l.loadNumber || '—'}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 text-slate-600">
                        {l.loadDate || '—'}
                      </td>
                      <td className="px-3.5 py-3 font-semibold text-orange-600">
                        {getCustomerName(l)}
                      </td>
                      <td className="px-3.5 py-3 font-semibold text-emerald-800">
                        {getCarrierLabel(l)}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 text-slate-800">
                        {l.pickup || '—'} <span className="text-orange-500">→</span> {l.delivery || '—'}
                      </td>
                      <td className="px-3.5 py-3 text-slate-600">{l.equipment || '—'}</td>
                      <td className="whitespace-nowrap px-3.5 py-3 font-medium text-slate-900">
                        ${Number(l.rate || 0).toFixed(2)}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 text-slate-700">
                        ${Number(l.dispatchFee || 0).toFixed(2)}
                      </td>
                      <td className="px-3.5 py-3 text-slate-600">{l.paymentMethod || '—'}</td>
                      <td className="px-3.5 py-3 text-slate-600">{l.accountDetails || '—'}</td>
                      <td className="px-3.5 py-3">
                        {authorize('loads', 'edit') ? (
                          <select
                            value={currentPay}
                            onChange={(e) => handleQuickPaymentStatusChange(l, e.target.value)}
                            className={`rounded-lg border px-2 py-1 text-xs font-bold outline-none focus:ring-2 focus:ring-orange-100 ${paymentBadgeCls(
                              currentPay
                            )}`}
                          >
                            {PAYMENT_STATUS_OPTIONS.map((p) => (
                              <option key={p} value={p} className="bg-white text-slate-900">
                                {p}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${paymentBadgeCls(
                              currentPay
                            )}`}
                          >
                            {currentPay}
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-3">
                        {(l.documents || []).length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {l.documents.map((d, idx) => {
                              const label = typeof d === 'string' ? d : d.name;
                              return (
                                <button
                                  key={d?.id ?? `${label}-${idx}`}
                                  type="button"
                                  onClick={() => downloadDoc(d)}
                                  className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-3.5 py-3">
                        {authorize('loads', 'edit') ? (
                          <select
                            value={l.status || 'Booked'}
                            onChange={(e) => handleQuickStatusChange(l, e.target.value)}
                            className={`rounded-lg border px-2 py-1 text-xs font-semibold outline-none focus:ring-2 focus:ring-orange-100 ${statusBadgeCls(
                              l.status || 'Booked'
                            )}`}
                          >
                            {STATUS_OPTIONS.map((s) => (
                              <option key={s} value={s} className="bg-white text-slate-900">
                                {s}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusBadgeCls(
                              l.status || 'Booked'
                            )}`}
                          >
                            {l.status || 'Booked'}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailId(l.id)}
                            className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                          >
                            Details
                          </button>
                          {authorize('loads', 'edit') && (
                            <button
                              type="button"
                              onClick={() => handleEditClick(l)}
                              className="rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                            >
                              Edit
                            </button>
                          )}
                          {authorize('loads', 'delete') && (
                            <button
                              type="button"
                              onClick={() => handleDeleteLoad(l.id)}
                              className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {detailLoad && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Load #{detailLoad.loadNumber}
                </h3>
                <p className="text-xs text-slate-500">
                  {detailLoad.pickup} → {detailLoad.delivery} · {getCustomerName(detailLoad)} ·{' '}
                  {getCarrierLabel(detailLoad)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailId(null)}
                className="rounded-lg bg-slate-200 px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-300"
              >
                Close
              </button>
            </div>

            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs sm:grid-cols-4">
                <div>
                  <span className="block text-slate-500">Rate</span>
                  <strong className="text-slate-900">
                    ${Number(detailLoad.rate || 0).toFixed(2)}
                  </strong>
                </div>
                <div>
                  <span className="block text-slate-500">Dispatch Fee</span>
                  <strong className="text-slate-900">
                    ${Number(detailLoad.dispatchFee || 0).toFixed(2)}
                  </strong>
                </div>
                <div>
                  <span className="block text-slate-500">Paid Sum</span>
                  <strong className="text-slate-900">${paidSum(detailLoad).toFixed(2)}</strong>
                </div>
                <div>
                  <span className="block text-slate-500">Payment</span>
                  <strong className="text-slate-900">{payStatus(detailLoad)}</strong>
                </div>
              </div>

              {addPayment && (
                <form onSubmit={handleAddPayment} className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Payment amount"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className={`${inputCls} sm:max-w-[160px]`}
                  />
                  <input
                    placeholder="Note"
                    value={payNote}
                    onChange={(e) => setPayNote(e.target.value)}
                    className={`${inputCls} flex-1`}
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    Add Payment
                  </button>
                </form>
              )}

              {addLoadDoc && (
                <form onSubmit={handleAddDoc} className="flex flex-col gap-2 sm:flex-row">
                  <input
                    placeholder="Document name (e.g. ratecon.pdf)"
                    value={docName}
                    onChange={(e) => setDocName(e.target.value)}
                    className={`${inputCls} flex-1`}
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    Add Doc
                  </button>
                </form>
              )}

              <div className="space-y-1.5">
                <div className="text-xs font-bold uppercase text-slate-500">Documents</div>
                {(detailLoad.documents || []).length === 0 ? (
                  <p className="text-xs text-slate-400">No documents attached.</p>
                ) : (
                  (detailLoad.documents || []).map((doc, idx) => {
                    const label = typeof doc === 'string' ? doc : doc.name;
                    return (
                      <div
                        key={doc?.id ?? `${label}-${idx}`}
                        className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
                      >
                        <span className="font-medium text-slate-800">{label}</span>
                        <div className="flex gap-3">
                          <button
                            type="button"
                            onClick={() => downloadDoc(doc)}
                            className="font-semibold text-emerald-700 hover:underline"
                          >
                            Download
                          </button>
                          {removeLoadDoc && doc?.id != null && (
                            <button
                              type="button"
                              onClick={() => removeLoadDoc(detailLoad.id, doc.id, csrfToken)}
                              className="font-semibold text-red-600 hover:underline"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
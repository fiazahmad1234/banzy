import React, { useState, useEffect, useRef } from 'react';
import { useStore } from '../context/StoreContext';
import { supabase } from '../lib/supabase';

const emptyCarrier = {
  customerId: '',
  customerName: '',
  mc: '',
  dot: '',
  company: '',
  carrierName: '',
  phone: '',
  email: '',
  equipment: '',
  length: '',
  weightCapacity: '',
  dispatchFeePct: 10,
  notes: '',
};

const inputCls =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-[#101D35] outline-none transition focus:border-[#F97316] focus:ring-2 focus:ring-orange-100';

const formatDateTime = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function CarriersPage() {
  const {
    carriers,
    createCarrier,
    editCarrier,
    removeCarrier,
    authorize,
    csrfToken,
  } = useStore();

  const [customers, setCustomers] = useState([]);
  const [q, setQ] = useState('');
  const [form, setForm] = useState(emptyCarrier);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [highlightedId, setHighlightedId] = useState(null);
  const fileInputRef = useRef(null);
  const tableRef = useRef(null);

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
    if (!highlightedId) return;
    const t = setTimeout(() => setHighlightedId(null), 2500);
    return () => clearTimeout(t);
  }, [highlightedId]);

  const getCustomerName = (c) => {
    if (c.customerName) return c.customerName;
    if (!c.customerId) return '—';
    const found = customers.find((cust) => String(cust.id) === String(c.customerId));
    return found ? found.name : '—';
  };

  const filtered = carriers.filter((c) => {
    if (!q.trim()) return true;
    const needle = q.toLowerCase();
    return [
      getCustomerName(c),
      c.mc,
      c.dot,
      c.company,
      c.carrierName,
      c.phone,
      c.email,
      c.equipment,
      c.notes,
    ].some((v) => String(v || '').toLowerCase().includes(needle));
  });

  const handleCustomerSelect = (e) => {
    const custId = e.target.value;
    const found = customers.find((cust) => String(cust.id) === String(custId));
    setForm((prev) => ({
      ...prev,
      customerId: custId,
      customerName: found ? found.name : '',
    }));
  };

  const handleFileChange = (e) => {
    setSelectedFiles(Array.from(e.target.files || []));
  };

  const handleRemoveSelectedFile = (index) => {
    const next = selectedFiles.filter((_, i) => i !== index);
    setSelectedFiles(next);
    if (fileInputRef.current) {
      const dt = new DataTransfer();
      next.forEach((f) => dt.items.add(f));
      fileInputRef.current.files = dt.files;
    }
  };

  const handleEditClick = (c) => {
    setError('');
    setEditingId(c.id);
    setSelectedFiles([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setForm({
      customerId: c.customerId != null ? String(c.customerId) : '',
      customerName: getCustomerName(c) === '—' ? '' : getCustomerName(c),
      mc: c.mc ?? '',
      dot: c.dot ?? '',
      company: c.company ?? '',
      carrierName: c.carrierName ?? '',
      phone: c.phone ?? '',
      email: c.email ?? '',
      equipment: c.equipment ?? '',
      length: c.length ?? '',
      weightCapacity: c.weightCapacity ?? '',
      dispatchFeePct: c.dispatchFeePct ?? 10,
      notes: c.notes ?? '',
    });
  };

  const handleClear = () => {
    setEditingId(null);
    setForm(emptyCarrier);
    setSelectedFiles([]);
    setError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDeleteClick = async (carrierId) => {
    if (!window.confirm('Delete this carrier?')) return;
    setDeletingId(carrierId);
    setError('');
    try {
      const r = await removeCarrier(carrierId, csrfToken);
      if (r?.ok === false) {
        setError(r.error || 'Failed to delete carrier.');
      } else if (editingId === carrierId) {
        handleClear();
      }
    } catch (err) {
      setError(err?.message || 'Failed to delete carrier.');
    } finally {
      setDeletingId(null);
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError('');

    const nowIso = new Date().toISOString();
    const docs = selectedFiles.map((f) => f.name);
    const matchedCustomer = customers.find(
      (cust) => String(cust.id) === String(form.customerId)
    );
    const resolvedCustomerName = matchedCustomer?.name || form.customerName.trim();

    const payload = {
      ...form,
      customerId: form.customerId || null,
      customerName: resolvedCustomerName,
      mc: form.mc.trim(),
      dot: form.dot.trim(),
      company: form.company.trim(),
      carrierName: form.carrierName.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      equipment: form.equipment.trim(),
      length: form.length.trim(),
      weightCapacity: form.weightCapacity.trim(),
      notes: form.notes.trim(),
      dispatchFeePct: form.dispatchFeePct === '' ? 0 : Number(form.dispatchFeePct),
      updatedAt: nowIso,
    };

    try {
      if (editingId) {
        const current = carriers.find((item) => item.id === editingId);
        const mergedDocs = Array.from(new Set([...(current?.documents || []), ...docs]));
        const updated = await editCarrier(
          editingId,
          {
            ...payload,
            createdAt: current?.createdAt || nowIso,
            documents: mergedDocs,
            newDocuments: docs,
          },
          csrfToken
        );
        setHighlightedId(updated?.id ?? editingId);
      } else {
        const created = await createCarrier(
          {
            ...payload,
            createdAt: nowIso,
            documents: docs,
          },
          csrfToken
        );
        if (created?.id) setHighlightedId(created.id);
      }

      handleClear();
      setQ('');

      requestAnimationFrame(() => {
        tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    } catch (err) {
      setError(err?.message || 'Failed to save carrier.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-[10px] border border-slate-200 bg-white px-4 py-4 shadow-sm sm:px-6 sm:py-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-xl font-bold text-[#101D35]">Carriers</h2>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            {filtered.length} {filtered.length === 1 ? 'Carrier' : 'Carriers'}
          </span>
        </div>

        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search sale-man, MC, DOT, company, carrier name, phone, email..."
          className={inputCls}
        />

        {error && (
          <div className="mt-2.5 rounded-lg bg-red-100 px-3.5 py-2.5 text-sm font-semibold text-red-800">
            {error}
          </div>
        )}
      </div>

      {(editingId ? authorize('carriers', 'edit') : authorize('carriers', 'add')) && (
        <div className="rounded-[10px] border border-slate-200 bg-white px-4 py-4 shadow-sm sm:px-6 sm:py-5">
          <h3 className="mb-3 mt-0 text-base font-bold text-[#101D35]">
            {editingId ? 'Edit Carrier' : 'Add Carrier'}
          </h3>

          <form onSubmit={onSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select
              value={form.customerId}
              onChange={handleCustomerSelect}
              className={inputCls}
              aria-label="Select Customer"
            >
              <option value="">Select Customer</option>
              {customers.map((cust) => (
                <option key={cust.id} value={String(cust.id)}>
                  {cust.name}{cust.city ? ` (${cust.city})` : ''}
                </option>
              ))}
            </select>

            <input placeholder="Carrier Name" value={form.carrierName} onChange={(e) => setForm({ ...form, carrierName: e.target.value })} required className={inputCls} />
            <input placeholder="MC" value={form.mc} onChange={(e) => setForm({ ...form, mc: e.target.value })} required className={inputCls} />
            <input placeholder="DOT" value={form.dot} onChange={(e) => setForm({ ...form, dot: e.target.value })} required className={inputCls} />
            <input placeholder="Company" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} required className={inputCls} />
            <input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required className={inputCls} />
            <input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required className={inputCls} />
            <input placeholder="Equipment" value={form.equipment} onChange={(e) => setForm({ ...form, equipment: e.target.value })} required className={inputCls} />
            <input placeholder="Length" value={form.length} onChange={(e) => setForm({ ...form, length: e.target.value })} className={inputCls} />
            <input placeholder="Weight Capacity" value={form.weightCapacity} onChange={(e) => setForm({ ...form, weightCapacity: e.target.value })} className={inputCls} />
            <input type="number" step="0.1" placeholder="Dispatch Fee %" value={form.dispatchFeePct} onChange={(e) => setForm({ ...form, dispatchFeePct: e.target.value })} required className={inputCls} />
            <input placeholder="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={inputCls} />
            <input ref={fileInputRef} type="file" name="docs" multiple onChange={handleFileChange} className={inputCls} />

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {submitting ? 'Saving...' : editingId ? 'Update Carrier' : 'Save Carrier'}
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="rounded-md bg-slate-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700"
              >
                Clear
              </button>
            </div>

            {selectedFiles.length > 0 && (
              <div className="col-span-full rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-[#101D35]">
                  Selected Files ({selectedFiles.length})
                </div>
                <div className="flex flex-wrap gap-2">
                  {selectedFiles.map((file, idx) => (
                    <span
                      key={`${file.name}-${idx}`}
                      className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-[#101D35]"
                    >
                      <span>{file.name}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSelectedFile(idx)}
                        className="font-bold text-red-600 hover:text-red-800"
                        aria-label={`Remove ${file.name}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </form>
        </div>
      )}

      <div ref={tableRef}>
        {/* Mobile & Tablet Cards (< lg) */}
        <div className="space-y-3 lg:hidden">
          {filtered.length === 0 ? (
            <div className="rounded-[10px] border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
              No carriers found.
            </div>
          ) : (
            filtered.map((c) => (
              <div
                key={c.id}
                className={`rounded-[10px] border border-slate-200 bg-white p-4 text-[#101D35] shadow-sm transition hover:bg-orange-50 ${
                  highlightedId === c.id ? 'bg-emerald-50 ring-2 ring-emerald-200' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <div className="text-base font-bold text-emerald-800">
                      {c.carrierName || '—'}
                    </div>
                    <div className="text-xs font-semibold text-slate-700">
                      {c.company || '—'}
                    </div>
                  </div>
                  <span className="rounded-md bg-[#101D35] px-2.5 py-1 text-xs font-bold text-white">
                    {c.dispatchFeePct ?? 0}%
                  </span>
                </div>

                <div className="mt-3 space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">Sale-Man</span>
                    <span className="font-semibold text-orange-600">{getCustomerName(c)}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-md bg-slate-50 px-3 py-2 text-xs">
                      <span className="block text-slate-500">MC</span>
                      <strong className="text-[#101D35]">{c.mc || '—'}</strong>
                    </div>
                    <div className="rounded-md bg-slate-50 px-3 py-2 text-xs">
                      <span className="block text-slate-500">DOT</span>
                      <strong className="text-[#101D35]">{c.dot || '—'}</strong>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-2">
                    <div><span className="text-slate-500">Phone:</span> <strong className="font-medium">{c.phone || '—'}</strong></div>
                    <div className="truncate"><span className="text-slate-500">Email:</span> <strong className="font-medium">{c.email || '—'}</strong></div>
                    <div><span className="text-slate-500">Equipment:</span> <strong className="font-medium">{c.equipment || '—'}</strong></div>
                    <div><span className="text-slate-500">Length / Cap:</span> <strong className="font-medium">{c.length || '—'} · {c.weightCapacity || '—'}</strong></div>
                  </div>
                  {c.notes && (
                    <div className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-700">
                      {c.notes}
                    </div>
                  )}
                  <div className="text-xs text-slate-500">
                    Stored: {formatDateTime(c.createdAt || c.updatedAt)}
                  </div>

                  {(c.documents || []).length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {c.documents.map((doc, i) => (
                        <span
                          key={`${doc}-${i}`}
                          className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-[#101D35]"
                        >
                          {doc}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-3 flex gap-2 border-t border-slate-200 pt-3">
                  {authorize('carriers', 'edit') && (
                    <button
                      type="button"
                      onClick={() => handleEditClick(c)}
                      className="flex-1 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700"
                    >
                      Edit
                    </button>
                  )}
                  {authorize('carriers', 'delete') && (
                    <button
                      type="button"
                      disabled={deletingId === c.id}
                      onClick={() => handleDeleteClick(c.id)}
                      className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
                    >
                      {deletingId === c.id ? '...' : 'Delete'}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table (lg+) */}
        <div className="hidden overflow-x-auto rounded-[10px] border border-slate-200 bg-white shadow-sm lg:block">
          <table className="w-full min-w-[1350px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-[#101D35] font-bold text-white">
                <th className="px-3.5 py-2.5">Sale-Man</th>
                <th className="px-3.5 py-2.5">MC</th>
                <th className="px-3.5 py-2.5">DOT</th>
                <th className="px-3.5 py-2.5">Company</th>
                <th className="px-3.5 py-2.5">Carrier Name</th>
                <th className="px-3.5 py-2.5">Phone</th>
                <th className="px-3.5 py-2.5">Email</th>
                <th className="px-3.5 py-2.5">Equipment</th>
                <th className="px-3.5 py-2.5">Length</th>
                <th className="px-3.5 py-2.5">Weight Cap.</th>
                <th className="px-3.5 py-2.5">Fee %</th>
                <th className="px-3.5 py-2.5">Notes</th>
                <th className="px-3.5 py-2.5">Stored Date</th>
                <th className="px-3.5 py-2.5">Docs</th>
                <th className="px-3.5 py-2.5">Actions</th>
              </tr>
            </thead>

            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={15} className="px-4 py-8 text-center text-sm text-slate-500">
                    No carriers found.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr
                    key={c.id}
                    className={`border-b border-slate-200 text-[#101D35] transition hover:bg-orange-50 ${
                      highlightedId === c.id ? 'bg-emerald-50' : ''
                    }`}
                  >
                    <td className="px-3.5 py-2.5 font-semibold text-orange-600">
                      {getCustomerName(c)}
                    </td>
                    <td className="px-3.5 py-2.5">{c.mc || '—'}</td>
                    <td className="px-3.5 py-2.5">{c.dot || '—'}</td>
                    <td className="px-3.5 py-2.5 font-semibold">{c.company || '—'}</td>
                    <td className="px-3.5 py-2.5 font-semibold text-emerald-800">{c.carrierName || '—'}</td>
                    <td className="px-3.5 py-2.5">{c.phone || '—'}</td>
                    <td className="px-3.5 py-2.5">{c.email || '—'}</td>
                    <td className="px-3.5 py-2.5">{c.equipment || '—'}</td>
                    <td className="px-3.5 py-2.5">{c.length || '—'}</td>
                    <td className="px-3.5 py-2.5">{c.weightCapacity || '—'}</td>
                    <td className="px-3.5 py-2.5">{c.dispatchFeePct ?? 0}%</td>
                    <td className="px-3.5 py-2.5">{c.notes || '—'}</td>
                    <td className="whitespace-nowrap px-3.5 py-2.5 text-xs text-slate-600">
                      {formatDateTime(c.createdAt || c.updatedAt)}
                    </td>
                    <td className="px-3.5 py-2.5">
                      {(c.documents || []).length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {c.documents.map((doc, i) => (
                            <span
                              key={`${doc}-${i}`}
                              className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-[#101D35]"
                            >
                              {doc}
                            </span>
                          ))}
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-2.5">
                      <div className="flex gap-1.5">
                        {authorize('carriers', 'edit') && (
                          <button
                            type="button"
                            onClick={() => handleEditClick(c)}
                            className="rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700"
                          >
                            Edit
                          </button>
                        )}
                        {authorize('carriers', 'delete') && (
                          <button
                            type="button"
                            disabled={deletingId === c.id}
                            onClick={() => handleDeleteClick(c.id)}
                            className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
                          >
                            {deletingId === c.id ? '...' : 'Delete'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
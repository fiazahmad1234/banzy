
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';

const PAGE_SIZE = 500;

const STATUSES = [
  'New',
  'Pending Dispatch',
  'In Progress',
  'Completed',
  'Cancelled',
];

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/10';

const getStatusClass = (status) => {
  const styles = {
    New: 'bg-blue-50 text-blue-700',
    'Pending Dispatch': 'bg-amber-50 text-amber-700',
    'In Progress': 'bg-violet-50 text-violet-700',
    Completed: 'bg-emerald-50 text-emerald-700',
    Cancelled: 'bg-rose-50 text-rose-700',
  };

  return styles[status] || 'bg-slate-100 text-slate-700';
};

const formatDate = (value) => {
  if (!value) return '-';

  return new Date(value).toLocaleString();
};

const getValue = (record, key) => {
  const value = record?.[key];

  if (value === null || value === undefined || value === '') {
    return '-';
  }

  return String(value);
};

export default function Nexora() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selected, setSelected] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [exporting, setExporting] = useState(false);

  const fetchRecords = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      let allRecords = [];
      let from = 0;
      let keepLoading = true;

      while (keepLoading) {
        const { data, error: fetchError } = await supabase
          .from('nexora_submissions')
          .select('*')
          .order('created_at', { ascending: false })
          .range(from, from + PAGE_SIZE - 1);

        if (fetchError) throw fetchError;

        const batch = data || [];
        allRecords = [...allRecords, ...batch];

        if (batch.length < PAGE_SIZE) {
          keepLoading = false;
        } else {
          from += PAGE_SIZE;
        }
      }

      setRecords(allRecords);
    } catch (err) {
      console.error('Fetch error:', err);
      setError(err.message || 'Unable to load submissions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let channel;

    const initialize = async () => {
      const { data, error: authError } = await supabase.auth.getSession();

      if (authError) {
        setError(authError.message);
        setLoading(false);
        return;
      }

      if (!data?.session) {
        setError('Please log in to access the admin dashboard.');
        setLoading(false);
        return;
      }

      await fetchRecords();

      channel = supabase
        .channel('nexora-submissions-live')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'nexora_submissions',
          },
          () => {
            fetchRecords();
          }
        )
        .subscribe();
    };

    initialize();

    return () => {
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [fetchRecords]);

  const updateStatus = async (record, newStatus) => {
    if (!newStatus || newStatus === record.status) return;

    setUpdatingId(record.id);

    try {
      const { data, error: updateError } = await supabase
        .from('nexora_submissions')
        .update({ status: newStatus })
        .eq('id', record.id)
        .select()
        .single();

      if (updateError) throw updateError;

      setRecords((prev) =>
        prev.map((item) => item.id === record.id ? data : item)
      );

      setSelected((prev) =>
        prev?.id === record.id ? data : prev
      );
    } catch (err) {
      console.error('Status update error:', err);
      alert(err.message || 'Status update failed.');
    } finally {
      setUpdatingId(null);
    }
  };

  const deleteRecord = async (record) => {
    const confirmed = window.confirm(
      `Are you sure you want to permanently delete ${record.reference_id || 'this submission'}?`
    );

    if (!confirmed) return;

    setDeletingId(record.id);

    try {
      const { data, error: deleteError } = await supabase
        .from('nexora_submissions')
        .delete()
        .eq('id', record.id)
        .select('id');

      if (deleteError) throw deleteError;

      if (!data?.length) {
        throw new Error('Record was not deleted. Check your database permissions.');
      }

      setRecords((prev) =>
        prev.filter((item) => item.id !== record.id)
      );

      setSelected((prev) =>
        prev?.id === record.id ? null : prev
      );
    } catch (err) {
      console.error('Delete error:', err);
      alert(err.message || 'Unable to delete submission.');
    } finally {
      setDeletingId(null);
    }
  };

  const filteredRecords = useMemo(() => {
    const term = search.toLowerCase().trim();

    return records.filter((record) => {
      const matchesSearch =
        !term ||
        [
          record.reference_id,
          record.company,
          record.contact_name,
          record.phone,
          record.email,
          record.mc_number,
          record.equipment,
          record.origin,
          record.destination,
          record.submission_type,
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(term));

      const matchesCategory =
        category === 'All' ||
        record.submission_type === category.toLowerCase();

      const matchesStatus =
        statusFilter === 'All' ||
        (record.status || 'New') === statusFilter;

      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [records, search, category, statusFilter]);

  const stats = useMemo(() => ({
    total: records.length,
    new: records.filter((r) => !r.status || r.status === 'New').length,
    pending: records.filter((r) => r.status === 'Pending Dispatch').length,
    progress: records.filter((r) => r.status === 'In Progress').length,
    completed: records.filter((r) => r.status === 'Completed').length,
    cancelled: records.filter((r) => r.status === 'Cancelled').length,
  }), [records]);

  const exportCSV = () => {
    if (!filteredRecords.length) {
      alert('No records available to export.');
      return;
    }

    setExporting(true);

    try {
      const columns = [
        'reference_id',
        'submission_type',
        'company',
        'contact_name',
        'phone',
        'email',
        'mc_number',
        'equipment',
        'origin',
        'destination',
        'status',
        'created_at',
      ];

      const escapeCSV = (value) => {
        const text = String(value ?? '').replace(/"/g, '""');
        return `"${text}"`;
      };

      const rows = [
        columns.map(escapeCSV).join(','),
        ...filteredRecords.map((record) =>
          columns.map((key) => escapeCSV(record[key])).join(',')
        ),
      ];

      const blob = new Blob(
        ['\uFEFF' + rows.join('\n')],
        { type: 'text/csv;charset=utf-8;' }
      );

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = url;
      link.download = 'nexora-submissions.csv';
      link.click();

      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  const Detail = ({ label, value }) => (
    <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
        {label}
      </p>
      <p className="break-words text-sm font-semibold text-slate-800">
        {value ?? '-'}
      </p>
    </div>
  );

  const statsCards = [
    { label: 'Total Submissions', value: stats.total, color: 'text-slate-900', icon: '📊' },
    { label: 'New', value: stats.new, color: 'text-blue-600', icon: '🆕' },
    { label: 'Pending Dispatch', value: stats.pending, color: 'text-amber-600', icon: '⏳' },
    { label: 'In Progress', value: stats.progress, color: 'text-violet-600', icon: '🚚' },
    { label: 'Completed', value: stats.completed, color: 'text-emerald-600', icon: '✓' },
    { label: 'Cancelled', value: stats.cancelled, color: 'text-rose-600', icon: '✕' },
  ];

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-6 md:px-8">
      <div className="mx-auto max-w-[1600px]">

        {/* Header */}
        <div className="mb-7 flex flex-col justify-between gap-4 rounded-2xl bg-[#0b1f33] p-6 text-white shadow-lg md:flex-row md:items-center">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.25em] text-teal-400">
              Administration
            </p>
            <h1 className="text-2xl font-extrabold md:text-3xl">
              Nexora Logistics
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Submission Management Dashboard
            </p>
          </div>

          <button
            onClick={fetchRecords}
            disabled={loading}
            className="rounded-xl bg-teal-600 px-5 py-3 text-sm font-bold transition hover:bg-teal-500 disabled:opacity-50"
          >
            {loading ? 'Refreshing...' : '↻ Refresh Data'}
          </button>
        </div>

        {/* Statistics */}
        <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {statsCards.map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-bold text-slate-500">
                  {item.label}
                </p>
                <span className="text-xl">{item.icon}</span>
              </div>
              <p className={`text-3xl font-extrabold ${item.color}`}>
                {item.value}
              </p>
            </div>
          ))}
        </div>

        {/* Main Content */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

          <div className="flex flex-col gap-4 border-b border-slate-100 p-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                All Submissions
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {filteredRecords.length} records found
              </p>
            </div>

            <button
              onClick={exportCSV}
              disabled={exporting || !filteredRecords.length}
              className="rounded-xl bg-[#0b1f33] px-5 py-3 text-sm font-bold text-white transition hover:bg-teal-700 disabled:opacity-50"
            >
              {exporting ? 'Exporting...' : '↓ Export CSV'}
            </button>
          </div>

          {/* Filters */}
          <div className="grid grid-cols-1 gap-3 border-b border-slate-100 bg-slate-50 p-5 md:grid-cols-3">
            <input
              type="text"
              placeholder="Search name, email, MC, phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={inputClass}
            />

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={inputClass}
            >
              <option value="All">All Categories</option>
              <option value="dispatch">Dispatch</option>
              <option value="contact">Contact</option>
              <option value="booking">Booking</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={inputClass}
            >
              <option value="All">All Statuses</option>
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>

          {/* Error */}
          {error && (
            <div className="m-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              {error}
            </div>
          )}

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1150px] text-left">
              <thead className="bg-slate-50">
                <tr>
                  {[
                    'Reference',
                    'Category',
                    'Company / Name',
                    'Contact',
                    'Equipment',
                    'Route',
                    'Status',
                    'Date',
                    'Actions',
                  ].map((heading) => (
                    <th
                      key={heading}
                      className="whitespace-nowrap px-4 py-4 text-xs font-extrabold uppercase tracking-wide text-slate-500"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan="9" className="py-16 text-center text-sm text-slate-500">
                      Loading submissions...
                    </td>
                  </tr>
                ) : filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="py-16 text-center text-sm text-slate-500">
                      No submissions found.
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((record) => (
                    <tr key={record.id} className="transition hover:bg-slate-50">

                      <td className="px-4 py-4">
                        <span className="whitespace-nowrap text-sm font-bold text-teal-700">
                          {record.reference_id || record.id?.slice(0, 8)}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold capitalize text-slate-700">
                          {record.submission_type || '-'}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <p className="whitespace-nowrap text-sm font-bold text-slate-800">
                          {record.company || record.contact_name || '-'}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          {record.contact_name || ''}
                        </p>
                      </td>

                      <td className="px-4 py-4">
                        <p className="whitespace-nowrap text-sm text-slate-700">
                          {record.phone || '-'}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          {record.email || ''}
                        </p>
                      </td>

                      <td className="px-4 py-4 text-sm text-slate-600">
                        {record.equipment || '-'}
                      </td>

                      <td className="px-4 py-4 text-sm text-slate-600">
                        <p className="whitespace-nowrap">{record.origin || '-'}</p>
                        <p className="my-1 text-xs text-teal-600">↓</p>
                        <p className="whitespace-nowrap">{record.destination || '-'}</p>
                      </td>

                      {/* Direct Status Update */}
                      <td className="px-4 py-4">
                        <select
                          value={record.status || 'New'}
                          disabled={updatingId === record.id}
                          onChange={(e) => updateStatus(record, e.target.value)}
                          className={`min-w-[145px] cursor-pointer rounded-lg border-0 px-3 py-2 text-xs font-bold outline-none disabled:opacity-50 ${getStatusClass(record.status || 'New')}`}
                        >
                          {STATUSES.map((status) => (
                            <option key={status} value={status}>
                              {status}
                            </option>
                          ))}
                        </select>

                        {updatingId === record.id && (
                          <p className="mt-1 text-xs text-teal-600">
                            Saving...
                          </p>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 text-xs text-slate-500">
                        {formatDate(record.created_at)}
                      </td>

                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setSelected(record)}
                            className="rounded-lg bg-teal-50 px-3 py-2 text-xs font-bold text-teal-700 hover:bg-teal-100"
                          >
                            View
                          </button>

                          <button
                            onClick={() => deleteRecord(record)}
                            disabled={deletingId === record.id}
                            className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-100 disabled:opacity-50"
                          >
                            {deletingId === record.id ? 'Deleting...' : 'Delete'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="border-t border-slate-100 px-5 py-4 text-xs text-slate-500">
            Showing {filteredRecords.length} of {records.length} submissions
          </div>
        </div>

        {/* Details Modal */}
        {selected && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
            onClick={() => setSelected(null)}
          >
            <div
              className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sticky top-0 flex items-center justify-between bg-[#0b1f33] p-5 text-white">
                <div>
                  <h2 className="text-lg font-extrabold">
                    Submission Details
                  </h2>
                  <p className="mt-1 text-xs text-slate-300">
                    {selected.reference_id || selected.id}
                  </p>
                </div>

                <button
                  onClick={() => setSelected(null)}
                  className="rounded-lg bg-white/10 px-3 py-2 text-lg hover:bg-white/20"
                >
                  ×
                </button>
              </div>

              <div className="space-y-6 p-5">

                <div>
                  <h3 className="mb-3 text-sm font-extrabold text-slate-900">
                    Submission Information
                  </h3>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Detail label="Reference ID" value={getValue(selected, 'reference_id')} />
                    <Detail label="Category" value={getValue(selected, 'submission_type')} />
                    <Detail label="Company" value={getValue(selected, 'company')} />
                    <Detail label="Contact Name" value={getValue(selected, 'contact_name')} />
                    <Detail label="Phone" value={getValue(selected, 'phone')} />
                    <Detail label="Email" value={getValue(selected, 'email')} />
                    <Detail label="MC Number" value={getValue(selected, 'mc_number')} />
                    <Detail label="Equipment" value={getValue(selected, 'equipment')} />
                    <Detail label="Origin" value={getValue(selected, 'origin')} />
                    <Detail label="Destination" value={getValue(selected, 'destination')} />
                    <Detail label="Created At" value={formatDate(selected.created_at)} />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 p-4">
                  <label className="mb-2 block text-sm font-bold text-slate-700">
                    Update Submission Status
                  </label>

                  <select
                    value={selected.status || 'New'}
                    disabled={updatingId === selected.id}
                    onChange={(e) => updateStatus(selected, e.target.value)}
                    className={`${inputClass} ${getStatusClass(selected.status || 'New')}`}
                  >
                    {STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>

                  {updatingId === selected.id && (
                    <p className="mt-2 text-xs text-teal-600">
                      Saving status...
                    </p>
                  )}
                </div>

                {/* Complete Form Data */}
                {selected.form_data && (
                  <div>
                    <h3 className="mb-3 text-sm font-extrabold text-slate-900">
                      Complete Form Data
                    </h3>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {Object.entries(selected.form_data).map(([key, value]) => (
                        <Detail
                          key={key}
                          label={key.replace(/_/g, ' ')}
                          value={
                            typeof value === 'object' && value !== null
                              ? JSON.stringify(value)
                              : String(value ?? '-')
                          }
                        />
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4">
                  <button
                    onClick={() => setSelected(null)}
                    className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-600 hover:bg-slate-50"
                  >
                    Close
                  </button>

                  <button
                    onClick={() => deleteRecord(selected)}
                    disabled={deletingId === selected.id}
                    className="rounded-xl bg-rose-600 px-5 py-3 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    {deletingId === selected.id ? 'Deleting...' : 'Delete Submission'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

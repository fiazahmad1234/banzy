import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';

const initialForm = {
  name: '',
  email: '',
  phone: '',
  city: '',
};

export default function CustomersPage() {
  const [customers, setCustomers] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [loads, setLoads] = useState([]);

  const [form, setForm] = useState(initialForm);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [editForm, setEditForm] = useState(initialForm);

  const [search, setSearch] = useState('');
  const [loadSearch, setLoadSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [loadLoading, setLoadLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    fetchCustomers();
  }, []);

  async function fetchCustomers() {
    setLoading(true);
    setError('');

    const { data, error } = await supabase
      .from('customers')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      setError(error.message);
      setCustomers([]);
    } else {
      setCustomers(data || []);
    }

    setLoading(false);
  }

  async function fetchCustomerLoads(customer) {
    setSelectedCustomer(customer);
    setLoads([]);
    setLoadLoading(true);
    setLoadSearch('');
    setStatusFilter('all');
    setDateFrom('');
    setDateTo('');

    const { data, error } = await supabase
      .from('loads')
      .select('*')
      .eq('customer_id', customer.id)
      .order('created_at', { ascending: false });

    if (error) {
      setError(error.message);
      setLoads([]);
    } else {
      setLoads(data || []);
      setError('');
    }

    setLoadLoading(false);
  }

  async function addCustomer(e) {
    e.preventDefault();

    setError('');
    setSuccess('');

    if (!form.name.trim()) {
      setError('Customer name is required.');
      return;
    }

    setSaving(true);

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setError('Please login again before adding a customer.');
      setSaving(false);
      return;
    }

    const { data, error } = await supabase
      .from('customers')
      .insert([
        {
          name: form.name.trim(),
          email: form.email.trim() || null,
          phone: form.phone.trim() || null,
          city: form.city.trim() || null,
          created_by: user.id,
        },
      ])
      .select()
      .single();

    if (error) {
      setError(error.message);
    } else {
      setCustomers(prev => [data, ...prev]);
      setForm(initialForm);
      setSuccess('Customer added successfully.');

      setSelectedCustomer(data);
      setLoads([]);
    }

    setSaving(false);
  }

  function startEditing(customer) {
    setError('');
    setSuccess('');
    setEditingCustomer(customer);
    setEditForm({
      name: customer.name || '',
      email: customer.email || '',
      phone: customer.phone || '',
      city: customer.city || '',
    });
  }

  function cancelEditing() {
    setEditingCustomer(null);
    setEditForm(initialForm);
  }

  async function saveCustomerEdit(e) {
    e.preventDefault();
    if (!editingCustomer) return;

    setError('');
    setSuccess('');

    if (!editForm.name.trim()) {
      setError('Sale-Man name is required.');
      return;
    }

    setUpdating(true);

    const payload = {
      name: editForm.name.trim(),
      email: editForm.email.trim() || null,
      phone: editForm.phone.trim() || null,
      city: editForm.city.trim() || null,
    };

    const { data, error: updateError } = await supabase
      .from('customers')
      .update(payload)
      .eq('id', editingCustomer.id)
      .select()
      .single();

    if (updateError) {
      setError(updateError.message);
    } else {
      setCustomers(prev =>
        prev.map(item => (item.id === editingCustomer.id ? data : item))
      );
      if (selectedCustomer?.id === editingCustomer.id) {
        setSelectedCustomer(data);
      }
      setSuccess(`Updated "${data.name}" successfully.`);
      setEditingCustomer(null);
      setEditForm(initialForm);
    }

    setUpdating(false);
  }

  async function deleteCustomer(customer) {
    setError('');
    setSuccess('');

    const confirmed = window.confirm(
      `Delete "${customer.name}" and all of their linked loads? This cannot be undone.`
    );
    if (!confirmed) return;

    setDeletingId(customer.id);

    // Optional: remove linked loads first if your FK does not have ON DELETE CASCADE.
    const { error: loadsError } = await supabase
      .from('loads')
      .delete()
      .eq('customer_id', customer.id);

    if (loadsError) {
      setError(loadsError.message);
      setDeletingId(null);
      return;
    }

    const { error: deleteError } = await supabase
      .from('customers')
      .delete()
      .eq('id', customer.id);

    if (deleteError) {
      setError(deleteError.message);
    } else {
      setCustomers(prev => prev.filter(item => item.id !== customer.id));
      if (editingCustomer?.id === customer.id) {
        cancelEditing();
      }
      if (selectedCustomer?.id === customer.id) {
        setSelectedCustomer(null);
        setLoads([]);
      }
      setSuccess(`Deleted "${customer.name}" and its linked loads.`);
    }

    setDeletingId(null);
  }

  const filteredCustomers = useMemo(() => {
    const q = search.toLowerCase().trim();

    return customers.filter(customer =>
      [customer.name, customer.email, customer.phone, customer.city].some(value =>
        String(value || '').toLowerCase().includes(q)
      )
    );
  }, [customers, search]);

  const filteredLoads = useMemo(() => {
    const q = loadSearch.toLowerCase().trim();

    return loads.filter(load => {
      const searchable = [
        load.load_number,
        load.load_no,
        load.reference,
        load.pickup,
        load.pickup_location,
        load.delivery,
        load.delivery_location,
        load.status,
      ].map(value => String(value || '').toLowerCase());

      const matchesSearch = !q || searchable.some(value => value.includes(q));
      const status = String(load.status || '').toLowerCase();
      const matchesStatus = statusFilter === 'all' || status === statusFilter.toLowerCase();

      const loadDate = String(load.created_at || load.pickup_date || '').slice(0, 10);
      const matchesFrom = !dateFrom || loadDate >= dateFrom;
      const matchesTo = !dateTo || loadDate <= dateTo;

      return matchesSearch && matchesStatus && matchesFrom && matchesTo;
    });
  }, [loads, loadSearch, statusFilter, dateFrom, dateTo]);

  function display(value) {
    return value === null || value === undefined || value === '' ? '—' : String(value);
  }

  return (
    <div className="w-full bg-white p-4 md:p-6">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Sale-Man</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage Sale Man and their booked loads.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchCustomers}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
        >
          Refresh Sale-Man
        </button>
      </div>

      {/* Stats */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Total Sale-Man</p>
          <h2 className="mt-2 text-3xl font-bold text-slate-900">{customers.length}</h2>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Total Booked Loads</p>
          <h2 className="mt-2 text-3xl font-bold text-slate-900">{loads.length}</h2>
          <p className="mt-1 text-xs text-slate-400">For selected customer</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Filtered Loads</p>
          <h2 className="mt-2 text-3xl font-bold text-orange-600">{filteredLoads.length}</h2>
        </div>
      </div>

      {/* Messages */}
      {error && (
        <div className="mb-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="mb-5 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          {success}
        </div>
      )}

      {/* Add Customer */}
      <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-5 text-lg font-bold text-slate-900">Add New Sale Man</h2>

        <form onSubmit={addCustomer}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Full Name *
              </label>
              <input
                required
                value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })}
                placeholder="Customer name"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-orange-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={e => setForm({ ...form, email: e.target.value })}
                placeholder="customer@email.com"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-orange-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Phone Number
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={e => setForm({ ...form, phone: e.target.value })}
                placeholder="Phone number"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-orange-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">City</label>
              <input
                value={form.city}
                onChange={e => setForm({ ...form, city: e.target.value })}
                placeholder="Customer city"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-orange-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="mt-5 rounded-lg bg-orange-500 px-6 py-2.5 font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? 'Saving...' : '+ Add Customer'}
          </button>
        </form>
      </section>

      {/* Customer List */}
      <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">
            All Sale Man ({filteredCustomers.length})
          </h2>

          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search name, email, phone or city..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-orange-500 sm:max-w-sm"
          />
        </div>

        {loading ? (
          <p className="py-8 text-center text-slate-500">Loading customers...</p>
        ) : filteredCustomers.length === 0 ? (
          <p className="py-8 text-center text-slate-500">No customers found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="p-3">Customer</th>
                  <th className="p-3">Email</th>
                  <th className="p-3">Phone</th>
                  <th className="p-3">City</th>
                  <th className="p-3">Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredCustomers.map(customer => {
                  const isDeleting = deletingId === customer.id;

                  return (
                    <tr
                      key={customer.id}
                      className={`border-b border-slate-100 ${
                        selectedCustomer?.id === customer.id
                          ? 'bg-orange-50'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="p-3 font-semibold text-slate-800">{customer.name}</td>
                      <td className="p-3">{display(customer.email)}</td>
                      <td className="p-3">{display(customer.phone)}</td>
                      <td className="p-3">{display(customer.city)}</td>
                      <td className="p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => fetchCustomerLoads(customer)}
                            className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-orange-500"
                          >
                            View Loads
                          </button>

                          <button
                            type="button"
                            onClick={() => startEditing(customer)}
                            className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-500 hover:text-white"
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => deleteCustomer(customer)}
                            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {isDeleting ? 'Deleting...' : 'Delete'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Edit Modal */}
      {editingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="mb-1 text-lg font-bold text-slate-900">Edit Sale-Man</h2>
            <p className="mb-5 text-sm text-slate-500">
              Update details for <strong>{editingCustomer.name}</strong>.
            </p>

            <form onSubmit={saveCustomerEdit} className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Full Name *
                </label>
                <input
                  required
                  value={editForm.name}
                  onChange={e => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-orange-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Email</label>
                <input
                  type="email"
                  value={editForm.email}
                  onChange={e => setEditForm({ ...editForm, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-orange-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={editForm.phone}
                  onChange={e => setEditForm({ ...editForm, phone: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-orange-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">City</label>
                <input
                  value={editForm.city}
                  onChange={e => setEditForm({ ...editForm, city: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-orange-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={cancelEditing}
                  disabled={updating}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updating}
                  className="rounded-lg bg-orange-500 px-5 py-2 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-60"
                >
                  {updating ? 'Updating...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Load History */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-5">
          <h2 className="text-lg font-bold text-slate-900">Sale-Man Load History</h2>

          {selectedCustomer ? (
            <p className="mt-1 text-sm text-slate-500">
              Loads booked by: <strong>{selectedCustomer.name}</strong>
            </p>
          ) : (
            <p className="mt-1 text-sm text-slate-500">
              Select a sale-man above to view their booked loads.
            </p>
          )}
        </div>

        {selectedCustomer && (
          <>
            {/* Filters */}
            <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              <input
                value={loadSearch}
                onChange={e => setLoadSearch(e.target.value)}
                placeholder="Search load number or route..."
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-orange-500"
              />

              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="booked">Booked</option>
                <option value="dispatched">Dispatched</option>
                <option value="in transit">In Transit</option>
                <option value="delivered">Delivered</option>
                <option value="cancelled">Cancelled</option>
              </select>

              <input
                type="date"
                value={dateFrom}
                onChange={e => setDateFrom(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                title="From date"
              />

              <input
                type="date"
                value={dateTo}
                onChange={e => setDateTo(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                title="To date"
              />
            </div>

            {loadLoading ? (
              <p className="py-8 text-center text-slate-500">Loading customer loads...</p>
            ) : filteredLoads.length === 0 ? (
              <p className="rounded-lg bg-slate-50 py-8 text-center text-slate-500">
                No linked loads found for this customer.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      <th className="p-3">Load Number</th>
                      <th className="p-3">Pickup</th>
                      <th className="p-3">Delivery</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Rate</th>
                      <th className="p-3">Created</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredLoads.map(load => (
                      <tr key={load.id} className="border-b border-slate-100">
                        <td className="p-3 font-semibold">
                          {display(load.load_number || load.load_no || load.reference || load.id)}
                        </td>
                        <td className="p-3">{display(load.pickup || load.pickup_location)}</td>
                        <td className="p-3">
                          {display(load.delivery || load.delivery_location)}
                        </td>
                        <td className="p-3">
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold">
                            {display(load.status)}
                          </span>
                        </td>
                        <td className="p-3">{display(load.rate || load.customer_rate)}</td>
                        <td className="p-3">
                          {load.created_at
                            ? new Date(load.created_at).toLocaleDateString()
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
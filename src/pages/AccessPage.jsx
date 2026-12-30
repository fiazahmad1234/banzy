import React, { useState, useEffect, useMemo } from 'react';
import { useStore, ROLES, MODULES, ACTIONS } from '../context/StoreContext';

const PAGE_SIZE = 10;
const FALLBACK_USD_PKR = 277.87;
const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-[#0f766e] focus:outline-none';

const CALC_BUTTONS = [
  '7', '8', '9', '/',
  '4', '5', '6', '*',
  '1', '2', '3', '-',
  '0', '.', '=', '+',
];

export default function AccessPage() {
  const {
    users,
    currentUser,
    permissions,
    createAccount,
    updateAccount,
    savePermissions,
    logs,
    authorize,
    csrfToken,
  } = useStore();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'Dispatcher',
    commissionPct: 0,
  });
  const [matrix, setMatrix] = useState(() => JSON.parse(JSON.stringify(permissions)));
  const [msg, setMsg] = useState('');
  const [page, setPage] = useState(1);

  // Calculator state
  const [calcExpr, setCalcExpr] = useState('');
  const [calcResult, setCalcResult] = useState('');

  // USD -> PKR Converter state
  const [usdInput, setUsdInput] = useState('1');
  const [pkrRate, setPkrRate] = useState(FALLBACK_USD_PKR);
  const [rateLoading, setRateLoading] = useState(false);
  const [rateStatus, setRateStatus] = useState('Default rate loaded');

  const fetchLiveRate = async () => {
    setRateLoading(true);
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/USD');
      const data = await res.json();
      if (data && data.rates && data.rates.PKR) {
        setPkrRate(Number(data.rates.PKR.toFixed(2)));
        setRateStatus(`Live rate updated (${new Date().toLocaleTimeString()})`);
      } else {
        setRateStatus('Using fallback rate (API format unexpected)');
      }
    } catch {
      setRateStatus('Using fallback rate (unable to reach API)');
    } finally {
      setRateLoading(false);
    }
  };

  useEffect(() => {
    fetchLiveRate();
  }, []);

  useEffect(() => {
    setMatrix(JSON.parse(JSON.stringify(permissions)));
  }, [permissions]);

  const totalPages = Math.max(1, Math.ceil(users.length / PAGE_SIZE));

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const paginatedUsers = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return users.slice(start, start + PAGE_SIZE);
  }, [users, page]);

  const toggle = (role, mod, act) => {
    if (role === 'Super Admin') return;
    setMatrix((prev) => ({
      ...prev,
      [role]: {
        ...prev[role],
        [mod]: { ...prev[role][mod], [act]: !prev[role][mod][act] },
      },
    }));
  };

  // Calculator handlers
  const handleCalcClick = (val) => {
    if (val === '=') {
      if (!calcExpr) return;
      if (!/^[0-9+\-*/.() ]+$/.test(calcExpr)) {
        setCalcResult('Error');
        return;
      }
      try {
        // eslint-disable-next-line no-new-func
        const evaluated = Function(`"use strict"; return (${calcExpr})`)();
        if (Number.isFinite(evaluated)) {
          setCalcResult(String(Number(evaluated.toFixed(6))));
        } else {
          setCalcResult('Error');
        }
      } catch {
        setCalcResult('Error');
      }
      return;
    }
    setCalcExpr((prev) => prev + val);
  };

  const handleCalcClear = () => {
    setCalcExpr('');
    setCalcResult('');
  };

  const handleCalcBackspace = () => {
    setCalcExpr((prev) => prev.slice(0, -1));
  };

  const convertedPkr = useMemo(() => {
    const usd = parseFloat(usdInput);
    const rate = parseFloat(pkrRate);
    if (Number.isNaN(usd) || Number.isNaN(rate)) return '0.00';
    return (usd * rate).toLocaleString('en-PK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }, [usdInput, pkrRate]);

  return (
    <div className="space-y-5">
      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {msg}
        </div>
      )}

      {/* Left: Calculator | Right: USD to PKR Converter */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Calculator */}
        <div
          style={{ backgroundColor: '#ffffff' }}
          className="rounded-xl border border-slate-200 bg-white px-6 py-5 shadow-sm"
        >
          <h2 className="mb-3.5 mt-0 text-xl font-extrabold text-[#0b1f33]">Calculator</h2>

          <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-right">
            <div className="min-h-[20px] break-all text-xs font-medium text-slate-500">
              {calcExpr || '0'}
            </div>
            <div className="mt-1 text-2xl font-extrabold text-[#0b1f33]">
              {calcResult !== '' ? calcResult : calcExpr || '0'}
            </div>
          </div>

          <div className="mb-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCalcClear}
              style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
              className="rounded-lg bg-[#ea580c] px-3 py-2 text-sm font-semibold text-white transition hover:opacity-90"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={handleCalcBackspace}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-[#0b1f33] transition hover:bg-slate-50"
            >
              Backspace
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {CALC_BUTTONS.map((btn) => {
              const isOp = ['/', '*', '-', '+'].includes(btn);
              const isEq = btn === '=';
              return (
                <button
                  key={btn}
                  type="button"
                  onClick={() => handleCalcClick(btn)}
                  style={
                    isEq
                      ? { backgroundColor: '#0f766e', color: '#ffffff' }
                      : isOp
                        ? { backgroundColor: '#0b1f33', color: '#ffffff' }
                        : undefined
                  }
                  className={`rounded-lg py-3 text-base font-bold transition ${
                    isEq
                      ? 'bg-[#0f766e] text-white hover:bg-[#0d9488]'
                      : isOp
                        ? 'bg-[#0b1f33] text-white hover:bg-[#132f4a]'
                        : 'border border-slate-200 bg-slate-50 text-[#0b1f33] hover:bg-slate-100'
                  }`}
                >
                  {btn}
                </button>
              );
            })}
          </div>
        </div>

        {/* USD to PKR Converter */}
        <div
          style={{ backgroundColor: '#ffffff' }}
          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white px-6 py-5 shadow-sm"
        >
          <div>
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <h2 className="m-0 text-xl font-extrabold text-[#0b1f33]">USD to PKR Converter</h2>
              <button
                type="button"
                onClick={fetchLiveRate}
                disabled={rateLoading}
                style={{ backgroundColor: '#0f766e', color: '#ffffff' }}
                className="rounded-lg bg-[#0f766e] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#0d9488] disabled:opacity-60"
              >
                {rateLoading ? 'Updating...' : 'Refresh Rate'}
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Amount in USD ($)
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder="Enter amount in $"
                  value={usdInput}
                  onChange={(e) => setUsdInput(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Exchange Rate (1 USD to PKR)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={pkrRate}
                  onChange={(e) => setPkrRate(e.target.value)}
                  className={inputCls}
                />
                <p className="mt-1 text-xs text-slate-500">{rateStatus}</p>
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-4">
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-800">
              Converted Amount (PKR)
            </div>
            <div className="mt-1 text-3xl font-extrabold text-[#0b1f33]">
              Rs {convertedPkr}
            </div>
          </div>
        </div>
      </div>

      {authorize('access', 'add') && (
        <div
          style={{ backgroundColor: '#ffffff' }}
          className="rounded-xl border border-slate-200 bg-white px-6 py-5 shadow-sm"
        >
          <h2 className="mb-3.5 mt-0 text-xl font-extrabold text-[#0b1f33]">Create Account</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const r = await createAccount(form, csrfToken);
              setMsg(r.ok ? 'Account created.' : r.error);
              if (r.ok) {
                setForm({ name: '', email: '', password: '', role: 'Dispatcher', commissionPct: 0 });
                setPage(1);
              }
            }}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6"
          >
            <input
              placeholder="Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
              className={inputCls}
            />
            <input
              type="email"
              placeholder="Email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
              className={inputCls}
            />
            <input
              type="password"
              placeholder="Password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
              className={inputCls}
            />
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              className={inputCls}
            >
              {ROLES.filter((r) => r !== 'Super Admin' || currentUser.role === 'Super Admin').map(
                (r) => (
                  <option key={r}>{r}</option>
                )
              )}
            </select>
            <input
              type="number"
              step="0.1"
              placeholder="Commission %"
              value={form.commissionPct}
              onChange={(e) => setForm({ ...form, commissionPct: e.target.value })}
              className={inputCls}
            />
            <button
              type="submit"
              style={{ backgroundColor: '#0f766e', color: '#ffffff' }}
              className="rounded-lg bg-[#0f766e] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0d9488]"
            >
              Create
            </button>
          </form>
        </div>
      )}

      <div
        style={{ backgroundColor: '#ffffff' }}
        className="overflow-x-auto rounded-xl border border-slate-200 bg-white px-6 py-5 shadow-sm"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="m-0 text-base font-bold text-[#0b1f33]">Accounts</h3>
          <span className="text-xs font-medium text-slate-500">
            Showing {(page - 1) * PAGE_SIZE + (paginatedUsers.length ? 1 : 0)}–
            {(page - 1) * PAGE_SIZE + paginatedUsers.length} of {users.length}
          </span>
        </div>

        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-[#0b1f33]">
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Comm %</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Reset Password</th>
            </tr>
          </thead>
          <tbody>
            {paginatedUsers.map((u) => (
              <tr key={u.id} className="border-b border-slate-100 hover:bg-slate-50/70">
                <td className="px-4 py-3 font-semibold text-[#0b1f33]">{u.name}</td>
                <td className="px-4 py-3">{u.email}</td>
                <td className="px-4 py-3">
                  <select
                    value={u.role}
                    onChange={async (e) => {
                      const r = await updateAccount(
                        u.id,
                        { role: e.target.value, commissionPct: u.commissionPct, isActive: u.isActive },
                        csrfToken
                      );
                      setMsg(r.ok ? 'Role updated.' : r.error);
                    }}
                    className={inputCls}
                  >
                    {ROLES.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3">
                  <input
                    type="number"
                    step="0.1"
                    defaultValue={u.commissionPct}
                    onBlur={async (e) => {
                      const r = await updateAccount(
                        u.id,
                        { role: u.role, commissionPct: e.target.value, isActive: u.isActive },
                        csrfToken
                      );
                      setMsg(r.ok ? 'Commission updated.' : r.error);
                    }}
                    className={inputCls}
                  />
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={async () => {
                      const r = await updateAccount(
                        u.id,
                        { role: u.role, commissionPct: u.commissionPct, isActive: !u.isActive },
                        csrfToken
                      );
                      setMsg(r.ok ? 'Status updated.' : r.error);
                    }}
                    style={{ backgroundColor: '#0b1f33', color: '#ffffff' }}
                    className="rounded-md bg-[#0b1f33] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    {u.isActive ? 'Active' : 'Deactivated'}
                  </button>
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={async () => {
                      const pw = window.prompt('New password:');
                      if (!pw) return;
                      const r = await updateAccount(
                        u.id,
                        {
                          role: u.role,
                          commissionPct: u.commissionPct,
                          isActive: u.isActive,
                          resetPassword: pw,
                        },
                        csrfToken
                      );
                      setMsg(r.ok ? 'Password reset.' : r.error);
                    }}
                    style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
                    className="rounded-md bg-[#ea580c] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Reset
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {totalPages > 1 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <span className="text-xs text-slate-500">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0b1f33] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Prev
              </button>
              {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setPage(num)}
                  style={
                    num === page ? { backgroundColor: '#0b1f33', color: '#ffffff' } : undefined
                  }
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    num === page
                      ? 'bg-[#0b1f33] text-white'
                      : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {num}
                </button>
              ))}
              <button
                type="button"
                disabled={page === totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0b1f33] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {authorize('access', 'edit') && (
        <div
          style={{ backgroundColor: '#ffffff' }}
          className="overflow-x-auto rounded-xl border border-slate-200 bg-white px-6 py-5 shadow-sm"
        >
          <h3 className="mb-3 mt-0 text-base font-bold text-[#0b1f33]">
            Role Permissions Matrix (View / Add / Edit / Delete / Export)
          </h3>
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-[#0b1f33]">
                <th className="px-3 py-2">Role</th>
                {MODULES.map((m) => (
                  <th key={m} colSpan={5} className="px-3 py-2 capitalize">
                    {m}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROLES.map((r) => (
                <tr key={r} className="border-b border-slate-100">
                  <td className="px-3 py-2 font-bold">{r}</td>
                  {MODULES.map((m) =>
                    ACTIONS.map((a) => (
                      <td key={`${r}-${m}-${a}`} className="px-2 py-2">
                        <input
                          type="checkbox"
                          checked={r === 'Super Admin' ? true : Boolean(matrix[r]?.[m]?.[a])}
                          disabled={r === 'Super Admin'}
                          onChange={() => toggle(r, m, a)}
                          className="h-4 w-4 accent-[#0f766e]"
                        />
                      </td>
                    ))
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          <button
            onClick={async () => {
              const r = await savePermissions(matrix, csrfToken);
              setMsg(r.ok ? 'Permissions saved.' : (r.error || 'Unable to save permissions.'));
            }}
            style={{ backgroundColor: '#0b1f33', color: '#ffffff' }}
            className="mt-3 rounded-lg bg-[#0b1f33] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#132f4a]"
          >
            Save Permissions
          </button>
        </div>
      )}

      <div
        style={{ backgroundColor: '#ffffff' }}
        className="overflow-x-auto rounded-xl border border-slate-200 bg-white px-6 py-5 shadow-sm"
      >
        <h3 className="mb-3 mt-0 text-base font-bold text-[#0b1f33]">Activity Log</h3>
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-[#0b1f33]">
              <th className="px-4 py-3">Time</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id} className="border-b border-slate-100">
                <td className="px-4 py-3">{l.time}</td>
                <td className="px-4 py-3">{l.actor}</td>
                <td className="px-4 py-3">{l.action}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
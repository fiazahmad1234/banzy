import React from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';

export default function Guard({ module, action = 'view', children }) {
  const { currentUser, authorize, loading } = useStore();

  if (loading) return <div className="p-8 text-center text-sm text-slate-500">Loading account…</div>;

  if (!currentUser || currentUser.isActive === false) {
    return <Navigate to="/login" replace />;
  }

  if (module && !authorize(module, action)) {
    return (
      <div
        style={{ backgroundColor: '#ffffff' }}
        className="rounded-xl border border-slate-200 border-t-4 border-t-[#ea580c] bg-white p-6 shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-red-700">
              <span>⛔</span>
              <span>Access Restricted</span>
            </div>
            <h3 className="m-0 text-lg font-extrabold text-[#0b1f33]">
              Permission Denied
            </h3>
            <p className="m-0 text-sm text-slate-600">
              Your current role (<strong className="text-[#0b1f33]">{currentUser.role}</strong>) does
              not have <strong className="text-[#0b1f33]">{action}</strong> access for{' '}
              <strong className="text-[#0b1f33]">{module}</strong>.
            </p>
          </div>

          <Link
            to="/"
            style={{ backgroundColor: '#0b1f33', color: '#ffffff' }}
            className="rounded-lg bg-[#0b1f33] px-4 py-2 text-xs font-semibold text-white no-underline transition hover:bg-[#132f4a]"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return children;
}
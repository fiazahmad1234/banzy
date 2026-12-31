
import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';

export default function Header() {
  const store = useStore();

  const currentUser = store?.currentUser;
  const notifications = Array.isArray(store?.notifications)
    ? store.notifications
    : [];

  const clearNotifications =
    typeof store?.clearNotifications === 'function'
      ? store.clearNotifications
      : () => {};

  const signOut =
    typeof store?.signOut === 'function'
      ? store.signOut
      : () => {};

  const csrfToken = store?.csrfToken || '';

  const [query, setQuery] = useState('');
  const [twLoaded, setTwLoaded] = useState(true);

  const probeRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!probeRef.current) return;

    const computed = window.getComputedStyle(probeRef.current);

    setTwLoaded(
      computed.backgroundColor === 'rgb(15, 118, 110)' ||
      computed.position === 'fixed'
    );
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    navigate(`/loads?q=${encodeURIComponent(query.trim())}`);
  };

  const handleLogout = async () => {
    try {
      await signOut(csrfToken);
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  return (
    <>
  
      {/* Website Switcher - Top Bar */}
      <div className="w-full border-b border-white/10 bg-[#071525] text-white">
        <div className="mx-auto flex max-w-[1560px] flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-7">

          <div className="text-[11px] font-semibold uppercase tracking-[1.5px] text-slate-400">
            Our Platforms
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">


              <a
              href="https://truct.free.nf/?i=1/"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md border border-teal-500/30 bg-teal-500/10 px-3 py-1.5 text-xs font-bold text-teal-300 transition hover:bg-teal-500/20"
            >
              truct infinite ↗
            </a>

            <a
              href="https://email-app-liart-one.vercel.app//"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-teal-400/50 hover:bg-teal-500/10 hover:text-teal-300"
            >
             Email Fatch ↗
            </a>

            <a
              href="https://nexora-logistice.vercel.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md border border-teal-500/30 bg-teal-500/10 px-3 py-1.5 text-xs font-bold text-teal-300 transition hover:bg-teal-500/20"
            >
              Nexora Logistics ↗
            </a>

          </div>
        </div>
      </div>

      {/* Main Header */}
      <header
        style={{ backgroundColor: '#0b1f33', color: '#ffffff' }}
        className="sticky top-0 z-30 w-full border-b border-white/10 shadow-lg"
      >
        <span
          ref={probeRef}
          aria-hidden="true"
          className="pointer-events-none fixed -left-[9999px] h-1 w-1 bg-[#0f766e]"
        />

        <div className="mx-auto flex w-full max-w-[1560px] flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-7">

          {/* Brand */}
          <div className="flex items-center gap-3.5">
            <Link
              to="/"
              className="flex items-center gap-3 text-white no-underline"
            >
              <span
                style={{ backgroundColor: '#0f766e' }}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-xs font-black tracking-wider text-white shadow-inner ring-1 ring-white/20"
              >
                NL
              </span>

              <div className="leading-tight">
                <div className="text-base font-extrabold tracking-wide text-white">
                  NEXORA LOGISTICS
                </div>

                <div className="text-[11px] font-medium text-slate-300">
                  Dispatch, Carrier & Commission Portal
                </div>
              </div>
            </Link>

            <span
              title={twLoaded ? 'Tailwind CSS active' : 'Tailwind CSS fallback'}
              style={{
                backgroundColor: twLoaded
                  ? 'rgba(16, 185, 129, 0.16)'
                  : 'rgba(239, 68, 68, 0.2)',
                color: twLoaded ? '#6ee7b7' : '#fca5a5',
                borderColor: twLoaded
                  ? 'rgba(52, 211, 153, 0.35)'
                  : 'rgba(248, 113, 113, 0.4)',
              }}
              className="hidden items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold sm:inline-flex"
            >
              <span
                style={{
                  backgroundColor: twLoaded ? '#34d399' : '#f87171',
                }}
                className="h-1.5 w-1.5 rounded-full"
              />
              {twLoaded ? 'TW Active' : 'TW Fallback'}
            </span>
          </div>

          {/* Search, Notifications and Profile */}
          <div className="flex w-full flex-wrap items-center justify-end gap-2.5 sm:w-auto">

            <form
              onSubmit={handleSearch}
              className="relative w-full sm:w-64"
            >
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search load #, MC, route..."
                style={{
                  backgroundColor: '#122c46',
                  color: '#ffffff',
                }}
                className="w-full rounded-lg border border-slate-600/60 px-3.5 py-1.5 text-sm placeholder-slate-400 transition focus:border-[#14b8a6] focus:outline-none"
              />
            </form>

            <button
              type="button"
              onClick={clearNotifications}
              title="Clear notifications"
              style={{
                backgroundColor: '#122c46',
                color: '#ffffff',
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold transition hover:bg-[#193b5c]"
            >
              <span>🔔</span>

              <span
                style={{ backgroundColor: '#ea580c' }}
                className="rounded-full px-1.5 py-0.5 text-[11px] font-bold text-white"
              >
                {notifications.length}
              </span>
            </button>

            <div className="hidden items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 md:flex">
              <div
                style={{ backgroundColor: '#0f766e' }}
                className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-white"
              >
                {(currentUser?.name || 'A').charAt(0).toUpperCase()}
              </div>

              <div className="leading-none">
                <div className="text-xs font-semibold text-white">
                  {currentUser?.name || 'Admin'}
                </div>

                <div className="mt-0.5 text-[10px] font-medium text-teal-300">
                  {currentUser?.role || 'Guest'}
                </div>
              </div>
            </div>

            {currentUser && (
              <button
                type="button"
                onClick={handleLogout}
                style={{
                  backgroundColor: '#ea580c',
                  color: '#ffffff',
                }}
                className="rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#c2410c]"
              >
                Logout
              </button>
            )}

          </div>
        </div>
      </header>
    </>
  );
}

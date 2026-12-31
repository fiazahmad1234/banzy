
import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useStore } from '../context/StoreContext';

const TABS = [
  { to: '/', label: 'Dashboard', end: true, module: null },
    { to: '/customers', label: 'Sale-Man', module: 'customers' },
      { to: '/carriers', label: 'Carriers', module: 'carriers' },

  { to: '/loads', label: 'Loads', module: 'loads' },

  { to: '/performance', label: 'Own Performance', module: null },
      { to: '/Nexora', label: 'Nexora', module: 'Nexora' },

  { to: '/access', label: 'Access & Permissions', module: 'access' },

];

export default function NavTabs() {
  const { authorize } = useStore();
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleTabs = TABS.filter((tab) => {
    if (!tab.module) return true;

    return typeof authorize === 'function'
      ? authorize(tab.module, 'view')
      : false;
  });

  return (
    <nav
      style={{
        backgroundColor: '#071524',
        borderBottomColor: 'rgba(148, 163, 184, 0.25)',
      }}
      className="no-print sticky top-[68px] z-20 w-full border-b bg-[#071524] shadow-sm"
    >
      <div className="mx-auto w-full max-w-[1560px] px-4 sm:px-7">

        {/* Desktop Tabs */}
        <div className="hidden items-center justify-between md:flex">
          <div className="flex items-center gap-1 overflow-x-auto">
            {visibleTabs.map((tab) => (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                className={({ isActive }) =>
                  `whitespace-nowrap border-b-[3px] px-4 py-3 text-sm font-semibold no-underline transition ${
                    isActive
                      ? 'border-[#0d9488] bg-[#102b44] text-white'
                      : 'border-transparent text-slate-300 hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                {tab.label}
              </NavLink>
            ))}
          </div>

          <div className="hidden items-center gap-2 text-[11px] font-medium text-slate-400 lg:flex">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span>Dispatch Portal Online</span>
          </div>
        </div>

        {/* Mobile Bar */}
        <div className="flex items-center justify-between py-2.5 md:hidden">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Navigation
          </span>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            style={{
              backgroundColor: '#102b44',
              color: '#ffffff',
            }}
            className="rounded-md border border-white/15 px-3 py-1.5 text-xs font-semibold text-white"
          >
            {mobileOpen ? 'Close ✕' : 'Menu ☰'}
          </button>
        </div>

        {/* Mobile Tabs */}
        {mobileOpen && (
          <div className="flex flex-col gap-1 border-t border-white/10 py-2 md:hidden">
            {visibleTabs.map((tab) => (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `rounded-lg px-3.5 py-2.5 text-sm font-semibold no-underline transition ${
                    isActive
                      ? 'bg-[#0f766e] text-white'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                {tab.label}
              </NavLink>
            ))}
          </div>
        )}

      </div>
    </nav>
  );
}

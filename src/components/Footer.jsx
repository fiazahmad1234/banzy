
import React from 'react';
import { Link } from 'react-router-dom';

const NAV_LINKS = [
  { to: '/', label: 'Dashboard' },
  { to: '/loads', label: 'Loads' },
  { to: '/carriers', label: 'Carriers' },
  { to: '/performance', label: 'Own Performance' },
  { to: '/access', label: 'Access & Permissions' },
];

export default function Footer() {
  return (
    <footer
      style={{ backgroundColor: '#0b1f33', borderTopColor: '#0f766e' }}
      className="no-print mt-12 w-full border-t-[3px] border-[#0f766e] bg-[#0b1f33] text-slate-300"
    >
      <div className="mx-auto grid w-full max-w-[1560px] grid-cols-1 gap-8 px-4 py-9 sm:px-7 md:grid-cols-12">

        {/* Brand + Description */}
        <div className="space-y-3 md:col-span-5">
          <Link to="/" className="inline-flex items-center gap-3 text-white no-underline">
            <span
              style={{ backgroundColor: '#0f766e' }}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0f766e] text-xs font-black tracking-wider text-white ring-1 ring-white/20"
            >
              NL
            </span>

            <div className="leading-tight">
              <div className="text-base font-extrabold tracking-wide text-white">
                NEXORA LOGISTICS
              </div>
              <div className="text-[11px] font-medium text-teal-300">
                Freight &amp; Dispatch Suite
              </div>
            </div>
          </Link>

          <p className="max-w-md text-xs leading-relaxed text-slate-400 sm:text-sm">
            Centralized dispatch operations portal for managing freight loads,
            carrier onboarding, rate confirmations, payment tracking, and
            role-based team commissions.
          </p>
        </div>

        {/* Navigation Links */}
        <div className="space-y-2.5 md:col-span-3">
          <h4 className="m-0 text-xs font-bold uppercase tracking-wider text-white">
            Navigation
          </h4>

          <ul className="m-0 list-none space-y-1.5 p-0 text-sm">
            {NAV_LINKS.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  className="text-slate-300 no-underline transition hover:text-teal-300"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {/* Contact Info */}
        <div className="space-y-2.5 md:col-span-4">
          <h4 className="m-0 text-xs font-bold uppercase tracking-wider text-white">
            Dispatch Support
          </h4>

          <div className="space-y-2 text-sm">
            <div className="flex items-center gap-2">
              <span className="text-teal-400">✉</span>
              <a
                href="mailto:fiazahmad13072@gmail.com"
                className="text-slate-200 no-underline hover:text-teal-300"
              >
                fiazahmad13072@gmail.com
              </a>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-teal-400">☎</span>
              <a
                href="tel:+923067098742"
                className="text-slate-200 no-underline hover:text-teal-300"
              >
                +92 306 7098742
              </a>
            </div>

            <p className="m-0 pt-1 text-xs text-slate-400">
              24/7 Rate Confirmation &amp; Carrier Compliance Desk
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Legal Bar */}
      <div className="border-t border-white/10 bg-[#071524]">
        <div className="mx-auto flex w-full max-w-[1560px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-xs text-slate-400 sm:px-7">
          <div>
            © {new Date().getFullYear()} NEXORA LOGISTICS. All rights reserved.
          </div>

          <div>
            LocalStorage Persistence • CSRF &amp; Role-Guarded
          </div>
        </div>
      </div>
    </footer>
  );
}

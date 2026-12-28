import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import Header from '../components/Header';
import Footer from '../components/Footer';

const DEFAULT_CREDENTIALS = {
  email: 'fiazahmad13072@gmail.com',
  password: '',
};

export default function LoginPage() {
  const { signIn, csrfToken } = useStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();

  const onSubmit = async (e) => {
    e.preventDefault();

    if (loading) return;

    setError('');
    setLoading(true);

    const emailToUse = email.trim() || DEFAULT_CREDENTIALS.email;
    const passwordToUse = password || DEFAULT_CREDENTIALS.password;

    try {
      const result = await signIn(
        emailToUse,
        passwordToUse,
        csrfToken
      );

      if (!result || result.ok === false) {
        setError(
          result?.error || 'Login failed. Please check your credentials.'
        );
        return;
      }

      // Successful login: open dashboard
      navigate('/', { replace: true });
    } catch (err) {
      console.error('Login error:', err);
      setError(err?.message || 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Header />

      <main className="mx-auto my-8 w-full max-w-[480px] flex-1 px-4 sm:px-7">
        <div className="w-full rounded-[10px] border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mt-0 text-xl font-bold text-[#101D35]">
            Sign In
          </h2>

          <div className="mb-5 mt-2 h-1 w-12 rounded-full bg-[#F97316]" />

          {error && (
            <div className="mb-3.5 rounded-lg bg-red-100 px-3.5 py-2.5 text-sm font-semibold text-red-800">
              {error}
            </div>
          )}

          <form onSubmit={onSubmit} className="space-y-4">
            <input
              type="hidden"
              name="_csrf_token"
              value={csrfToken || ''}
            />

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#101D35]">
                Email
              </label>

              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
                autoComplete="username"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-[#101D35] outline-none transition focus:border-[#F97316] focus:ring-2 focus:ring-orange-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#101D35]">
                Password
              </label>

              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required={!DEFAULT_CREDENTIALS.password}
                autoComplete="current-password"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-[#101D35] outline-none transition focus:border-[#F97316] focus:ring-2 focus:ring-orange-100"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-md bg-[#F97316] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#EA580C] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? 'Signing In...' : 'Sign In'}
            </button>
          </form>
        </div>
      </main>

      <Footer />
    </div>
  );
}
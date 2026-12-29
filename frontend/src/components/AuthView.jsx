import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { apiFetch, setSessionToken } from '../lib/api.js';

export default function AuthView({ onAuthSuccess }) {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/signup';
      const body =
        mode === 'login'
          ? { email, password }
          : { username, displayName: displayName || username, email, password };
      const data = await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setSessionToken(data.token);
      onAuthSuccess(data.user);
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen pt-16 grid lg:grid-cols-12 animate-cinema-fade-in">
      {/* Left cinema still */}
      <div className="hidden lg:block lg:col-span-6 relative overflow-hidden bg-[#121216]">
        <img
          src="/images/auth-cinema-lobby.jpg"
          alt="Evening cinema hall"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/25 via-black/35 to-[#0d0d0f]" />
        <div className="absolute bottom-14 left-12 right-12 max-w-md">
          <p className="text-[12px] uppercase tracking-[0.18em] text-[#d9a441] mb-3">
            StreamVerse Membership
          </p>
          <h2 className="font-display text-4xl font-semibold leading-tight text-[#f4f3ef]">
            Every frame deserves a quiet room.
          </h2>
          <p className="text-[14.5px] text-[#c9c6c0] mt-4 leading-relaxed">
            Save films to your list, pick up exactly where you paused, follow studios you admire, and publish your own work.
          </p>
        </div>
      </div>

      {/* Right auth form */}
      <div className="lg:col-span-6 flex items-center justify-center px-5 sm:px-10 py-14">
        <div className="w-full max-w-[420px]">
          <div className="mb-8">
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#f4f3ef]">
              {mode === 'login' ? 'Sign in' : 'Create account'}
            </h1>
            <p className="text-[14px] text-[#9e9b95] mt-2">
              {mode === 'login'
                ? 'Welcome back to your library and viewing history.'
                : 'Join StreamVerse for free and start watching or uploading.'}
            </p>
          </div>

          <div className="flex border-b border-white/[0.1] mb-7">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`pb-3 pr-6 text-[14px] font-medium cursor-pointer border-b-2 transition-colors ${
                mode === 'login'
                  ? 'border-[#d9a441] text-[#f4f3ef]'
                  : 'border-transparent text-[#6b6862] hover:text-[#9e9b95]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError('');
              }}
              className={`pb-3 px-6 text-[14px] font-medium cursor-pointer border-b-2 transition-colors ${
                mode === 'signup'
                  ? 'border-[#d9a441] text-[#f4f3ef]'
                  : 'border-transparent text-[#6b6862] hover:text-[#9e9b95]'
              }`}
            >
              Sign Up
            </button>
          </div>

          <form onSubmit={submit} className="space-y-4">
            {mode === 'signup' && (
              <>
                <div>
                  <label htmlFor="auth-user" className="block text-[12px] uppercase tracking-[0.12em] text-[#9e9b95] mb-1.5">
                    Username
                  </label>
                  <input
                    id="auth-user"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. aarav_films"
                    className="w-full rounded-md bg-[#141418] border border-white/[0.12] focus:border-[#d9a441]/60 focus:outline-none px-4 py-3 text-[14px] text-[#f4f3ef] placeholder:text-[#5c5a55]"
                  />
                </div>
                <div>
                  <label htmlFor="auth-name" className="block text-[12px] uppercase tracking-[0.12em] text-[#9e9b95] mb-1.5">
                    Display Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Aarav Kulkarni"
                    className="w-full rounded-md bg-[#141418] border border-white/[0.12] focus:border-[#d9a441]/60 focus:outline-none px-4 py-3 text-[14px] text-[#f4f3ef] placeholder:text-[#5c5a55]"
                  />
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-[12px] uppercase tracking-[0.12em] text-[#9e9b95] mb-1.5">
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-md bg-[#141418] border border-white/[0.12] focus:border-[#d9a441]/60 focus:outline-none px-4 py-3 text-[14px] text-[#f4f3ef] placeholder:text-[#5c5a55]"
              />
            </div>

            <div>
              <label htmlFor="auth-pw" className="block text-[12px] uppercase tracking-[0.12em] text-[#9e9b95] mb-1.5">
                Password
              </label>
              <input
                id="auth-pw"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full rounded-md bg-[#141418] border border-white/[0.12] focus:border-[#d9a441]/60 focus:outline-none px-4 py-3 text-[14px] text-[#f4f3ef] placeholder:text-[#5c5a55]"
              />
            </div>

            {error && (
              <div className="rounded-md border border-[#c81e2c]/40 bg-[#c81e2c]/10 px-4 py-3 text-[13px] text-[#f5b4ba] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#e05260]" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full mt-2 py-3 rounded-md bg-[#c81e2c] hover:bg-[#dc2636] disabled:opacity-50 text-[#f4f3ef] text-[14px] font-medium cursor-pointer transition-colors"
            >
              {busy
                ? 'Please wait…'
                : mode === 'login'
                ? 'Sign In'
                : 'Create Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

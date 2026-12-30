import { useState } from 'react';
import type { FormEvent } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { User } from '../types';

type AuthMode = 'login' | 'register' | 'claim-admin';

interface AuthViewProps {
  initialMode?: AuthMode;
  onSuccess: (user: User) => void;
  contextMessage?: string;
}

export function AuthView({
  initialMode = 'login',
  onSuccess,
  contextMessage,
}: AuthViewProps) {
  const { login, register, claimAdmin, setupStatus } = useAuth();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canClaimAdmin = Boolean(setupStatus?.adminSetupRequired);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      let user: User;
      if (mode === 'login') {
        user = await login(email, password);
      } else if (mode === 'claim-admin') {
        user = await claimAdmin({ name, email, password });
      } else {
        user = await register({
          name,
          email,
          phone: phone.trim(),
          rollNumber: rollNumber.trim().toUpperCase(),
          password,
        });
      }
      onSuccess(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="max-w-lg mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <div className="mb-8 text-center">
        <p className="text-xs sm:text-sm font-bold uppercase tracking-wider text-[#6C3CE9]">
          Smart Canteen Account
        </p>
        <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold text-[#1C1830]">
          {mode === 'login'
            ? 'Welcome back'
            : mode === 'claim-admin'
              ? 'Set up Admin Access'
              : 'Create student account'}
        </h1>
        <p className="mt-2 text-sm text-[#554E70]">
          {contextMessage ||
            (mode === 'claim-admin'
              ? 'Create the first canteen administrator account. This setup locks permanently once completed.'
              : 'Sign in to reserve break slots, place pre-orders, and track live preparation status.')}
        </p>
      </div>

      {/* Mode tabs */}
      <div className="flex items-center gap-1 p-1.5 bg-[#EDE4FF]/75 rounded-2xl mb-6">
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setError(null);
          }}
          className={`flex-1 py-2.5 text-sm font-semibold rounded-xl transition-all cursor-pointer ${
            mode === 'login' ? 'bg-white text-[#1C1830] shadow-sm' : 'text-[#554E70] hover:text-[#1C1830]'
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('register');
            setError(null);
          }}
          className={`flex-1 py-2.5 text-sm font-semibold rounded-xl transition-all cursor-pointer ${
            mode === 'register' ? 'bg-white text-[#1C1830] shadow-sm' : 'text-[#554E70] hover:text-[#1C1830]'
          }`}
        >
          Register
        </button>
        {canClaimAdmin && (
          <button
            type="button"
            onClick={() => {
              setMode('claim-admin');
              setError(null);
            }}
            className={`flex-1 py-2.5 text-sm font-semibold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
              mode === 'claim-admin' ? 'bg-white text-[#1C1830] shadow-sm' : 'text-[#554E70] hover:text-[#1C1830]'
            }`}
          >
            Admin Setup
          </button>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-3xl bg-white p-6 sm:p-8 border border-[#1C1830]/10 shadow-[0_12px_32px_-16px_rgba(28,24,48,0.2)] space-y-5"
      >
        {mode !== 'login' && (
          <div>
            <label htmlFor="auth-name" className="block text-sm font-semibold text-[#1C1830] mb-1.5">
              Full Name
            </label>
            <input
              id="auth-name"
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={mode === 'claim-admin' ? 'Canteen Manager Name' : 'Ananya Krishnan'}
              className="w-full h-11 px-4 rounded-xl bg-[#FFFFFF] border border-[#1C1830]/15 text-sm text-[#1C1830] placeholder:text-[#7E7796] focus:outline-none focus:border-[#6C3CE9] focus:bg-white"
            />
          </div>
        )}

        <div>
          <label htmlFor="auth-email" className="block text-sm font-semibold text-[#1C1830] mb-1.5">
            {mode === 'claim-admin' ? 'Admin Email Address' : 'College Email'}
          </label>
          <input
            id="auth-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@college.edu"
            className="w-full h-11 px-4 rounded-xl bg-[#FFFFFF] border border-[#1C1830]/15 text-sm text-[#1C1830] placeholder:text-[#7E7796] focus:outline-none focus:border-[#6C3CE9] focus:bg-white"
          />
          {mode === 'login' && setupStatus?.envAdminConfigured && setupStatus.adminEmailHint && (
            <p className="mt-1 text-xs text-[#7E7796]">
              Canteen admins can sign in using {setupStatus.adminEmailHint}.
            </p>
          )}
        </div>

        {mode === 'register' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="auth-phone" className="block text-sm font-semibold text-[#1C1830] mb-1.5">
                Phone Number
              </label>
              <input
                id="auth-phone"
                type="tel"
                required
                minLength={10}
                maxLength={16}
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
                className="w-full h-11 px-4 rounded-xl bg-[#FFFFFF] border border-[#1C1830]/15 text-sm text-[#1C1830] placeholder:text-[#7E7796] focus:outline-none focus:border-[#6C3CE9] focus:bg-white font-mono"
              />
            </div>
            <div>
              <label htmlFor="auth-roll" className="block text-sm font-semibold text-[#1C1830] mb-1.5">
                Student ID / Roll No.
              </label>
              <input
                id="auth-roll"
                type="text"
                required
                minLength={3}
                maxLength={32}
                value={rollNumber}
                onChange={(e) => setRollNumber(e.target.value)}
                placeholder="25CSE042"
                className="w-full h-11 px-4 rounded-xl bg-[#FFFFFF] border border-[#1C1830]/15 text-sm text-[#1C1830] placeholder:text-[#7E7796] focus:outline-none focus:border-[#6C3CE9] focus:bg-white uppercase font-mono"
              />
            </div>
          </div>
        )}

        <div>
          <label htmlFor="auth-password" className="block text-sm font-semibold text-[#1C1830] mb-1.5">
            Password
          </label>
          <input
            id="auth-password"
            type="password"
            required
            minLength={mode === 'login' ? 1 : 8}
            maxLength={128}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === 'login' ? 'Enter your password' : 'Minimum 8 characters'}
            className="w-full h-11 px-4 rounded-xl bg-[#FFFFFF] border border-[#1C1830]/15 text-sm text-[#1C1830] placeholder:text-[#7E7796] focus:outline-none focus:border-[#6C3CE9] focus:bg-white"
          />
        </div>

        {error && (
          <div className="rounded-xl bg-[#FFE4E4] px-4 py-2.5 text-sm text-[#9F1239] font-medium">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full h-12 rounded-xl bg-[#6C3CE9] text-white text-sm font-semibold hover:bg-[#5428CA] disabled:opacity-50 transition-colors cursor-pointer shadow-[0_8px_20px_-8px_rgba(108,60,233,0.6)]"
        >
          {submitting
            ? 'Please wait...'
            : mode === 'login'
              ? 'Sign In'
              : mode === 'claim-admin'
                ? 'Claim Admin Account'
                : 'Create Student Account'}
        </button>

        <div className="pt-3 border-t border-[#1C1830]/10 flex items-center gap-2 text-xs text-[#554E70]">
          <ShieldCheck className="w-4 h-4 text-[#1C1830] shrink-0" />
          <span>
            Each student has an independent account stored securely in the shared canteen database.
          </span>
        </div>
      </form>
    </section>
  );
}

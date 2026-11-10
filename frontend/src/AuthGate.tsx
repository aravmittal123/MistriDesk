import React, { useEffect, useState } from 'react';
import App from './App';
import { ApiError, Me, request } from './services/api/apiClient';

export default function AuthGate() {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [register, setRegister] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    request<Me>('/auth/me').then(setMe).catch(e => { if (!(e instanceof ApiError && e.status === 401)) setError(e.message); }).finally(() => setLoading(false));
    const expired = () => { setMe(null); setError('Your session expired. Sign in again.'); };
    window.addEventListener('session-expired', expired);
    return () => window.removeEventListener('session-expired', expired);
  }, []);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setLoading(true);
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    try { await request(register ? '/auth/register' : '/auth/login', fields); setMe(await request<Me>('/auth/me')); }
    catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }
  if (me) return <App user={me} onLogout={async () => { try { await request('/auth/logout', {}, 'POST'); setMe(null); } catch (e) { setError((e as Error).message); } }} />;
  return <main className="min-h-screen bg-slate-50 flex items-center justify-center p-5">
    <form onSubmit={submit} className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-7 space-y-5">
      <div><p className="text-blue-700 font-semibold">MistriDesk</p><h1 className="text-2xl font-bold mt-2">{register ? 'Set up your workshop' : 'Sign in to your workshop'}</h1></div>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {register && <><label className="block">Your name<input required name="display_name" maxLength={150} autoComplete="name" className="input" /></label>
        <label className="block">Workshop name<input required name="workshop_name" maxLength={150} className="input" /></label></>}
      <label className="block">Email<input required name="email" type="email" autoComplete="username" className="input" /></label>
      <label className="block">Password<input required name="password" type="password" minLength={register ? 12 : 1} maxLength={128} autoComplete={register ? 'new-password' : 'current-password'} className="input" /></label>
      {register && <p className="text-sm text-slate-600">Use at least 12 characters.</p>}
      <button disabled={loading} className="w-full bg-blue-600 text-white rounded-lg py-3 disabled:opacity-50">{loading ? 'Please wait…' : register ? 'Create workshop' : 'Sign in'}</button>
      <button type="button" disabled={loading} onClick={() => { setRegister(!register); setError(''); }} className="text-blue-700">{register ? 'Already registered? Sign in' : 'New workshop? Create an account'}</button>
    </form>
  </main>;
}

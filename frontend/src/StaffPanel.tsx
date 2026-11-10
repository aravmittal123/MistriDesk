import React, { useState } from 'react';
import { request } from './services/api/apiClient';

export default function StaffPanel({ role, onSaved }: { role: string; onSaved: () => Promise<void> }) {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>, path: string) {
    event.preventDefault(); const form = event.currentTarget;
    setBusy(true); setError(''); setMessage('');
    try { await request(path, Object.fromEntries(new FormData(form))); await onSaved(); form.reset(); setMessage('Workshop staff saved.'); }
    catch(e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  return <section className="bg-white p-5 border rounded-xl space-y-4">
    <h2 className="font-bold text-lg">Workshop staff</h2>
    <form onSubmit={e => void submit(e, '/technicians')} className="flex flex-wrap items-end gap-3">
      <label>Technician name<input className="input" name="name" required maxLength={150} /></label>
      <button disabled={busy} className="px-4 py-2 rounded-lg bg-blue-600 text-white">Add technician</button>
    </form>
    {role === 'owner' && <form onSubmit={e => void submit(e, '/memberships')} className="space-y-2">
      <p className="text-sm text-slate-600">Add an existing registered user to this workshop. No invitation email is sent.</p>
      <div className="flex flex-wrap items-end gap-3"><label>Member email<input className="input" name="email" type="email" required /></label>
        <label>Role<select name="role" className="input"><option value="technician">Technician</option><option value="manager">Manager</option></select></label>
        <button disabled={busy} className="px-4 py-2 rounded-lg border">Add workshop member</button></div>
    </form>}
    {message && <p role="status">{message}</p>}{error && <p role="alert" className="text-red-700">{error}</p>}
  </section>;
}

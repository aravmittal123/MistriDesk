import React, { useEffect, useState } from 'react';
import { Item, ServerEstimate, request } from './services/api/apiClient';

export default function EstimateEditor({ estimate, onSaved }: { estimate: ServerEstimate; onSaved: () => Promise<void> }) {
  const [items, setItems] = useState<Item[]>(estimate.items);
  const [tax, setTax] = useState(estimate.tax);
  const [discount, setDiscount] = useState(estimate.discount);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setItems(estimate.items); setTax(estimate.tax); setDiscount(estimate.discount); }, [estimate.id, estimate.version]);
  async function save(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try { await request('/estimates/' + estimate.id, { version: estimate.version,
      items: items.map(({description, category, quantity, unit_price}) => ({description, category, quantity, unit_price})),
      tax, discount }, 'PATCH'); await onSaved(); }
    catch(e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  const change = (index: number, field: keyof Item, value: string) => setItems(rows => rows.map((item, i) => i === index ? {...item, [field]: value} : item));
  return <form onSubmit={save} className="mx-4 my-3 p-5 border rounded-xl bg-white space-y-3">
    <h2 className="font-bold text-lg">Itemized estimate</h2>
    <p className="text-sm text-slate-600">Saving prices creates a draft revision and requires renewed customer approval.</p>
    {items.map((item, index) => <div key={index} className="grid grid-cols-2 lg:grid-cols-5 gap-2">
      <label className="text-xs">Description<input className="input" required maxLength={300} value={item.description} onChange={e => change(index, 'description', e.target.value)} /></label>
      <label className="text-xs">Category<select className="input" value={item.category} onChange={e => change(index, 'category', e.target.value)}><option value="part">Part</option><option value="labour">Labour</option></select></label>
      <label className="text-xs">Quantity<input className="input" type="number" required min="0.001" max="9999" step="0.001" value={item.quantity} onChange={e => change(index, 'quantity', e.target.value)} /></label>
      <label className="text-xs">Unit price (₹)<input className="input" type="number" required min="0" step="0.01" value={item.unit_price} onChange={e => change(index, 'unit_price', e.target.value)} /></label>
      <button type="button" onClick={() => setItems(rows => rows.filter((_, i) => i !== index))}>Remove item</button>
    </div>)}
    <div className="flex flex-wrap items-end gap-3">
      <button type="button" onClick={() => setItems(rows => [...rows, { description: '', category: 'part', quantity: '1', unit_price: '0' }])}>Add estimate item</button>
      <label className="text-xs">Discount (₹)<input className="input" type="number" min="0" step="0.01" value={discount} onChange={e => setDiscount(e.target.value)} /></label>
      <label className="text-xs">Tax amount (₹)<input className="input" type="number" min="0" step="0.01" value={tax} onChange={e => setTax(e.target.value)} /></label>
      <button disabled={busy} className="px-4 py-2 bg-blue-600 text-white rounded-lg">{busy ? 'Saving…' : 'Save estimate revision'}</button>
    </div>
    <p>Saved server total: ₹{Number(estimate.total).toFixed(2)}</p>
    {error && <p role="alert" className="text-red-700">{error}</p>}
  </form>;
}

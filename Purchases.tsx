import { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/context/ToastContext';
import { formatINR, formatDate } from '@/lib/format';

type Supplier = { id: string; name: string; phone: string | null; is_active: boolean };
type Variant = { id: string; sku: string; name: string; products: { name: string } | null };
type Purchase = any;

export default function Purchases() {
  const { toast } = useToast();
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [showSupplier, setShowSupplier] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [p, s, v] = await Promise.all([
      supabase.from('purchases').select('*, suppliers(name), purchase_items(qty, rate, amount, variant_id, product_variants(name, sku))').order('created_at', { ascending: false }).limit(100),
      supabase.from('suppliers').select('*').order('name'),
      supabase.from('product_variants').select('id, sku, name, products(name)').order('sku'),
    ]);
    setPurchases(p.data ?? []);
    setSuppliers((s.data ?? []) as Supplier[]);
    setVariants((v.data ?? []).map((x: any) => ({ ...x, products: Array.isArray(x.products) ? x.products[0] ?? null : x.products })) as Variant[]);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const addSupplier = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const { error } = await supabase.from('suppliers').insert({
      name: fd.get('name') as string,
      phone: (fd.get('phone') as string) || null,
      address: (fd.get('address') as string) || null,
    });
    if (error) toast(error.message, 'error');
    else { toast('Supplier added'); setShowSupplier(false); load(); }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <h1 className="text-2xl font-extrabold">Purchases & Suppliers</h1>
        <div className="flex gap-2">
          <button onClick={() => setShowSupplier(true)} className="btn-secondary py-2.5 text-sm">Add supplier</button>
          <button onClick={() => setShowForm(true)} className="btn-primary py-2.5 text-sm"><Plus size={16} /> Record purchase</button>
        </div>
      </div>

      {loading ? <div className="h-40 rounded-2xl bg-navy-50 animate-pulse" /> : purchases.length === 0 ? (
        <div className="card p-10 text-center text-muted">No purchases recorded yet.</div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm min-w-[680px]">
            <thead>
              <tr className="text-left text-muted border-b border-line">
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Supplier</th>
                <th className="px-4 py-3 font-semibold">Invoice no.</th>
                <th className="px-4 py-3 font-semibold">Items</th>
                <th className="px-4 py-3 font-semibold">Total</th>
                <th className="px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {purchases.map((p) => (
                <tr key={p.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3">{formatDate(p.purchase_date)}</td>
                  <td className="px-4 py-3 font-semibold">{p.suppliers?.name ?? '—'}</td>
                  <td className="px-4 py-3 text-muted">{p.invoice_no ?? '—'}</td>
                  <td className="px-4 py-3 text-muted">
                    {(p.purchase_items ?? []).map((i: any) => `${i.product_variants?.sku ?? ''} × ${i.qty}`).join(', ') || '—'}
                  </td>
                  <td className="px-4 py-3 font-semibold">{formatINR(p.total)}</td>
                  <td className="px-4 py-3">
                    <span className={`badge ${p.status === 'received' ? 'bg-[#E8F5EF] text-success' : p.status === 'cancelled' ? 'bg-red-50 text-danger' : 'bg-brand-50 text-brand-dark'}`}>{p.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showSupplier && (
        <Modal title="Add supplier" onClose={() => setShowSupplier(false)}>
          <form onSubmit={addSupplier} className="grid gap-3">
            <div><label className="label">Name *</label><input name="name" required className="input" /></div>
            <div><label className="label">Phone</label><input name="phone" className="input" /></div>
            <div><label className="label">Address</label><input name="address" className="input" /></div>
            <button className="btn-primary">Save supplier</button>
          </form>
        </Modal>
      )}

      {showForm && (
        <PurchaseForm
          suppliers={suppliers}
          variants={variants}
          onClose={() => setShowForm(false)}
          onSaved={() => { setShowForm(false); load(); }}
        />
      )}
    </div>
  );
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[80] bg-navy/50 grid place-items-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl w-full max-w-md">
        <div className="flex items-center justify-between px-6 py-4 border-b border-line">
          <h2 className="font-extrabold">{title}</h2>
          <button onClick={onClose} className="p-1.5 text-muted hover:text-navy" aria-label="Close"><X size={20} /></button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

function PurchaseForm({ suppliers, variants, onClose, onSaved }: {
  suppliers: Supplier[]; variants: Variant[]; onClose: () => void; onSaved: () => void;
}) {
  const { toast } = useToast();
  const [items, setItems] = useState<{ variant_id: string; qty: number; rate: number }[]>([
    { variant_id: '', qty: 1, rate: 0 },
  ]);
  const [busy, setBusy] = useState(false);

  const subtotal = items.reduce((s, i) => s + i.qty * i.rate, 0);

  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    try {
      const fd = new FormData(e.currentTarget);
      const tax = Number(fd.get('tax_amount')) || 0;
      const other = Number(fd.get('other_charges')) || 0;
      const { data: pur, error: pErr } = await supabase.from('purchases').insert({
        supplier_id: (fd.get('supplier_id') as string) || null,
        invoice_no: (fd.get('invoice_no') as string) || null,
        purchase_date: fd.get('purchase_date') as string,
        subtotal,
        tax_amount: tax,
        other_charges: other,
        total: subtotal + tax + other,
        status: 'received',
      }).select('id').single();
      if (pErr) throw pErr;

      for (const it of items) {
        if (!it.variant_id || it.qty <= 0) continue;
        const { error } = await supabase.from('purchase_items').insert({
          purchase_id: pur.id,
          variant_id: it.variant_id,
          qty: it.qty,
          rate: it.rate,
          amount: it.qty * it.rate,
        });
        if (error) throw error;
        // 'purchase' movement increases stock through the trigger
        const { error: mvErr } = await supabase.from('stock_movements').insert({
          variant_id: it.variant_id,
          move_type: 'purchase',
          qty: it.qty,
          purchase_id: pur.id,
          note: 'Purchase received',
        });
        if (mvErr) throw mvErr;
      }
      toast('Purchase recorded — stock updated');
      onSaved();
    } catch (err: any) {
      toast(String(err.message ?? err).replace(/^.*?error: /i, ''), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Record purchase" onClose={onClose}>
      <form onSubmit={save} className="grid gap-3">
        <div>
          <label className="label">Supplier</label>
          <select name="supplier_id" className="input">
            <option value="">— Select —</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Supplier invoice no.</label><input name="invoice_no" className="input" /></div>
          <div><label className="label">Date</label><input name="purchase_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} className="input" /></div>
        </div>

        <div className="border-t border-line pt-3">
          <label className="label">Items received</label>
          <div className="grid gap-2">
            {items.map((it, i) => (
              <div key={i} className="grid grid-cols-[1fr_70px_90px_32px] gap-2 items-center">
                <select
                  value={it.variant_id}
                  onChange={(e) => {
                    const v = variants.find((x) => x.id === e.target.value);
                    setItems((xs) => xs.map((x, j) => j === i ? { ...x, variant_id: e.target.value, rate: v ? x.rate : x.rate } : x));
                  }}
                  className="input py-2 text-sm"
                >
                  <option value="">Select product…</option>
                  {variants.map((v) => (
                    <option key={v.id} value={v.id}>{v.products?.name} — {v.name} ({v.sku})</option>
                  ))}
                </select>
                <input type="number" min="1" value={it.qty} onChange={(e) => setItems((xs) => xs.map((x, j) => j === i ? { ...x, qty: Number(e.target.value) } : x))} className="input py-2 text-sm" aria-label="Quantity" />
                <input type="number" min="0" value={it.rate || ''} onChange={(e) => setItems((xs) => xs.map((x, j) => j === i ? { ...x, rate: Number(e.target.value) } : x))} className="input py-2 text-sm" placeholder="Rate" aria-label="Rate" />
                {items.length > 1 && (
                  <button type="button" onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))} className="text-danger font-bold" aria-label="Remove line">×</button>
                )}
              </div>
            ))}
          </div>
          <button type="button" onClick={() => setItems((xs) => [...xs, { variant_id: '', qty: 1, rate: 0 }])} className="text-sm font-bold text-brand-dark mt-2 hover:underline">
            + Add another item
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Tax / GST</label><input name="tax_amount" type="number" min="0" defaultValue={0} className="input" /></div>
          <div><label className="label">Other charges</label><input name="other_charges" type="number" min="0" defaultValue={0} className="input" /></div>
        </div>
        <p className="text-sm font-bold text-navy">Subtotal: {formatINR(subtotal)}</p>
        <button disabled={busy} className="btn-primary">{busy ? 'Saving…' : 'Save purchase & add stock'}</button>
      </form>
    </Modal>
  );
}

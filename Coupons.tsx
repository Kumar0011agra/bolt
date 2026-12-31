import { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/context/ToastContext';
import { formatINR } from '@/lib/format';

type Coupon = any;

export default function Coupons() {
  const { toast } = useToast();
  const [rows, setRows] = useState<Coupon[]>([]);
  const [editing, setEditing] = useState<Coupon | 'new' | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase.from('coupons').select('*').order('created_at', { ascending: false });
    setRows(data ?? []);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const toggle = async (c: Coupon) => {
    const { error } = await supabase.from('coupons').update({ is_active: !c.is_active }).eq('id', c.id);
    if (error) toast(error.message, 'error');
    else load();
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from('coupons').delete().eq('id', id);
    if (error) toast(error.message, 'error');
    else { toast('Coupon deleted'); load(); }
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-5">
        <h1 className="text-2xl font-extrabold">Coupons & Offers</h1>
        <button onClick={() => setEditing('new')} className="btn-primary py-2.5 text-sm"><Plus size={16} /> Add coupon</button>
      </div>

      {loading ? <div className="h-40 rounded-2xl bg-navy-50 animate-pulse" /> : rows.length === 0 ? (
        <div className="card p-10 text-center text-muted">No coupons yet. Create your first offer.</div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm min-w-[680px]">
            <thead>
              <tr className="text-left text-muted border-b border-line">
                <th className="px-4 py-3 font-semibold">Code</th>
                <th className="px-4 py-3 font-semibold">Discount</th>
                <th className="px-4 py-3 font-semibold">Min order</th>
                <th className="px-4 py-3 font-semibold">Used</th>
                <th className="px-4 py-3 font-semibold">Valid until</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 font-extrabold text-navy uppercase">{c.code}</td>
                  <td className="px-4 py-3">{c.type === 'percent' ? `${Number(c.value)}%` : formatINR(c.value)}{c.max_discount ? ` (max ${formatINR(c.max_discount)})` : ''}</td>
                  <td className="px-4 py-3 text-muted">{c.min_order_value ? formatINR(c.min_order_value) : '—'}</td>
                  <td className="px-4 py-3">{c.used_count}{c.usage_limit ? ` / ${c.usage_limit}` : ''}</td>
                  <td className="px-4 py-3 text-muted">{c.ends_at ? new Date(c.ends_at).toLocaleDateString('en-IN') : 'No expiry'}</td>
                  <td className="px-4 py-3">
                    <button onClick={() => toggle(c)} className={`badge ${c.is_active ? 'bg-[#E8F5EF] text-success' : 'bg-red-50 text-danger'}`}>
                      {c.is_active ? 'Active' : 'Paused'}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button onClick={() => setEditing(c)} className="text-sm font-bold text-brand-dark hover:underline mr-3">Edit</button>
                    <button onClick={() => remove(c.id)} className="p-1.5 text-muted hover:text-danger inline-block" aria-label="Delete"><Trash2 size={15} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <CouponForm
          coupon={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}
    </div>
  );
}

function CouponForm({ coupon, onClose, onSaved }: {
  coupon: Coupon | null; onClose: () => void; onSaved: () => void;
}) {
  const { toast } = useToast();
  const isNew = !coupon;

  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const payload = {
      code: ((fd.get('code') as string) || '').toUpperCase().trim(),
      type: fd.get('type') as string,
      value: Number(fd.get('value')),
      min_order_value: Number(fd.get('min_order_value')) || 0,
      max_discount: fd.get('max_discount') ? Number(fd.get('max_discount')) : null,
      ends_at: (fd.get('ends_at') as string) ? new Date(fd.get('ends_at') as string + 'T23:59:59').toISOString() : null,
      usage_limit: fd.get('usage_limit') ? Number(fd.get('usage_limit')) : null,
      is_active: true,
    };
    const { error } = isNew
      ? await supabase.from('coupons').insert(payload)
      : await supabase.from('coupons').update(payload).eq('id', coupon!.id);
    if (error) toast(error.message, 'error');
    else { toast('Coupon saved'); onSaved(); }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-navy/50 grid place-items-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl w-full max-w-md">
        <div className="flex items-center justify-between px-6 py-4 border-b border-line">
          <h2 className="font-extrabold">{isNew ? 'Add coupon' : 'Edit coupon'}</h2>
          <button onClick={onClose} className="p-1.5 text-muted hover:text-navy" aria-label="Close"><X size={20} /></button>
        </div>
        <form onSubmit={save} className="p-6 grid sm:grid-cols-2 gap-4">
          <div><label className="label">Code *</label><input name="code" required defaultValue={coupon?.code ?? ''} className="input uppercase" placeholder="WELCOME10" /></div>
          <div>
            <label className="label">Type</label>
            <select name="type" defaultValue={coupon?.type ?? 'percent'} className="input">
              <option value="percent">Percent %</option>
              <option value="flat">Flat ₹</option>
            </select>
          </div>
          <div><label className="label">Value *</label><input name="value" type="number" min="1" required defaultValue={coupon?.value ?? ''} className="input" /></div>
          <div><label className="label">Max discount (₹, for %)</label><input name="max_discount" type="number" min="0" defaultValue={coupon?.max_discount ?? ''} className="input" /></div>
          <div><label className="label">Min order (₹)</label><input name="min_order_value" type="number" min="0" defaultValue={coupon?.min_order_value ?? ''} className="input" /></div>
          <div><label className="label">Usage limit</label><input name="usage_limit" type="number" min="1" defaultValue={coupon?.usage_limit ?? ''} className="input" placeholder="Unlimited" /></div>
          <div className="sm:col-span-2"><label className="label">Valid until</label><input name="ends_at" type="date" defaultValue={coupon?.ends_at?.slice(0, 10) ?? ''} className="input" /></div>
          <div className="sm:col-span-2 flex gap-2 justify-end border-t border-line pt-4">
            <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
            <button className="btn-primary">Save coupon</button>
          </div>
        </form>
      </div>
    </div>
  );
}

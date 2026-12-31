import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/context/ToastContext';
import { formatINR } from '@/lib/format';

type Zone = any;
type StaffRow = any;

export default function Delivery() {
  const { toast } = useToast();
  const [zones, setZones] = useState<Zone[]>([]);
  const [staffRows, setStaffRows] = useState<StaffRow[]>([]);
  const [editing, setEditing] = useState<Zone | 'new' | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [z, s] = await Promise.all([
      supabase.from('delivery_zones').select('*').order('name'),
      supabase.from('profiles').select('id, full_name, phone, is_active, delivery_staff_profile(vehicle_no, is_available, max_orders_per_day)').eq('role', 'staff'),
    ]);
    setZones(z.data ?? []);
    setStaffRows(s.data ?? []);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const saveZone = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const pincodes = ((fd.get('pincodes') as string) || '')
      .split(',').map((s) => s.trim()).filter(Boolean);
    const payload = {
      name: fd.get('name') as string,
      pincodes,
      city: (fd.get('city') as string) || null,
      delivery_fee: Number(fd.get('delivery_fee')) || 0,
      min_order_value: Number(fd.get('min_order_value')) || 0,
      free_delivery_above: fd.get('free_delivery_above') ? Number(fd.get('free_delivery_above')) : null,
      delivery_timings: (fd.get('delivery_timings') as string) || null,
      is_active: fd.get('is_active') === 'on',
    };
    const { error } = editing === 'new'
      ? await supabase.from('delivery_zones').insert(payload)
      : await supabase.from('delivery_zones').update(payload).eq('id', (editing as Zone).id);
    if (error) toast(error.message, 'error');
    else { toast('Delivery area saved'); setEditing(null); load(); }
  };

  const removeZone = async (id: string) => {
    const { error } = await supabase.from('delivery_zones').delete().eq('id', id);
    if (error) toast(error.message, 'error');
    else { toast('Area removed'); load(); }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <h1 className="text-2xl font-extrabold">Delivery Management</h1>
        <button onClick={() => setEditing('new')} className="btn-primary py-2.5 text-sm"><Plus size={16} /> Add delivery area</button>
      </div>

      {/* Zones */}
      {loading ? <div className="h-40 rounded-2xl bg-navy-50 animate-pulse" /> : (
        <div className="grid md:grid-cols-2 gap-3.5">
          {zones.map((z) => (
            <div key={z.id} className="card p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold">{z.name}</h3>
                  <p className="text-xs text-muted">{z.city ?? ''} · Pincodes: {(z.pincodes ?? []).join(', ')}</p>
                </div>
                <span className={`badge ${z.is_active ? 'bg-[#E8F5EF] text-success' : 'bg-red-50 text-danger'}`}>{z.is_active ? 'Active' : 'Paused'}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                <div className="rounded-lg bg-surface p-2">
                  <p className="text-[11px] text-muted">Fee</p>
                  <p className="font-bold text-sm">{formatINR(z.delivery_fee)}</p>
                </div>
                <div className="rounded-lg bg-surface p-2">
                  <p className="text-[11px] text-muted">Min order</p>
                  <p className="font-bold text-sm">{formatINR(z.min_order_value)}</p>
                </div>
                <div className="rounded-lg bg-surface p-2">
                  <p className="text-[11px] text-muted">Free above</p>
                  <p className="font-bold text-sm">{z.free_delivery_above ? formatINR(z.free_delivery_above) : '—'}</p>
                </div>
              </div>
              {z.delivery_timings && <p className="text-xs text-muted mt-2">Timings: {z.delivery_timings}</p>}
              <div className="flex gap-3 mt-3">
                <button onClick={() => setEditing(z)} className="text-sm font-bold text-brand-dark hover:underline">Edit</button>
                <button onClick={() => removeZone(z.id)} className="text-sm font-bold text-danger hover:underline">Remove</button>
              </div>
            </div>
          ))}
          {zones.length === 0 && <div className="card p-8 text-center text-muted md:col-span-2">No delivery areas yet — customers cannot checkout until you add one.</div>}
        </div>
      )}

      {/* Staff */}
      <h2 className="text-xl font-extrabold mt-8 mb-3">Delivery staff</h2>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm min-w-[560px]">
          <thead>
            <tr className="text-left text-muted border-b border-line">
              <th className="px-4 py-3 font-semibold">Name</th>
              <th className="px-4 py-3 font-semibold">Phone</th>
              <th className="px-4 py-3 font-semibold">Vehicle</th>
              <th className="px-4 py-3 font-semibold">Available</th>
              <th className="px-4 py-3 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody>
            {staffRows.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-muted">No delivery staff yet — change a user's role to "Delivery staff" under Customers.</td></tr>
            )}
            {staffRows.map((s) => (
              <tr key={s.id} className="border-b border-line last:border-0">
                <td className="px-4 py-3 font-semibold">{s.full_name || '—'}</td>
                <td className="px-4 py-3 text-muted">{s.phone ?? '—'}</td>
                <td className="px-4 py-3 text-muted">{s.delivery_staff_profile?.vehicle_no ?? '—'}</td>
                <td className="px-4 py-3">{s.delivery_staff_profile?.is_available === false ? 'No' : 'Yes'}</td>
                <td className="px-4 py-3">
                  <span className={`badge ${s.is_active ? 'bg-[#E8F5EF] text-success' : 'bg-red-50 text-danger'}`}>{s.is_active ? 'Active' : 'Blocked'}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-[80] bg-navy/50 grid place-items-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b border-line">
              <h2 className="font-extrabold">{editing === 'new' ? 'Add delivery area' : 'Edit delivery area'}</h2>
              <button onClick={() => setEditing(null)} className="p-1.5 text-muted hover:text-navy" aria-label="Close"><Trash2 size={0} className="hidden" /><span aria-hidden>✕</span></button>
            </div>
            <form onSubmit={saveZone} className="p-6 grid gap-3">
              <div><label className="label">Area name *</label><input name="name" required defaultValue={editing !== 'new' ? editing.name : ''} className="input" placeholder="Anpara" /></div>
              <div><label className="label">Pincodes (comma separated) *</label><input name="pincodes" required defaultValue={editing !== 'new' ? (editing.pincodes ?? []).join(', ') : ''} className="input" placeholder="231225" /></div>
              <div><label className="label">City</label><input name="city" defaultValue={editing !== 'new' ? editing.city ?? '' : ''} className="input" /></div>
              <div className="grid grid-cols-3 gap-2">
                <div><label className="label">Fee ₹</label><input name="delivery_fee" type="number" min="0" defaultValue={editing !== 'new' ? editing.delivery_fee : 30} className="input" /></div>
                <div><label className="label">Min ₹</label><input name="min_order_value" type="number" min="0" defaultValue={editing !== 'new' ? editing.min_order_value : 0} className="input" /></div>
                <div><label className="label">Free ≥ ₹</label><input name="free_delivery_above" type="number" min="0" defaultValue={editing !== 'new' ? editing.free_delivery_above ?? '' : 999} className="input" /></div>
              </div>
              <div><label className="label">Delivery timings</label><input name="delivery_timings" defaultValue={editing !== 'new' ? editing.delivery_timings ?? '' : 'Daily 10 AM – 8 PM'} className="input" /></div>
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" name="is_active" defaultChecked={editing === 'new' ? true : editing.is_active} className="w-4 h-4 accent-[#F28C28]" />
                Active
              </label>
              <div className="flex gap-2 justify-end border-t border-line pt-4">
                <button type="button" onClick={() => setEditing(null)} className="btn-secondary">Cancel</button>
                <button className="btn-primary">Save area</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

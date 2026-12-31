import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { formatINR, formatDate } from '@/lib/format';

export default function Customers() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [p, o] = await Promise.all([
        supabase.from('profiles').select('id, full_name, phone, role, is_active, created_at').order('created_at', { ascending: false }),
        supabase.from('orders').select('user_id, total, status'),
      ]);
      const orders = o.data ?? [];
      setRows((p.data ?? []).map((prof: any) => {
        const mine = orders.filter((x) => x.user_id === prof.id && !['cancelled','payment_failed'].includes(x.status));
        return {
          ...prof,
          orderCount: mine.length,
          spent: mine.reduce((s, x) => s + Number(x.total), 0),
        };
      }));
      setLoading(false);
    })();
  }, []);

  const setRole = async (id: string, role: string) => {
    const { error } = await supabase.from('profiles').update({ role }).eq('id', id);
    if (error) alert(error.message);
    else setRows((rs) => rs.map((r) => r.id === id ? { ...r, role } : r));
  };

  const setActive = async (id: string, is_active: boolean) => {
    const { error } = await supabase.from('profiles').update({ is_active }).eq('id', id);
    if (error) alert(error.message);
    else setRows((rs) => rs.map((r) => r.id === id ? { ...r, is_active } : r));
  };

  return (
    <div>
      <h1 className="text-2xl font-extrabold mb-5">Customers & Roles</h1>
      {loading ? <div className="h-40 rounded-2xl bg-navy-50 animate-pulse" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead>
              <tr className="text-left text-muted border-b border-line">
                <th className="px-4 py-3 font-semibold">Name</th>
                <th className="px-4 py-3 font-semibold">Phone</th>
                <th className="px-4 py-3 font-semibold">Joined</th>
                <th className="px-4 py-3 font-semibold">Orders</th>
                <th className="px-4 py-3 font-semibold">Total spent</th>
                <th className="px-4 py-3 font-semibold">Role</th>
                <th className="px-4 py-3 font-semibold">Active</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 font-semibold">{r.full_name || '—'}</td>
                  <td className="px-4 py-3 text-muted">{r.phone ?? '—'}</td>
                  <td className="px-4 py-3 text-muted">{formatDate(r.created_at)}</td>
                  <td className="px-4 py-3">{r.orderCount}</td>
                  <td className="px-4 py-3 font-semibold">{formatINR(r.spent)}</td>
                  <td className="px-4 py-3">
                    <select value={r.role} onChange={(e) => setRole(r.id, e.target.value)} className="input py-1.5 text-xs w-auto">
                      <option value="customer">Customer</option>
                      <option value="staff">Delivery staff</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => setActive(r.id, !r.is_active)}
                      className={`badge ${r.is_active ? 'bg-[#E8F5EF] text-success' : 'bg-red-50 text-danger'}`}
                    >
                      {r.is_active ? 'Active' : 'Blocked'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-muted mt-3">Roles control access: Admin sees this panel, Delivery staff see the delivery app, Customers shop on the website.</p>
    </div>
  );
}

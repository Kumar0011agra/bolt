import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { formatINR, formatDateTime, STATUS_LABELS } from '@/lib/format';
import { Package, ShoppingCart, Users, AlertTriangle, IndianRupee, Boxes } from 'lucide-react';

export default function Dashboard() {
  const [stats, setStats] = useState({
    revenue: 0, orders: 0, pending: 0, customers: 0,
    lowStock: [] as any[], recent: [] as any[],
    codPending: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [ordersRes, profilesRes, variantsRes, recentRes] = await Promise.all([
        supabase.from('orders').select('id, total, status, payment_method, payment_status, order_no, created_at, profiles(full_name)').order('created_at', { ascending: false }).limit(200),
        supabase.from('profiles').select('id, role').eq('role', 'customer'),
        supabase.from('product_variants').select('id, name, sku, stock_qty, low_stock_threshold, products(name)').order('stock_qty'),
        supabase.from('orders').select('id, order_no, status, total, created_at, profiles(full_name)').order('created_at', { ascending: false }).limit(8),
      ]);
      const orders = ordersRes.data ?? [];
      const valid = orders.filter((o) => !['cancelled', 'payment_failed'].includes(o.status));
      const revenue = valid.reduce((s, o) => s + Number(o.total), 0);
      const codPending = orders
        .filter((o) => o.payment_method === 'cod' && o.payment_status === 'pending' && o.status !== 'cancelled')
        .reduce((s, o) => s + Number(o.total), 0);
      setStats({
        revenue,
        orders: valid.length,
        pending: orders.filter((o) => ['pending', 'confirmed'].includes(o.status)).length,
        customers: profilesRes.data?.length ?? 0,
        codPending,
        lowStock: (variantsRes.data ?? []).filter((v: any) => v.stock_qty <= v.low_stock_threshold).slice(0, 6),
        recent: recentRes.data ?? [],
      });
      setLoading(false);
    })();
  }, []);

  const cards = [
    { icon: IndianRupee, label: 'Revenue (valid orders)', value: formatINR(stats.revenue), tone: 'bg-[#E8F5EF] text-success' },
    { icon: ShoppingCart, label: 'Orders', value: stats.orders, tone: 'bg-brand-50 text-brand-dark' },
    { icon: Package, label: 'Awaiting action', value: stats.pending, tone: 'bg-navy-50 text-navy' },
    { icon: Users, label: 'Customers', value: stats.customers, tone: 'bg-navy-50 text-navy' },
    { icon: IndianRupee, label: 'COD to collect', value: formatINR(stats.codPending), tone: 'bg-brand-50 text-brand-dark' },
  ];

  return (
    <div>
      <h1 className="text-2xl font-extrabold mb-5">Dashboard</h1>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
        {cards.map(({ icon: Icon, label, value, tone }) => (
          <div key={label} className="card p-4">
            <span className={`w-9 h-9 rounded-xl grid place-items-center ${tone}`}><Icon size={18} /></span>
            <p className="text-2xl font-extrabold text-navy mt-2.5">{value}</p>
            <p className="text-xs text-muted mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-4 mt-6">
        {/* Low stock */}
        <section className="card p-5">
          <h2 className="font-bold flex items-center gap-2 mb-3">
            <AlertTriangle size={18} className="text-brand-dark" /> Low stock alerts
          </h2>
          {loading ? <div className="h-24 bg-navy-50 rounded-xl animate-pulse" /> : stats.lowStock.length === 0 ? (
            <p className="text-sm text-muted">All stock levels are healthy.</p>
          ) : (
            <div className="grid gap-2">
              {stats.lowStock.map((v: any) => (
                <div key={v.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0"><b className="line-clamp-1">{v.products?.name}</b> <span className="text-muted">({v.name})</span></span>
                  <span className={`badge shrink-0 ${v.stock_qty === 0 ? 'bg-red-50 text-danger' : 'bg-brand-50 text-brand-dark'}`}>
                    {v.stock_qty === 0 ? 'Out of stock' : `${v.stock_qty} left`}
                  </span>
                </div>
              ))}
              <Link to="/admin/inventory" className="text-sm font-bold text-brand-dark mt-1 hover:underline">Manage inventory →</Link>
            </div>
          )}
        </section>

        {/* Recent orders */}
        <section className="card p-5">
          <h2 className="font-bold flex items-center gap-2 mb-3">
            <Boxes size={18} className="text-brand-dark" /> Recent orders
          </h2>
          {loading ? <div className="h-24 bg-navy-50 rounded-xl animate-pulse" /> : stats.recent.length === 0 ? (
            <p className="text-sm text-muted">No orders yet.</p>
          ) : (
            <div className="grid gap-2">
              {stats.recent.map((o: any) => (
                <div key={o.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0">
                    <b>{o.order_no}</b> <span className="text-muted">· {o.profiles?.full_name ?? 'Customer'}</span>
                    <span className="block text-xs text-muted">{formatDateTime(o.created_at)}</span>
                  </span>
                  <span className="text-right shrink-0">
                    <span className="badge bg-navy-50 text-navy">{STATUS_LABELS[o.status] ?? o.status}</span>
                    <span className="block font-bold mt-1">{formatINR(o.total)}</span>
                  </span>
                </div>
              ))}
              <Link to="/admin/orders" className="text-sm font-bold text-brand-dark mt-1 hover:underline">All orders →</Link>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

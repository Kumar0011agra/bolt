import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Package, ImageOff } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { formatINR, formatDateTime, STATUS_LABELS } from '@/lib/format';

export default function Orders() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) { setLoading(false); return; }
    supabase
      .from('orders')
      .select('id, order_no, status, payment_method, payment_status, total, created_at, order_items(product_name, variant_name, qty, line_total, order_id, id, product_id)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        setOrders(data ?? []);
        setLoading(false);
      });
  }, [user?.id]);

  if (!user) {
    return (
      <div className="container-kb py-16 text-center">
        <Package size={44} className="mx-auto text-navy-200" />
        <h1 className="text-2xl font-extrabold mt-4">Sign in to see your orders</h1>
        <Link to="/login?next=/orders" className="btn-primary mt-6">Sign in</Link>
      </div>
    );
  }

  const statusTone = (s: string) =>
    s === 'delivered' ? 'bg-[#E8F5EF] text-success'
    : ['cancelled', 'payment_failed'].includes(s) ? 'bg-red-50 text-danger'
    : s === 'return_requested' ? 'bg-brand-50 text-brand-dark'
    : 'bg-navy-50 text-navy';

  return (
    <div className="container-kb py-6">
      <h1 className="text-2xl sm:text-3xl font-extrabold mb-5">My Orders</h1>
      {loading ? (
        <div className="grid gap-3">
          {Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-28 rounded-2xl bg-navy-50 animate-pulse" />)}
        </div>
      ) : orders.length === 0 ? (
        <div className="card p-10 text-center">
          <Package size={36} className="mx-auto text-navy-200" />
          <h3 className="font-bold text-lg mt-3">No orders yet</h3>
          <p className="text-sm text-muted mt-1.5">When you place an order it will appear here with live tracking.</p>
          <Link to="/shop" className="btn-primary mt-5">Start shopping</Link>
        </div>
      ) : (
        <div className="grid gap-3.5">
          {orders.map((o) => (
            <Link key={o.id} to={'/order-placed/' + o.id} className="card p-4 sm:p-5 transition hover:border-brand/50">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-extrabold text-navy">{o.order_no}</p>
                  <p className="text-xs text-muted mt-0.5">{formatDateTime(o.created_at)} · {o.payment_method === 'cod' ? 'COD' : 'UPI'}</p>
                </div>
                <div className="text-right">
                  <span className={`badge ${statusTone(o.status)}`}>{STATUS_LABELS[o.status] ?? o.status}</span>
                  <p className="font-bold text-navy mt-1.5">{formatINR(o.total)}</p>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-line flex items-center gap-3">
                <span className="w-11 h-11 rounded-lg bg-navy-50 grid place-items-center shrink-0">
                  <ImageOff size={18} className="text-navy-200" />
                </span>
                <p className="text-sm text-muted line-clamp-1">
                  {o.order_items.map((it: any) => `${it.product_name} × ${it.qty}`).join(', ')}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

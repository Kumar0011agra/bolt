import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Truck, Package, LogOut, MapPin, Phone, RefreshCw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { formatINR, formatDateTime, STATUS_LABELS } from '@/lib/format';

export default function StaffRoutes() {
  return <StaffPanel />;
}

function StaffPanel() {
  const { user, profile, signOut } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('orders')
      .select('*, order_items(product_name, variant_name, qty), profiles(full_name)')
      .eq('delivery_staff_id', user.id)
      .in('status', ['packed', 'out_for_delivery', 'delivered'])
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) toast(error.message, 'error');
    setOrders(data ?? []);
    setLoading(false);
  };

  useEffect(() => { load(); }, [user?.id]);

  const update = async (o: any, status: 'out_for_delivery' | 'delivered' | 'packed', note?: string) => {
    const { error } = await supabase.rpc('staff_update_delivery', {
      p_order_id: o.id,
      p_new_status: status,
      p_note: note ?? null,
    });
    if (error) toast(String(error.message).replace(/^.*?error: /i, ''), 'error');
    else { toast('Updated: ' + STATUS_LABELS[status]); load(); }
  };

  const markDelivered = (o: any) => {
    const cod = o.payment_method === 'cod' && o.payment_status !== 'paid';
    if (cod && !window.confirm(`Collect ${formatINR(o.total)} in cash, then confirm delivery?`)) return;
    update(o, 'delivered');
  };

  const failAttempt = (o: any) => {
    const note = window.prompt('What happened? (customer not available, address wrong, …)') ?? 'Delivery attempt failed';
    update(o, 'packed', note);
  };

  const active = orders.filter((o) => ['packed', 'out_for_delivery'].includes(o.status));
  const done = orders.filter((o) => o.status === 'delivered');

  if (!user) {
    return (
      <div className="min-h-screen grid place-items-center bg-surface p-6 text-center">
        <div>
          <Truck size={40} className="mx-auto text-navy-200" />
          <h1 className="text-2xl font-extrabold mt-3">Delivery staff sign-in</h1>
          <Link to="/login?next=/staff" className="btn-primary mt-5">Sign in</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface">
      <header className="bg-navy text-white sticky top-0 z-40">
        <div className="container-kb flex items-center gap-3 py-3">
          <span className="w-9 h-9 rounded-xl bg-brand grid place-items-center font-display font-extrabold">KB</span>
          <div className="min-w-0">
            <p className="font-display font-extrabold leading-tight">Delivery app</p>
            <p className="text-[11px] text-navy-200">{profile?.full_name ?? 'Staff'}</p>
          </div>
          <button onClick={load} className="ml-auto p-2 hover:bg-white/10 rounded-lg" aria-label="Refresh"><RefreshCw size={18} /></button>
          <button onClick={async () => { await signOut(); navigate('/'); }} className="p-2 hover:bg-white/10 rounded-lg" aria-label="Sign out"><LogOut size={18} /></button>
        </div>
      </header>

      <main className="container-kb py-5 pb-24">
        <div className="flex items-center gap-2 mb-4">
          <Package size={18} className="text-brand-dark" />
          <h1 className="text-lg font-extrabold">My deliveries ({active.length} active)</h1>
        </div>

        {loading ? (
          <div className="h-32 rounded-2xl bg-navy-50 animate-pulse" />
        ) : active.length === 0 ? (
          <div className="card p-8 text-center text-muted">
            No deliveries assigned right now. New assignments appear here automatically.
          </div>
        ) : (
          <div className="grid gap-3.5 max-w-2xl">
            {active.map((o) => (
              <div key={o.id} className="card p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-navy">{o.order_no}</p>
                    <p className="text-xs text-muted mt-0.5">{formatDateTime(o.created_at)} · {o.payment_method === 'cod' ? 'COLLECT CASH' : 'Prepaid'}</p>
                  </div>
                  <span className={`badge ${o.status === 'out_for_delivery' ? 'bg-brand-50 text-brand-dark' : 'bg-navy-50 text-navy'}`}>
                    {STATUS_LABELS[o.status]}
                  </span>
                </div>

                <div className="mt-3 text-sm">
                  <p className="font-semibold flex items-center gap-1.5"><Phone size={13} className="text-brand-dark" /> {o.receiver_name} · {o.phone}</p>
                  <p className="text-muted mt-1 flex gap-1.5"><MapPin size={14} className="shrink-0 mt-0.5 text-brand-dark" /> {o.line1}{o.line2 ? ', ' + o.line2 : ''}, {o.area_name ?? ''} {o.city ?? ''} — {o.pincode}{o.landmark ? ` (Landmark: ${o.landmark})` : ''}</p>
                  <p className="text-muted mt-1">{o.order_items.map((it: any) => `${it.product_name} × ${it.qty}`).join(', ')}</p>
                </div>

                <div className="flex flex-wrap gap-2 mt-3.5 pt-3 border-t border-line">
                  {o.status === 'packed' && (
                    <button onClick={() => update(o, 'out_for_delivery')} className="btn-primary py-2 text-sm flex-1 min-w-40">Start delivery</button>
                  )}
                  {o.status === 'out_for_delivery' && (
                    <>
                      <button onClick={() => markDelivered(o)} className="btn-primary py-2 text-sm flex-1 min-w-32">
                        {o.payment_method === 'cod' ? `Delivered · collect ${formatINR(o.total)}` : 'Mark delivered'}
                      </button>
                      <button onClick={() => failAttempt(o)} className="btn-secondary py-2 text-sm border-danger text-danger">Attempt failed</button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {done.length > 0 && (
          <>
            <h2 className="text-sm font-bold text-muted uppercase tracking-wider mt-8 mb-2">Delivered today & recently</h2>
            <div className="grid gap-2 max-w-2xl">
              {done.slice(0, 10).map((o) => (
                <div key={o.id} className="card p-3.5 flex items-center justify-between text-sm">
                  <span className="font-semibold">{o.order_no} <span className="text-muted font-normal">· {o.receiver_name}</span></span>
                  <span className="flex items-center gap-2">
                    <span className="font-bold">{formatINR(o.total)}</span>
                    <span className={`badge ${o.payment_status === 'paid' ? 'bg-[#E8F5EF] text-success' : 'bg-brand-50 text-brand-dark'}`}>{o.payment_status}</span>
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

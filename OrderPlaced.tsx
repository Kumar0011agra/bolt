import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Circle, Package, XCircle, RotateCcw, Clock, Receipt } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useSettings } from '@/lib/useSettings';
import { formatINR, formatDateTime, STATUS_LABELS, STATUS_STEPS } from '@/lib/format';

type Order = any;

export default function OrderPlaced() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { toast } = useToast();
  const settings = useSettings();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [upiRef, setUpiRef] = useState('');
  const [returnType, setReturnType] = useState<'return' | 'replacement'>('return');
  const [returnReason, setReturnReason] = useState('');
  const [cancelReason, setCancelReason] = useState('');

  const load = async () => {
    if (!user || !id) return;
    const { data } = await supabase
      .from('orders')
      .select(`*,
        order_items(*),
        order_events(status, note, created_at),
        payments(id, method, amount, status, provider_ref),
        invoices(invoice_no),
        delivery_zones(name, delivery_timings),
        delivery_staff:delivery_staff_id(full_name, phone:profiles(phone))`)
      .eq('id', id)
      .maybeSingle();
    setOrder(data);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [id, user?.id]);

  if (!user) return (
    <div className="container-kb py-16 text-center">
      <h1 className="text-2xl font-extrabold">Sign in to view this order</h1>
      <Link to="/login" className="btn-primary mt-6">Sign in</Link>
    </div>
  );

  if (loading) return <div className="container-kb py-16"><div className="h-40 rounded-2xl bg-navy-50 animate-pulse" /></div>;
  if (!order) return (
    <div className="container-kb py-16 text-center">
      <h1 className="text-2xl font-extrabold">Order not found</h1>
      <Link to="/orders" className="btn-primary mt-6">My orders</Link>
    </div>
  );

  const stepIdx = STATUS_STEPS.indexOf(order.status as any);
  const isFailed = ['cancelled', 'payment_failed'].includes(order.status);
  const canCancel = ['pending', 'confirmed'].includes(order.status) && !order.cancel_requested;
  const canReturn = order.status === 'delivered';
  const upiPending = order.payment_method === 'upi' && order.payment_status === 'pending';
  const upiId = settings.upi_id;
  const upiLink = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(settings.upi_payee_name)}&am=${order.total}&cu=INR&tn=${encodeURIComponent('Order ' + order.order_no)}`;

  const submitRef = async () => {
    const { error } = await supabase.rpc('submit_upi_reference', { p_order_id: id, p_reference: upiRef });
    if (error) toast(error.message.replace(/^.*?error: /i, ''), 'error');
    else { toast('Reference submitted — we will verify it shortly'); setUpiRef(''); load(); }
  };

  const requestCancel = async () => {
    if (!cancelReason.trim()) { toast('Please tell us why you are cancelling', 'error'); return; }
    const { error } = await supabase.rpc('request_cancel', { p_order_id: id, p_reason: cancelReason.trim() });
    if (error) toast(error.message.replace(/^.*?error: /i, ''), 'error');
    else { toast('Cancellation processed'); setCancelReason(''); load(); }
  };

  const requestReturn = async () => {
    if (!returnReason.trim()) { toast('Please tell us the reason', 'error'); return; }
    const { error } = await supabase.rpc('request_return', { p_order_id: id, p_type: returnType, p_reason: returnReason.trim(), p_order_item_id: null });
    if (error) toast(error.message.replace(/^.*?error: /i, ''), 'error');
    else { toast('Request submitted — we will contact you'); setReturnReason(''); load(); }
  };

  const writeReview = async (productId: string) => {
    // Reviews are written on the product page; deep link there
    const { data } = await supabase.from('products').select('slug').eq('id', productId).maybeSingle();
    if (data?.slug) window.location.href = '/product/' + data.slug + '#reviews';
  };

  return (
    <div className="container-kb py-6 max-w-4xl">
      {order.status === 'pending' && order.payment_method === 'cod' && (
        <div className="bg-success/10 border border-success/30 rounded-2xl p-5 mb-5 flex items-start gap-3">
          <CheckCircle2 className="text-success shrink-0 mt-0.5" />
          <div>
            <h2 className="font-extrabold text-success">Order placed — thank you!</h2>
            <p className="text-sm text-ink/80 mt-1">Your order <b>{order.order_no}</b> is confirmed. Pay <b>{formatINR(order.total)}</b> in cash on delivery.</p>
          </div>
        </div>
      )}

      <div className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold flex items-center gap-2">
              <Package size={20} className="text-brand-dark" /> {order.order_no}
            </h1>
            <p className="text-sm text-muted mt-1">Placed {formatDateTime(order.created_at)}</p>
          </div>
          <div className="text-right">
            <span className={`badge ${isFailed ? 'bg-red-50 text-danger' : order.status === 'delivered' ? 'bg-[#E8F5EF] text-success' : 'bg-brand-50 text-brand-dark'}`}>
              {STATUS_LABELS[order.status] ?? order.status}
            </span>
            <p className="text-sm mt-1.5">Payment: <b className="capitalize">{order.payment_method === 'cod' ? 'COD' : 'UPI'}</b> · <span className="capitalize">{order.payment_status}</span></p>
          </div>
        </div>

        {/* Tracking timeline */}
        {!isFailed && (
          <div className="mt-6">
            {order.status === 'return_requested' ? (
              <p className="text-sm font-semibold text-brand-dark flex items-center gap-2"><RotateCcw size={16} /> Return requested — we will contact you about pickup.</p>
            ) : (
              <ol className="grid grid-cols-6 gap-1">
                {STATUS_STEPS.map((s, i) => {
                  const done = stepIdx >= i && stepIdx !== -1;
                  return (
                    <li key={s} className="text-center">
                      <div className={`mx-auto w-7 h-7 rounded-full grid place-items-center border-2 transition ${done ? 'bg-success border-success text-white' : 'border-line text-muted bg-white'}`}>
                        {done ? <CheckCircle2 size={16} /> : <Circle size={14} />}
                      </div>
                      <span className={`block text-[10px] sm:text-[11px] font-semibold mt-1 ${done ? 'text-success' : 'text-muted'}`}>
                        {STATUS_LABELS[s].split(' ')[0]}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        )}
        {isFailed && (
          <p className="mt-4 text-sm text-danger font-semibold flex items-center gap-2">
            <XCircle size={16} /> {order.status === 'cancelled' ? 'This order was cancelled.' : 'The payment for this order failed or was not verified.'}
            {order.cancel_reason ? ` Reason: ${order.cancel_reason}` : ''}
          </p>
        )}

        {/* Items */}
        <div className="mt-6 border-t border-line pt-4 grid gap-2.5">
          {order.order_items.map((it: any) => (
            <div key={it.id} className="flex justify-between gap-3 text-sm">
              <span className="min-w-0"><span className="font-semibold line-clamp-1">{it.product_name}</span> <span className="text-muted">({it.variant_name})</span><span className="text-muted"> × {it.qty}</span></span>
              <span className="font-semibold shrink-0">{formatINR(it.line_total)}</span>
            </div>
          ))}
          <div className="border-t border-line pt-2.5 grid gap-1.5 text-sm">
            <div className="flex justify-between"><span className="text-muted">Subtotal</span><span>{formatINR(order.subtotal)}</span></div>
            {order.discount_amount > 0 && <div className="flex justify-between text-success"><span>Discount {order.coupon_code ? `(${order.coupon_code})` : ''}</span><span>−{formatINR(order.discount_amount)}</span></div>}
            <div className="flex justify-between"><span className="text-muted">Delivery</span><span>{order.delivery_fee === 0 ? 'FREE' : formatINR(order.delivery_fee)}</span></div>
            <div className="flex justify-between font-extrabold text-navy text-base"><span>Total</span><span>{formatINR(order.total)}</span></div>
          </div>
        </div>

        {/* Delivery info */}
        <div className="mt-5 border-t border-line pt-4 text-sm grid sm:grid-cols-2 gap-3">
          <div>
            <b className="text-navy">Delivering to</b>
            <p className="text-muted mt-1">{order.receiver_name} · {order.phone}<br />{order.line1}{order.line2 ? ', ' + order.line2 : ''}, {order.area_name ?? ''} {order.city ?? ''} — {order.pincode}</p>
          </div>
          <div>
            <b className="text-navy">Delivery</b>
            <p className="text-muted mt-1">
              {order.delivery_zones?.name ?? 'Anpara'}
              {order.delivery_zones?.delivery_timings ? ` · ${order.delivery_zones.delivery_timings}` : ''}
              {order.delivery_staff?.full_name ? <><br />Delivery partner: {order.delivery_staff.full_name}</> : null}
              {order.delivery_attempts > 0 && <><br />Attempts: {order.delivery_attempts}</>}
            </p>
          </div>
          {order.invoices?.invoice_no && (
            <p className="sm:col-span-2 flex items-center gap-1.5 text-muted">
              <Receipt size={15} /> Invoice <b className="text-navy">{order.invoices.invoice_no}</b>
            </p>
          )}
        </div>
      </div>

      {/* UPI payment */}
      {upiPending && (
        <div className="card p-5 sm:p-6 mt-5">
          <h2 className="font-extrabold flex items-center gap-2"><SmartphoneIcon /> Pay by UPI</h2>
          <p className="text-sm text-muted mt-2">
            Pay <b>{formatINR(order.total)}</b> to <b>{upiId}</b> using any UPI app, then paste your transaction reference below.
            We verify it before confirming your order.
          </p>
          <div className="flex flex-wrap gap-3 mt-4">
            <a href={upiLink} className="btn-primary text-sm">Open UPI app to pay</a>
            <span className="text-sm text-muted self-center">or pay manually to {upiId}</span>
          </div>
          <div className="flex flex-wrap gap-2 mt-4">
            <input
              value={upiRef}
              onChange={(e) => setUpiRef(e.target.value)}
              placeholder="UPI transaction / UTR reference"
              className="input flex-1 min-w-56"
            />
            <button onClick={submitRef} disabled={!upiRef.trim()} className="btn-navy">Submit reference</button>
          </div>
        </div>
      )}

      {/* Cancel */}
      {canCancel && (
        <div className="card p-5 sm:p-6 mt-5">
          <h2 className="font-extrabold flex items-center gap-2"><Clock size={18} className="text-brand-dark" /> Cancel this order</h2>
          <p className="text-sm text-muted mt-1.5">You can cancel instantly while it is pending. Stock is returned automatically.</p>
          <div className="flex flex-wrap gap-2 mt-3">
            <input value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Reason (e.g. ordered by mistake)" className="input flex-1 min-w-56" />
            <button onClick={requestCancel} className="btn-secondary border-danger text-danger hover:bg-red-50">Cancel order</button>
          </div>
        </div>
      )}

      {/* Return / replace */}
      {canReturn && (
        <div className="card p-5 sm:p-6 mt-5">
          <h2 className="font-extrabold flex items-center gap-2"><RotateCcw size={18} className="text-brand-dark" /> Return or replacement</h2>
          <div className="flex flex-wrap gap-2 mt-3">
            <select value={returnType} onChange={(e) => setReturnType(e.target.value as any)} className="input w-auto text-sm">
              <option value="return">Return (refund)</option>
              <option value="replacement">Replacement</option>
            </select>
            <input value={returnReason} onChange={(e) => setReturnReason(e.target.value)} placeholder="What went wrong?" className="input flex-1 min-w-56" />
            <button onClick={requestReturn} className="btn-navy">Submit request</button>
          </div>
        </div>
      )}

      {/* Review nudge */}
      {order.status === 'delivered' && (
        <div className="card p-5 sm:p-6 mt-5">
          <h2 className="font-extrabold">Enjoying your items?</h2>
          <p className="text-sm text-muted mt-1.5">Reviews help other shoppers in Anpara. Tap a product to review it.</p>
          <div className="flex flex-wrap gap-2 mt-3">
            {order.order_items
              .filter((it: any, i: number, arr: any[]) => arr.findIndex((x: any) => x.product_id === it.product_id) === i)
              .map((it: any) => (
                <button key={it.id} onClick={() => writeReview(it.product_id)} className="btn-secondary py-2 text-sm">Review {it.product_name}</button>
              ))}
          </div>
        </div>
      )}

      {/* Timeline detail */}
      {order.order_events?.length > 0 && (
        <div className="card p-5 sm:p-6 mt-5">
          <h2 className="font-extrabold mb-3">Order history</h2>
          <ol className="grid gap-2.5">
            {order.order_events.map((ev: any) => (
              <li key={ev.id ?? ev.created_at} className="flex gap-3 text-sm">
                <span className="w-2 h-2 rounded-full bg-brand mt-1.5 shrink-0" />
                <span><b>{STATUS_LABELS[ev.status] ?? ev.status}</b>{ev.note ? ` — ${ev.note}` : ''} <span className="text-muted">· {formatDateTime(ev.created_at)}</span></span>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="mt-6 flex gap-3">
        <Link to="/orders" className="btn-secondary flex-1">All my orders</Link>
        <Link to="/shop" className="btn-primary flex-1">Continue shopping</Link>
      </div>
    </div>
  );
}

function SmartphoneIcon() {
  return <span aria-hidden>📱</span>;
}

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Banknote, ShieldCheck, Smartphone, Tag, MapPin, Plus, Pencil, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/context/ToastContext';
import { useSettings } from '@/lib/useSettings';
import { formatINR } from '@/lib/format';

type Address = {
  id: string;
  label: string;
  receiver_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  pincode: string;
  area_name: string | null;
  city: string | null;
  is_default: boolean;
};

type Zone = {
  id: string;
  name: string;
  pincodes: string[];
  delivery_fee: number;
  min_order_value: number;
  free_delivery_above: number | null;
  delivery_timings: string | null;
};

export default function Checkout() {
  const { user } = useAuth();
  const { items, subtotal, refresh } = useCart();
  const { toast } = useToast();
  const navigate = useNavigate();
  const settings = useSettings();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressId, setAddressId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [zones, setZones] = useState<Zone[]>([]);
  const [payment, setPayment] = useState<'upi' | 'cod'>('upi');
  const [couponInput, setCouponInput] = useState('');
  const [couponMsg, setCouponMsg] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAddresses = async () => {
    if (!user) return;
    const { data } = await supabase
      .from('addresses')
      .select('*')
      .eq('user_id', user.id)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false });
    setAddresses((data ?? []) as Address[]);
    if (data && data.length > 0) setAddressId((prev) => prev ?? (data as Address[])[0].id);
    else setShowForm(true);
  };

  useEffect(() => {
    loadAddresses();
    supabase.from('delivery_zones').select('*').eq('is_active', true).then(({ data }) => setZones((data ?? []) as Zone[]));
  }, [user?.id]);

  const address = addresses.find((a) => a.id === addressId) ?? null;
  const zone = useMemo(
    () => (address ? zones.find((z) => z.pincodes?.includes(address.pincode)) ?? null : null),
    [address, zones],
  );

  const [couponOk, setCouponOk] = useState<{ code: string; discount: number } | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const checkCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setCheckingCoupon(true);
    setCouponMsg(null);
    const { data } = await supabase
      .from('coupons')
      .select('code, type, value, min_order_value, max_discount, starts_at, ends_at, usage_limit, used_count')
      .eq('code', code)
      .eq('is_active', true)
      .maybeSingle();
    setCheckingCoupon(false);
    if (!data) {
      setCouponMsg('This coupon is not valid.');
      setCouponOk(null);
      return;
    }
    const c = data as any;
    const now = Date.now();
    if (c.starts_at && new Date(c.starts_at).getTime() > now) { setCouponMsg('This coupon is not active yet.'); setCouponOk(null); return; }
    if (c.ends_at && new Date(c.ends_at).getTime() < now) { setCouponMsg('This coupon has expired.'); setCouponOk(null); return; }
    if (c.usage_limit != null && c.used_count >= c.usage_limit) { setCouponMsg('This coupon has been fully used.'); setCouponOk(null); return; }
    if (subtotal < Number(c.min_order_value)) { setCouponMsg(`Coupon needs a minimum order of ${formatINR(c.min_order_value)}.`); setCouponOk(null); return; }
    let discount = c.type === 'percent' ? (subtotal * Number(c.value)) / 100 : Number(c.value);
    if (c.max_discount != null) discount = Math.min(discount, Number(c.max_discount));
    discount = Math.min(Math.round(discount * 100) / 100, subtotal);
    setCouponOk({ code, discount });
    setCouponMsg(`Coupon applied — you save ${formatINR(discount)}! (final totals are confirmed by the server)`);
  };

  if (!user) {
    return (
      <div className="container-kb py-16 text-center">
        <h1 className="text-2xl font-extrabold">Sign in to checkout</h1>
        <Link to="/login?next=/checkout" className="btn-primary mt-6">Sign in</Link>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="container-kb py-16 text-center">
        <h1 className="text-2xl font-extrabold">Your cart is empty</h1>
        <Link to="/shop" className="btn-primary mt-6">Browse products</Link>
      </div>
    );
  }

  const discount = couponOk?.discount ?? 0;
  const fee = zone
    ? (zone.free_delivery_above != null && subtotal >= zone.free_delivery_above ? 0 : Number(zone.delivery_fee))
    : 0;
  const total = subtotal - discount + fee;

  const upiMin = settings.upi_min_order_value;
  const codMin = settings.cod_min_order_value;
  const paymentAvailable = payment === 'upi' ? subtotal >= upiMin : subtotal >= codMin;

  const saveAddress = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const payload = {
      label: (fd.get('label') as string) || 'Home',
      receiver_name: fd.get('receiver_name') as string,
      phone: (fd.get('phone') as string).trim(),
      line1: fd.get('line1') as string,
      line2: (fd.get('line2') as string) || null,
      landmark: (fd.get('landmark') as string) || null,
      pincode: (fd.get('pincode') as string).trim(),
      area_name: (fd.get('area_name') as string) || null,
      city: (fd.get('city') as string) || null,
    };
    const { data, error } = await supabase.from('addresses').insert(payload).select('id').single();
    if (error) { toast(error.message.includes('row-level') ? 'Please sign in again' : error.message, 'error'); return; }
    setShowForm(false);
    await loadAddresses();
    setAddressId(data.id);
    toast('Address saved');
  };

  const deleteAddress = async (id: string) => {
    await supabase.from('addresses').delete().eq('id', id);
    if (addressId === id) setAddressId(null);
    await loadAddresses();
  };

  const placeOrder = async () => {
    if (!address) { setError('Please choose a delivery address.'); return; }
    if (!zone) { setError(`Sorry, we do not deliver to pincode ${address.pincode} yet.`); return; }
    if (!paymentAvailable) {
      setError(payment === 'upi' ? `UPI is available on orders of ₹${upiMin}+.` : `COD is available on orders of ₹${codMin}+.`);
      return;
    }
    setPlacing(true);
    setError(null);
    try {
      const { data, error } = await supabase.rpc('place_order', {
        p_receiver_name: address.receiver_name,
        p_phone: address.phone,
        p_line1: address.line1,
        p_line2: address.line2,
        p_landmark: address.landmark,
        p_pincode: address.pincode,
        p_area_name: address.area_name,
        p_city: address.city,
        p_payment_method: payment,
        p_coupon_code: couponOk?.code ?? null,
        p_client_token: crypto.randomUUID(),
      });
      if (error) throw new Error(error.message);
      const res = typeof data === 'string' ? JSON.parse(data) : data;
      await refresh();
      navigate('/order-placed/' + res.order_id, { replace: true });
    } catch (e: any) {
      const msg = String(e.message ?? e).replace(/^.*?error: /i, '');
      setError(msg);
      setPlacing(false);
    }
  };

  return (
    <div className="container-kb py-6">
      <h1 className="text-2xl sm:text-3xl font-extrabold mb-5">Checkout</h1>
      <div className="grid lg:grid-cols-[1fr_380px] gap-6 items-start">
        <div className="grid gap-5">
          {/* Address */}
          <section className="card p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold flex items-center gap-2"><MapPin size={18} className="text-brand-dark" /> Delivery address</h2>
              {!showForm && (
                <button onClick={() => setShowForm(true)} className="text-sm font-bold text-brand-dark hover:underline flex items-center gap-1">
                  <Plus size={15} /> Add new
                </button>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              {addresses.map((a) => (
                <div
                  key={a.id}
                  className={`rounded-xl border-2 p-3.5 cursor-pointer transition ${addressId === a.id ? 'border-brand bg-brand-50/40' : 'border-line hover:border-navy-200'}`}
                  onClick={() => setAddressId(a.id)}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="badge bg-navy-50 text-navy">{a.label}</span>
                    <span className="flex gap-1">
                      <button onClick={(e) => { e.stopPropagation(); setAddressId(a.id); setShowForm(true); }} className="p-1 text-muted hover:text-navy" aria-label="Edit opens form"><Pencil size={14} /></button>
                      <button onClick={(e) => { e.stopPropagation(); deleteAddress(a.id); }} className="p-1 text-muted hover:text-danger" aria-label="Delete"><Trash2 size={14} /></button>
                    </span>
                  </div>
                  <p className="font-semibold text-sm mt-2">{a.receiver_name} · {a.phone}</p>
                  <p className="text-[13px] text-muted mt-0.5">{a.line1}{a.line2 ? ', ' + a.line2 : ''}, {a.area_name ?? ''} {a.city ?? ''} — {a.pincode}</p>
                </div>
              ))}
            </div>

            {showForm && (
              <form onSubmit={saveAddress} className="grid sm:grid-cols-2 gap-3 mt-4 border-t border-line pt-4">
                <div><label className="label">Full name *</label><input name="receiver_name" required className="input" /></div>
                <div><label className="label">Phone *</label><input name="phone" required pattern="[0-9+\s-]{10,15}" className="input" placeholder="10-digit mobile" /></div>
                <div className="sm:col-span-2"><label className="label">House / street / shop *</label><input name="line1" required className="input" /></div>
                <div className="sm:col-span-2"><label className="label">Area / locality</label><input name="line2" className="input" /></div>
                <div><label className="label">Landmark</label><input name="landmark" className="input" /></div>
                <div><label className="label">Pincode *</label><input name="pincode" required pattern="[0-9]{6}" className="input" placeholder="231225" /></div>
                <div><label className="label">Area name</label><input name="area_name" className="input" /></div>
                <div><label className="label">City</label><input name="city" className="input" defaultValue="Anpara" /></div>
                <div><label className="label">Save as</label><input name="label" className="input" placeholder="Home / Shop" /></div>
                <div className="sm:col-span-2 flex gap-2">
                  <button className="btn-primary flex-1">Save address</button>
                  {addresses.length > 0 && (
                    <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">Cancel</button>
                  )}
                </div>
              </form>
            )}

            {address && !zone && (
              <p className="mt-3 text-sm font-semibold text-danger">
                We do not deliver to pincode {address.pincode} yet. Please add an Anpara address.
              </p>
            )}
            {zone && (
              <p className="mt-3 text-sm text-success font-semibold">
                {zone.name} delivery confirmed · {zone.delivery_timings ?? 'Daily delivery'} · Fee {formatINR(zone.delivery_fee)}
                {zone.free_delivery_above != null && subtotal >= zone.free_delivery_above ? ' (waived on this order)' : ''}
              </p>
            )}
          </section>

          {/* Payment */}
          <section className="card p-5">
            <h2 className="font-bold flex items-center gap-2 mb-3"><ShieldCheck size={18} className="text-brand-dark" /> Payment method</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              <button
                onClick={() => setPayment('upi')}
                className={`text-left rounded-xl border-2 p-4 transition ${payment === 'upi' ? 'border-brand bg-brand-50/40' : 'border-line hover:border-navy-200'}`}
              >
                <Smartphone size={20} className="text-navy" />
                <p className="font-bold mt-2">UPI / Online</p>
                <p className="text-[13px] text-muted mt-0.5">Pay by GPay, PhonePe, etc.</p>
                <p className="text-[12px] font-semibold mt-1 text-brand-dark">Min order {formatINR(upiMin)}</p>
              </button>
              <button
                onClick={() => setPayment('cod')}
                className={`text-left rounded-xl border-2 p-4 transition ${payment === 'cod' ? 'border-brand bg-brand-50/40' : 'border-line hover:border-navy-200'}`}
              >
                <Banknote size={20} className="text-navy" />
                <p className="font-bold mt-2">Cash on Delivery</p>
                <p className="text-[13px] text-muted mt-0.5">Pay when your order arrives.</p>
                <p className="text-[12px] font-semibold mt-1 text-brand-dark">Min order {formatINR(codMin)}</p>
              </button>
            </div>
            {!paymentAvailable && (
              <p className="text-sm text-muted mt-3">
                Add items worth {formatINR((payment === 'upi' ? upiMin : codMin) - subtotal)} more to use {payment === 'upi' ? 'UPI' : 'COD'}.
              </p>
            )}
          </section>
        </div>

        {/* Summary */}
        <aside className="card p-5 lg:sticky lg:top-36">
          <h3 className="font-bold mb-3">Order summary</h3>
          <div className="grid gap-2.5 max-h-56 overflow-auto">
            {items.map((i) => (
              <div key={i.id} className="flex justify-between gap-3 text-sm">
                <span className="min-w-0"><span className="font-semibold line-clamp-1">{i.variant.product_name}</span><span className="text-muted"> × {i.qty}</span></span>
                <span className="font-semibold shrink-0">{formatINR(i.variant.price * i.qty)}</span>
              </div>
            ))}
          </div>

          {/* Coupon */}
          <div className="mt-4 border-t border-line pt-4">
            <label className="label flex items-center gap-1.5"><Tag size={14} /> Coupon</label>
            <div className="flex gap-2">
              <input
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="e.g. WELCOME10"
                className="input py-2.5 text-sm uppercase"
              />
              <button onClick={checkCoupon} disabled={checkingCoupon} className="btn-navy px-4 py-2.5 text-sm">Apply</button>
            </div>
            {couponMsg && <p className={`text-xs mt-1.5 font-semibold ${couponOk ? 'text-success' : 'text-danger'}`}>{couponMsg}</p>}
          </div>

          <div className="grid gap-2 text-sm mt-4 border-t border-line pt-4">
            <div className="flex justify-between"><span className="text-muted">Subtotal</span><span className="font-semibold">{formatINR(subtotal)}</span></div>
            {discount > 0 && <div className="flex justify-between text-success"><span>Coupon discount</span><span className="font-semibold">−{formatINR(discount)}</span></div>}
            <div className="flex justify-between">
              <span className="text-muted">Delivery {zone ? `(${zone.name})` : ''}</span>
              <span className="font-semibold">{zone ? (fee === 0 ? 'FREE' : formatINR(fee)) : '—'}</span>
            </div>
            <div className="flex justify-between text-base font-extrabold text-navy border-t border-line pt-2.5">
              <span>Total</span><span>{formatINR(total)}</span>
            </div>
          </div>

          {error && <p className="mt-3 text-sm font-semibold text-danger bg-red-50 rounded-xl p-3">{error}</p>}

          <button onClick={placeOrder} disabled={placing || !zone || !paymentAvailable} className="btn-primary w-full mt-4">
            {placing ? 'Placing order…' : `Place order · ${formatINR(total)}`}
          </button>
          <p className="text-[11.5px] text-muted text-center mt-2.5 leading-relaxed">
            Totals are calculated and verified on our server. Never trust, never share — we confirm prices before charging you.
          </p>
        </aside>
      </div>
    </div>
  );
}

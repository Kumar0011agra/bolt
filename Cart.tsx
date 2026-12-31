import { Link } from 'react-router-dom';
import { Minus, Plus, Trash2, ShoppingBag, ImageOff } from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useAuth } from '@/context/AuthContext';
import { formatINR } from '@/lib/format';
import { useSettings } from '@/lib/useSettings';

export default function Cart() {
  const { items, loading, subtotal, setQty, remove } = useCart();
  const { user } = useAuth();
  const settings = useSettings();

  if (!user) {
    return (
      <div className="container-kb py-16 text-center">
        <ShoppingBag size={44} className="mx-auto text-navy-200" />
        <h1 className="text-2xl font-extrabold mt-4">Sign in to see your cart</h1>
        <p className="text-muted mt-2 text-sm">Your cart follows your account across devices.</p>
        <Link to="/login?next=/cart" className="btn-primary mt-6">Sign in</Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="container-kb py-10 animate-pulse">
        <div className="h-40 rounded-2xl bg-navy-50" />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="container-kb py-16 text-center">
        <ShoppingBag size={44} className="mx-auto text-navy-200" />
        <h1 className="text-2xl font-extrabold mt-4">Your cart is empty</h1>
        <p className="text-muted mt-2 text-sm">Add kitchen essentials and they will show up here.</p>
        <Link to="/shop" className="btn-primary mt-6">Start shopping</Link>
      </div>
    );
  }

  const freeAbove = settings.free_delivery_above;
  const progress = Math.min(100, Math.round((subtotal / freeAbove) * 100));

  return (
    <div className="container-kb py-6">
      <h1 className="text-2xl sm:text-3xl font-extrabold mb-5">My Cart</h1>
      <div className="grid lg:grid-cols-[1fr_360px] gap-6 items-start">
        <div className="grid gap-3">
          {items.map((i) => (
            <div key={i.id} className="card p-3.5 flex gap-3.5 items-center">
              <Link to={'/product/' + i.variant.product_slug} className="w-20 h-20 rounded-xl overflow-hidden bg-navy-50 grid place-items-center shrink-0">
                {i.variant.image_url ? (
                  <img src={i.variant.image_url} alt={i.variant.product_name} className="w-full h-full object-cover" />
                ) : (
                  <ImageOff size={22} className="text-navy-200" />
                )}
              </Link>
              <div className="flex-1 min-w-0">
                <Link to={'/product/' + i.variant.product_slug} className="font-semibold text-[15px] leading-snug line-clamp-1 hover:text-brand-dark">
                  {i.variant.product_name}
                </Link>
                <p className="text-xs text-muted mt-0.5">{i.variant.name}</p>
                <p className="text-navy font-bold mt-1">
                  {formatINR(i.variant.price)}
                  {i.variant.mrp > i.variant.price && (
                    <span className="text-muted font-normal text-sm line-through ml-2">{formatINR(i.variant.mrp)}</span>
                  )}
                </p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <div className="flex items-center border-2 border-line rounded-lg overflow-hidden bg-white">
                  <button onClick={() => setQty(i.variant_id, i.qty - 1)} className="px-2.5 py-1.5 text-navy hover:bg-surface" aria-label="Decrease"><Minus size={14} /></button>
                  <span className="w-8 text-center text-sm font-bold">{i.qty}</span>
                  <button
                    onClick={() => setQty(i.variant_id, i.qty + 1)}
                    disabled={i.qty >= i.variant.stock_qty}
                    className="px-2.5 py-1.5 text-navy hover:bg-surface disabled:opacity-30"
                    aria-label="Increase"
                  ><Plus size={14} /></button>
                </div>
                <button onClick={() => remove(i.variant_id)} className="text-xs font-semibold text-danger hover:underline flex items-center gap-1">
                  <Trash2 size={13} /> Remove
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="card p-5 lg:sticky lg:top-36">
          <h3 className="font-bold mb-3">Order summary</h3>
          <div className="grid gap-2 text-sm">
            <div className="flex justify-between"><span className="text-muted">Subtotal</span><span className="font-semibold">{formatINR(subtotal)}</span></div>
            <div className="flex justify-between"><span className="text-muted">Delivery</span><span className="font-semibold">{subtotal >= freeAbove ? 'FREE' : 'Calculated at checkout'}</span></div>
          </div>
          {subtotal < freeAbove && (
            <div className="mt-3">
              <div className="h-2 rounded-full bg-navy-50 overflow-hidden">
                <div className="h-full bg-brand rounded-full transition-all" style={{ width: progress + '%' }} />
              </div>
              <p className="text-xs text-muted mt-1.5">
                Add {formatINR(freeAbove - subtotal)} more for <b>free delivery</b>
              </p>
            </div>
          )}
          <Link to="/checkout" className="btn-primary w-full mt-4">Proceed to Checkout</Link>
          <Link to="/shop" className="block text-center text-sm font-semibold text-brand-dark mt-3 hover:underline">Continue shopping</Link>
        </div>
      </div>
    </div>
  );
}

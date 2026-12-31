import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, ShieldCheck, Banknote, RotateCcw, ChevronLeft, ChevronRight, Info } from 'lucide-react';
import { fetchProducts, type ProductListItem } from '@/lib/catalog';
import { useSettings } from '@/lib/useSettings';
import ProductCard from '@/components/ProductCard';
import type { Category } from '@/lib/catalog';

const CATEGORY_ICONS: Record<string, string> = {
  induction: '🔥', mixer: '🥤', cooker: '🍲', appliances: '⚡',
  thali: '🍽️', glass: '🥛', spoon: '🥄', steel: '🍴',
};

export default function Home({ categories }: { categories: Category[] }) {
  const settings = useSettings();
  const [products, setProducts] = useState<ProductListItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchProducts({ limit: 8 }).then((p) => {
      setProducts(p);
      setLoading(false);
    });
  }, []);

  return (
    <div className="container-kb">
      {/* Hero */}
      <section className="mt-4 bg-navy rounded-3xl text-white relative overflow-hidden">
        <div className="absolute -right-8 -bottom-12 w-72 h-72 rounded-full bg-navy-light" aria-hidden />
        <div className="absolute right-16 -bottom-24 w-72 h-72 rounded-full border-2 border-brand/30" aria-hidden />
        <div className="relative z-10 px-6 sm:px-10 py-10 sm:py-14 max-w-2xl">
          <span className="inline-block bg-brand/20 text-brand-100 text-xs font-bold tracking-[0.08em] uppercase px-3 py-1.5 rounded-full mb-4">
            Kitchen appliances &amp; utensils
          </span>
          <h1 className="text-white text-3xl sm:text-5xl font-extrabold leading-[1.12]">
            Everything for your kitchen, <span className="text-brand">delivered in Anpara.</span>
          </h1>
          <p className="text-navy-100 mt-4 text-[16px] max-w-xl">
            Induction cookers, mixer grinders, pressure cookers and complete utensils — from thali, glass
            and spoon to steel, brass and copper (pital–tamba).
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link to="/shop" className="btn-primary shadow-[0_8px_20px_rgba(242,140,40,.35)]">Shop by Category</Link>
            <Link to="/shop?sort=popular" className="inline-flex items-center px-5 py-3 rounded-xl font-bold border-[1.5px] border-white/40 hover:bg-white/10 transition">
              Browse All
            </Link>
          </div>
        </div>
      </section>

      {/* Trust strip */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-3.5 mt-5">
        {[
          { icon: MapPin, title: 'Anpara Delivery', text: 'Delivery only within Anpara.' },
          { icon: ShieldCheck, title: 'UPI Payment', text: `Pay by UPI on orders of ₹${settings.upi_min_order_value} and above.` },
          { icon: Banknote, title: 'Cash on Delivery', text: `On orders of ₹${settings.cod_min_order_value} and above.` },
          { icon: RotateCcw, title: 'Easy Cancellation', text: 'Cancel before dispatch.' },
        ].map(({ icon: Icon, title, text }) => (
          <div key={title} className="card p-4 flex gap-3 items-start">
            <span className="w-10 h-10 shrink-0 rounded-xl bg-[#E8F5EF] text-success grid place-items-center">
              <Icon size={20} />
            </span>
            <div>
              <h3 className="text-[15px] font-bold">{title}</h3>
              <p className="text-[13px] text-muted mt-0.5">{text}</p>
            </div>
          </div>
        ))}
      </section>

      {/* Categories */}
      <section className="mt-10" id="categories">
        <div className="flex items-end justify-between gap-3 mb-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold">Shop by Category</h2>
            <p className="text-sm text-muted mt-1">Appliances and utensils for every kitchen need.</p>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
          {categories.map((c) => (
            <Link
              key={c.id}
              to={'/shop?cat=' + c.slug}
              className="card p-5 text-center transition hover:-translate-y-1 hover:border-brand"
            >
              <span className="w-14 h-14 mx-auto mb-3 rounded-full bg-brand-50 grid place-items-center text-2xl">
                {CATEGORY_ICONS[c.icon ?? ''] ?? '🍽️'}
              </span>
              <h3 className="font-bold">{c.name}</h3>
            </Link>
          ))}
        </div>
      </section>

      {/* Products */}
      <section className="mt-10 card p-5 sm:p-6">
        <div className="flex items-end justify-between gap-3 mb-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold">Top Deals</h2>
            <p className="text-sm text-muted mt-1">Fresh from Kumar Bartan.</p>
          </div>
          <Link to="/shop" className="text-brand-dark font-bold text-sm shrink-0 hover:underline">View all →</Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 animate-pulse">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-2xl bg-navy-50 h-64" />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="flex gap-3 items-start bg-brand-50 border border-dashed border-brand/40 rounded-2xl p-4 text-sm text-[#7A4A12]">
            <Info size={18} className="shrink-0 mt-0.5" />
            <div>
              <b>Products are being added.</b><br />
              Real products and prices will appear here as soon as the shop adds them through the admin dashboard.
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {products.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </section>

      {/* How ordering works */}
      <section className="mt-10">
        <div className="mb-4">
          <h2 className="text-2xl sm:text-3xl font-extrabold">How Ordering Works</h2>
          <p className="text-sm text-muted mt-1">Simple ordering, right here in Anpara.</p>
        </div>
        <div className="grid md:grid-cols-3 gap-3.5">
          {[
            { n: '1', t: 'Choose your items', d: 'Browse categories and add products to your cart.' },
            { n: '2', t: 'Pay your way', d: `UPI on orders of ₹${settings.upi_min_order_value}+, or Cash on Delivery on ₹${settings.cod_min_order_value}+.` },
            { n: '3', t: 'Track or cancel', d: 'Track your order in My Orders, or cancel before dispatch.' },
          ].map((s) => (
            <div key={s.n} className="card p-5">
              <span className="w-9 h-9 rounded-full bg-navy text-white font-extrabold grid place-items-center mb-3">{s.n}</span>
              <h3 className="font-bold">{s.t}</h3>
              <p className="text-sm text-muted mt-1">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Banners */}
      <section className="mt-10 grid md:grid-cols-2 gap-3.5">
        <div className="bg-navy rounded-2xl text-white p-6">
          <span className="text-brand-100 text-xs font-bold uppercase tracking-[0.08em]">Free delivery</span>
          <h3 className="text-white text-xl font-extrabold mt-1">On orders above ₹{settings.free_delivery_above}</h3>
          <p className="text-navy-100 text-sm mt-2">Shop more, save on delivery. Anpara addresses only.</p>
          <Link to="/shop" className="inline-block mt-4 btn-primary py-2.5 text-sm">Start shopping</Link>
        </div>
        <div className="card p-6">
          <span className="text-brand-dark text-xs font-bold uppercase tracking-[0.08em]">Track your order</span>
          <h3 className="text-xl font-extrabold mt-1">Live status updates</h3>
          <p className="text-sm text-muted mt-2">From confirmed to out for delivery — follow every step in My Orders.</p>
          <Link to="/orders" className="inline-block mt-4 btn-secondary py-2.5 text-sm">My Orders</Link>
        </div>
      </section>
    </div>
  );
}

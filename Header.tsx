import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Heart, Search, ShoppingCart, User, MapPin, Menu, X, Home, LayoutGrid, Package } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { useSettings } from '@/lib/useSettings';
import type { Category } from '@/lib/catalog';

type Props = { categories: Category[] };

export default function Header({ categories }: Props) {
  const { user, profile } = useAuth();
  const { count } = useCart();
  const settings = useSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const [query, setQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (q) navigate('/shop?q=' + encodeURIComponent(q));
  };

  const accountClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (user) {
      if (profile?.role === 'admin') navigate('/admin');
      else if (profile?.role === 'staff') navigate('/staff');
      else navigate('/account');
    } else navigate('/login?next=/account');
  };

  return (
    <div className="sticky top-0 z-50">
      <div className="bg-navy text-navy-100 text-[13px]">
        <div className="container-kb flex justify-between gap-3 py-1.5">
          <span className="flex items-center gap-1.5">
            <MapPin size={14} className="text-brand" />
            Delivery in <b className="text-white">Anpara only</b>
          </span>
          <span className="hidden sm:block">
            <span className="text-brand-100 font-semibold">UPI on orders ₹{settings.upi_min_order_value}+</span>
            <span className="mx-2 opacity-50">·</span>
            Cash on Delivery on ₹{settings.cod_min_order_value}+
          </span>
        </div>
      </div>

      <header className="bg-navy text-white shadow-navy">
        <div className="container-kb flex items-center gap-3 md:gap-4 py-3 flex-wrap">
          <button className="md:hidden p-1.5 -ml-1.5" onClick={() => setMenuOpen((o) => !o)} aria-label="Menu">
            {menuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>

          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <span className="w-11 h-11 rounded-[13px] bg-brand grid place-items-center font-display font-extrabold text-[19px] shadow-inner">
              KB
            </span>
            <span className="hidden min-[420px]:block">
              <span className="block font-display font-extrabold text-xl leading-tight">{settings.shop_name}</span>
              <span className="block text-[11px] text-navy-200 tracking-[0.08em] uppercase">Kitchen · Anpara</span>
            </span>
          </Link>

          <form onSubmit={submitSearch} role="search" className="order-last sm:order-none basis-full sm:basis-auto sm:flex-1 flex bg-white rounded-xl overflow-hidden min-w-0">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search induction, mixer, cooker, thali…"
              aria-label="Search products"
              className="flex-1 min-w-0 px-4 py-2.5 text-[15px] text-ink outline-none"
            />
            <button type="submit" aria-label="Search" className="bg-brand text-white px-5 grid place-items-center hover:bg-brand-dark transition">
              <Search size={20} />
            </button>
          </form>

          <nav className="flex items-center gap-1 ml-auto shrink-0">
            <Link to="/wishlist" className="hidden md:grid place-items-center text-[11px] font-semibold px-3 py-1.5 rounded-lg hover:bg-white/10 transition text-center">
              <Heart size={21} className="mb-0.5" />
              Wishlist
            </Link>
            <a href="/account" onClick={accountClick} className="grid place-items-center text-[11px] font-semibold px-3 py-1.5 rounded-lg hover:bg-white/10 transition text-center">
              <User size={21} className="mb-0.5" />
              <span className="hidden md:block">{user ? 'Account' : 'Sign in'}</span>
            </a>
            <Link to="/cart" className="relative grid place-items-center text-[11px] font-semibold px-3 py-1.5 rounded-lg hover:bg-white/10 transition text-center">
              <ShoppingCart size={21} className="mb-0.5" />
              <span className="hidden md:block">Cart</span>
              {count > 0 && (
                <span className="absolute top-0 right-1 bg-brand text-white text-[10px] font-bold min-w-[17px] h-[17px] rounded-full grid place-items-center px-1">
                  {count}
                </span>
              )}
            </Link>
          </nav>
        </div>

        {menuOpen && (
          <div className="md:hidden border-t border-white/10 bg-navy-light">
            <div className="container-kb py-3 grid gap-1">
              {categories.map((c) => (
                <Link key={c.id} to={'/shop?cat=' + c.slug} className="px-3 py-2.5 rounded-lg text-sm font-semibold hover:bg-white/10">
                  {c.name}
                </Link>
              ))}
              <hr className="border-white/10 my-1" />
              <Link to="/wishlist" className="px-3 py-2.5 rounded-lg text-sm font-semibold hover:bg-white/10">Wishlist</Link>
              <Link to="/orders" className="px-3 py-2.5 rounded-lg text-sm font-semibold hover:bg-white/10">My Orders</Link>
              <Link to="/support" className="px-3 py-2.5 rounded-lg text-sm font-semibold hover:bg-white/10">Contact & Support</Link>
            </div>
          </div>
        )}
      </header>

      <nav className="hidden md:block bg-white border-b border-line" aria-label="Categories">
        <div className="container-kb flex gap-1 overflow-x-auto no-scrollbar py-2">
          <NavLink
            to="/shop"
            end
            className={({ isActive }) =>
              'shrink-0 px-3.5 py-2 rounded-lg text-[13px] font-semibold transition ' +
              (isActive ? 'bg-brand-50 text-brand-dark' : 'text-navy hover:bg-brand-50 hover:text-brand-dark')
            }
          >
            All Products
          </NavLink>
          {categories.map((c) => (
            <Link
              key={c.id}
              to={'/shop?cat=' + c.slug}
              className="shrink-0 px-3.5 py-2 rounded-lg text-[13px] font-semibold text-navy hover:bg-brand-50 hover:text-brand-dark transition"
            >
              {c.name}
            </Link>
          ))}
          <Link to="/support" className="ml-auto shrink-0 px-3.5 py-2 rounded-lg text-[13px] font-semibold text-navy hover:bg-brand-50 hover:text-brand-dark transition">
            Contact & Support
          </Link>
        </div>
      </nav>

      <nav className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-white border-t border-line shadow-[0_-6px_22px_rgba(20,43,74,.09)]">
        <div className="grid grid-cols-5 max-w-lg mx-auto">
          {[
            { to: '/', icon: Home, label: 'Home', end: true },
            { to: '/shop', icon: LayoutGrid, label: 'Shop', end: false },
            { to: '/wishlist', icon: Heart, label: 'Wishlist', end: false },
            { to: '/orders', icon: Package, label: 'Orders', end: false },
            { to: '/cart', icon: ShoppingCart, label: 'Cart', end: false },
          ].map(({ to, icon: Icon, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                'relative text-center text-[11px] font-semibold py-2 transition ' +
                (isActive ? 'text-brand-dark' : 'text-muted')
              }
            >
              <Icon size={21} className="mx-auto mb-0.5" />
              {label}
              {to === '/cart' && count > 0 && (
                <span className="absolute top-0.5 right-[22%] bg-brand text-white text-[10px] font-bold min-w-[16px] h-4 rounded-full grid place-items-center px-1">
                  {count}
                </span>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}

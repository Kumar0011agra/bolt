import { Link } from 'react-router-dom';
import { MapPin, Phone, Clock, MessageCircle } from 'lucide-react';
import { useSettings } from '@/lib/useSettings';
import type { Category } from '@/lib/catalog';

export default function Footer({ categories }: { categories: Category[] }) {
  const settings = useSettings();
  return (
    <footer className="mt-12 bg-white border-t border-line pb-24 md:pb-0">
      <div className="container-kb py-10 grid gap-10 md:grid-cols-4">
        <div>
          <div className="flex items-center gap-2.5 mb-3">
            <span className="w-10 h-10 rounded-xl bg-brand grid place-items-center font-display font-extrabold text-white">KB</span>
            <span className="font-display font-extrabold text-navy text-lg">{settings.shop_name}</span>
          </div>
          <p className="text-sm text-muted leading-relaxed">{settings.shop_tagline}</p>
        </div>

        <div>
          <h4 className="text-sm font-bold mb-3">Categories</h4>
          <ul className="grid gap-1.5 text-sm text-muted">
            {categories.slice(0, 6).map((c) => (
              <li key={c.id}>
                <Link to={'/shop?cat=' + c.slug} className="hover:text-brand-dark transition">{c.name}</Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-bold mb-3">Shopping</h4>
          <ul className="grid gap-1.5 text-sm text-muted">
            <li><Link to="/orders" className="hover:text-brand-dark transition">My Orders</Link></li>
            <li><Link to="/wishlist" className="hover:text-brand-dark transition">Wishlist</Link></li>
            <li><Link to="/account" className="hover:text-brand-dark transition">My Account</Link></li>
            <li><Link to="/support" className="hover:text-brand-dark transition">Returns & Support</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-bold mb-3">Contact</h4>
          <ul className="grid gap-2.5 text-sm text-muted">
            <li className="flex gap-2"><MapPin size={16} className="shrink-0 mt-0.5 text-brand-dark" />{settings.shop_address}</li>
            <li className="flex gap-2"><Clock size={16} className="shrink-0 mt-0.5 text-brand-dark" />{settings.shop_timings}</li>
            {settings.support_phone && (
              <li className="flex gap-2">
                <Phone size={16} className="shrink-0 mt-0.5 text-brand-dark" />
                <a href={'tel:' + settings.support_phone} className="hover:text-brand-dark">{settings.support_phone}</a>
              </li>
            )}
            {settings.support_whatsapp && (
              <li className="flex gap-2">
                <MessageCircle size={16} className="shrink-0 mt-0.5 text-brand-dark" />
                <a href={'https://wa.me/' + settings.support_whatsapp.replace(/\D/g, '')} target="_blank" rel="noreferrer" className="hover:text-brand-dark">WhatsApp us</a>
              </li>
            )}
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="container-kb py-4 text-xs text-muted flex flex-wrap gap-x-4 gap-y-1 justify-between">
          <span>© {new Date().getFullYear()} {settings.shop_name}</span>
          <span>UPI on ₹{settings.upi_min_order_value}+ · COD on ₹{settings.cod_min_order_value}+ · Anpara delivery only</span>
        </div>
      </div>
    </footer>
  );
}

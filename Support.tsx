import { MapPin, Phone, Clock, MessageCircle } from 'lucide-react';
import { useSettings } from '@/lib/useSettings';

export default function Support() {
  const settings = useSettings();
  return (
    <div className="container-kb py-8">
      <h1 className="text-2xl sm:text-3xl font-extrabold">Contact & Support</h1>
      <p className="text-muted mt-2 max-w-2xl">
        Questions about a product, price or your order? Reach the shop directly — we are happy to help.
      </p>

      <div className="grid md:grid-cols-2 gap-4 mt-8">
        <div className="bg-navy rounded-3xl text-white p-7">
          <h2 className="text-white text-xl font-extrabold">Kumar Bartan</h2>
          <p className="text-navy-100 text-sm mt-2">{settings.shop_tagline}</p>
          <div className="grid gap-3 mt-6">
            <div className="bg-white/[.07] border border-white/[.13] rounded-2xl p-4">
              <b className="block text-brand-100 text-xs uppercase tracking-[.07em] mb-1">Phone / WhatsApp</b>
              {settings.support_phone ? (
                <a href={'tel:' + settings.support_phone} className="text-white font-semibold">{settings.support_phone}</a>
              ) : (
                <span className="text-navy-200 italic">To be added</span>
              )}
            </div>
            <div className="bg-white/[.07] border border-white/[.13] rounded-2xl p-4">
              <b className="block text-brand-100 text-xs uppercase tracking-[.07em] mb-1">Shop address</b>
              <span className="text-white">{settings.shop_address}</span>
            </div>
            <div className="bg-white/[.07] border border-white/[.13] rounded-2xl p-4">
              <b className="block text-brand-100 text-xs uppercase tracking-[.07em] mb-1">Shop timings</b>
              <span className="text-white">{settings.shop_timings}</span>
            </div>
            <div className="bg-white/[.07] border border-white/[.13] rounded-2xl p-4">
              <b className="block text-brand-100 text-xs uppercase tracking-[.07em] mb-1">Delivery area</b>
              <span className="text-white">Anpara only</span>
            </div>
          </div>
        </div>

        <div className="grid gap-4 content-start">
          <div className="card p-5 flex gap-3.5">
            <span className="w-11 h-11 shrink-0 rounded-xl bg-brand-50 text-brand-dark grid place-items-center"><Phone size={20} /></span>
            <div>
              <h3 className="font-bold">Call or WhatsApp</h3>
              <p className="text-sm text-muted mt-1">
                Fastest way to reach us. Ask about stock, prices, or an order you placed.
              </p>
            </div>
          </div>
          <div className="card p-5 flex gap-3.5">
            <span className="w-11 h-11 shrink-0 rounded-xl bg-brand-50 text-brand-dark grid place-items-center"><Clock size={20} /></span>
            <div>
              <h3 className="font-bold">Returns & replacements</h3>
              <p className="text-sm text-muted mt-1">
                Delivered something broken or not as expected? Open <b>My Orders → the delivered order → Return / Replace</b> and we will pick it up.
              </p>
            </div>
          </div>
          <div className="card p-5 flex gap-3.5">
            <span className="w-11 h-11 shrink-0 rounded-xl bg-brand-50 text-brand-dark grid place-items-center"><MessageCircle size={20} /></span>
            <div>
              <h3 className="font-bold">Order help</h3>
              <p className="text-sm text-muted mt-1">
                Track any order under <b>My Orders</b>. For cancellations after dispatch or payment questions, contact us with your order number (KB-…).
              </p>
            </div>
          </div>
          <div className="card p-5 flex gap-3.5">
            <span className="w-11 h-11 shrink-0 rounded-xl bg-brand-50 text-brand-dark grid place-items-center"><MapPin size={20} /></span>
            <div>
              <h3 className="font-bold">Delivery area</h3>
              <p className="text-sm text-muted mt-1">
                We currently deliver only within Anpara (pincode 231225). Enter your pincode at checkout to confirm.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

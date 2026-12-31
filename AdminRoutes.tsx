import { useState } from 'react';
import { Routes, Route, NavLink, Link, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Package, Tags, ShoppingCart, Users, Boxes, Truck,
  ReceiptIndianRupee, BarChart3, Ticket, MapPin, Undo2, Settings, LogOut, Store, Menu, X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import Dashboard from '@/pages/admin/Dashboard';
import Products from '@/pages/admin/Products';
import Categories from '@/pages/admin/Categories';
import Orders from '@/pages/admin/Orders';
import Customers from '@/pages/admin/Customers';
import Inventory from '@/pages/admin/Inventory';
import Purchases from '@/pages/admin/Purchases';
import Expenses from '@/pages/admin/Expenses';
import Reports from '@/pages/admin/Reports';
import Coupons from '@/pages/admin/Coupons';
import Delivery from '@/pages/admin/Delivery';
import Returns from '@/pages/admin/Returns';
import AdminSettings from '@/pages/admin/AdminSettings';

const NAV = [
  { to: '/admin', icon: LayoutDashboard, label: 'Dashboard', end: true },
  { to: '/admin/products', icon: Package, label: 'Products' },
  { to: '/admin/categories', icon: Tags, label: 'Categories' },
  { to: '/admin/inventory', icon: Boxes, label: 'Inventory' },
  { to: '/admin/orders', icon: ShoppingCart, label: 'Orders' },
  { to: '/admin/returns', icon: Undo2, label: 'Returns' },
  { to: '/admin/delivery', icon: Truck, label: 'Delivery' },
  { to: '/admin/customers', icon: Users, label: 'Customers' },
  { to: '/admin/purchases', icon: ReceiptIndianRupee, label: 'Purchases' },
  { to: '/admin/expenses', icon: ReceiptIndianRupee, label: 'Expenses' },
  { to: '/admin/reports', icon: BarChart3, label: 'Reports' },
  { to: '/admin/coupons', icon: Ticket, label: 'Coupons' },
  { to: '/admin/settings', icon: Settings, label: 'Settings' },
];

export default function AdminRoutes() {
  return (
    <Routes>
      <Route path="*" element={<AdminShell />} />
    </Routes>
  );
}

function AdminShell() {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen bg-surface flex">
      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 z-50 h-screen w-60 bg-navy text-white flex flex-col transition-transform ${open ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}
      >
        <div className="flex items-center gap-2.5 px-5 py-4 border-b border-white/10">
          <span className="w-9 h-9 rounded-xl bg-brand grid place-items-center font-display font-extrabold">KB</span>
          <div>
            <p className="font-display font-extrabold leading-tight">Kumar Bartan</p>
            <p className="text-[11px] text-navy-200 uppercase tracking-wider">Admin panel</p>
          </div>
          <button className="ml-auto lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X size={20} /></button>
        </div>
        <nav className="flex-1 overflow-y-auto py-3 px-2.5 grid gap-0.5 content-start">
          {NAV.map(({ to, icon: Icon, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                'flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ' +
                (isActive ? 'bg-brand text-white' : 'text-navy-100 hover:bg-white/10')
              }
            >
              <Icon size={17} /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-white/10 p-3.5 grid gap-2">
          <Link to="/" className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-navy-100 hover:bg-white/10">
            <Store size={17} /> View store
          </Link>
          <div className="flex items-center gap-2.5 px-3.5 py-1">
            <span className="w-8 h-8 rounded-full bg-white/10 grid place-items-center text-xs font-bold uppercase">
              {(profile?.full_name ?? 'A').charAt(0)}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{profile?.full_name || 'Admin'}</p>
              <p className="text-[11px] text-navy-200 capitalize">{profile?.role}</p>
            </div>
            <button
              onClick={async () => { await signOut(); navigate('/'); }}
              className="ml-auto text-navy-100 hover:text-white"
              aria-label="Sign out"
            ><LogOut size={17} /></button>
          </div>
        </div>
      </aside>

      {open && <div className="fixed inset-0 bg-navy/50 z-40 lg:hidden" onClick={() => setOpen(false)} />}

      {/* Content */}
      <div className="flex-1 min-w-0">
        <header className="lg:hidden sticky top-0 z-30 bg-navy text-white flex items-center gap-3 px-4 py-3">
          <button onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={22} /></button>
          <span className="font-display font-extrabold">Admin</span>
        </header>
        <main className="p-4 sm:p-6 lg:p-8 max-w-7xl">
          <Routes>
            <Route index element={<Dashboard />} />
            <Route path="products" element={<Products />} />
            <Route path="categories" element={<Categories />} />
            <Route path="orders" element={<Orders />} />
            <Route path="customers" element={<Customers />} />
            <Route path="inventory" element={<Inventory />} />
            <Route path="purchases" element={<Purchases />} />
            <Route path="expenses" element={<Expenses />} />
            <Route path="reports" element={<Reports />} />
            <Route path="coupons" element={<Coupons />} />
            <Route path="delivery" element={<Delivery />} />
            <Route path="returns" element={<Returns />} />
            <Route path="settings" element={<AdminSettings />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

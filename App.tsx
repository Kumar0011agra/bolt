import { useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { CartProvider } from '@/context/CartContext';
import { WishlistProvider } from '@/context/WishlistContext';
import { ToastProvider } from '@/context/ToastContext';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { fetchCategories, type Category } from '@/lib/catalog';
import CustomerRoutes from '@/routes/CustomerRoutes';
import AdminRoutes from '@/routes/AdminRoutes';
import StaffRoutes from '@/routes/StaffRoutes';
import { Loader2 } from 'lucide-react';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function Shell() {
  const { loading } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);

  useEffect(() => {
    fetchCategories().then(setCategories);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen grid place-items-center bg-surface">
        <Loader2 size={34} className="animate-spin text-navy" />
      </div>
    );
  }

  return (
    <BrowserRouter>
      <ScrollToTop />
      <RoutesShell categories={categories} />
    </BrowserRouter>
  );
}

function RoutesShell({ categories }: { categories: Category[] }) {
  const location = useLocation();
  const isAdminArea = location.pathname.startsWith('/admin');
  const isStaffArea = location.pathname.startsWith('/staff');

  if (isAdminArea) return <AdminRoutes />;
  if (isStaffArea) return <StaffRoutes />;

  return (
    <div className="min-h-screen flex flex-col">
      <Header categories={categories} />
      <main className="flex-1">
        <CustomerRoutes categories={categories} />
      </main>
      <Footer categories={categories} />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <CartProvider>
          <WishlistProvider>
            <Shell />
          </WishlistProvider>
        </CartProvider>
      </AuthProvider>
    </ToastProvider>
  );
}

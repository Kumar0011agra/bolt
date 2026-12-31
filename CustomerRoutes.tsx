import { Routes, Route } from 'react-router-dom';
import Home from '@/pages/Home';
import Shop from '@/pages/Shop';
import ProductDetail from '@/pages/ProductDetail';
import Cart from '@/pages/Cart';
import Checkout from '@/pages/Checkout';
import Login from '@/pages/Login';
import Orders from '@/pages/Orders';
import OrderPlaced from '@/pages/OrderPlaced';
import Wishlist from '@/pages/Wishlist';
import Account from '@/pages/Account';
import Support from '@/pages/Support';

export default function CustomerRoutes({ categories }: { categories: any[] }) {
  return (
    <Routes>
      <Route path="/" element={<Home categories={categories} />} />
      <Route path="/shop" element={<Shop categories={categories} />} />
      <Route path="/product/:slug" element={<ProductDetail />} />
      <Route path="/cart" element={<Cart />} />
      <Route path="/checkout" element={<Checkout />} />
      <Route path="/login" element={<Login />} />
      <Route path="/orders" element={<Orders />} />
      <Route path="/order-placed/:id" element={<OrderPlaced />} />
      <Route path="/wishlist" element={<Wishlist />} />
      <Route path="/account" element={<Account />} />
      <Route path="/support" element={<Support />} />
      <Route path="*" element={<Home categories={categories} />} />
    </Routes>
  );
}

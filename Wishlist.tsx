import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, ImageOff } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useWishlist } from '@/context/WishlistContext';
import ProductCard from '@/components/ProductCard';
import type { ProductListItem } from '@/lib/catalog';

const PRODUCT_SELECT = `id, name, slug, description, brand, category_id, rating_avg, rating_count,
  category:categories(id, name, slug),
  product_images(id, url, alt, sort_order),
  product_variants(id, name, sku, price, mrp, stock_qty, low_stock_threshold, is_active)`;

export default function Wishlist() {
  const { user } = useAuth();
  const { productIds } = useWishlist();
  const [products, setProducts] = useState<ProductListItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    supabase
      .from('wishlist_items')
      .select(`product_id, products(${PRODUCT_SELECT})`)
      .eq('user_id', user.id)
      .then(({ data }) => {
        const list = (data ?? [])
          .map((r: any) => r.products)
          .filter(Boolean)
          .map((p: any) => {
            const variants = p.product_variants ?? [];
            const prices = variants.map((v: any) => Number(v.price));
            const minPrice = prices.length ? Math.min(...prices) : 0;
            const maxMRP = prices.length ? Math.max(...variants.map((v: any) => Number(v.mrp))) : 0;
            return {
              ...p,
              minPrice,
              maxMRP,
              inStock: variants.some((v: any) => v.stock_qty > 0),
              discountPct: maxMRP > minPrice ? Math.round(((maxMRP - minPrice) / maxMRP) * 100) : 0,
            };
          });
        setProducts(list);
        setLoading(false);
      });
  }, [user?.id, productIds.size]);

  if (!user) {
    return (
      <div className="container-kb py-16 text-center">
        <Heart size={44} className="mx-auto text-navy-200" />
        <h1 className="text-2xl font-extrabold mt-4">Sign in to see your wishlist</h1>
        <p className="text-muted mt-2 text-sm">Save products you love and find them here anytime.</p>
        <Link to="/login?next=/wishlist" className="btn-primary mt-6">Sign in</Link>
      </div>
    );
  }

  return (
    <div className="container-kb py-6">
      <h1 className="text-2xl sm:text-3xl font-extrabold mb-5">My Wishlist</h1>
      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 animate-pulse">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="rounded-2xl bg-navy-50 h-64" />)}
        </div>
      ) : products.length === 0 ? (
        <div className="card p-10 text-center">
          <ImageOff size={36} className="mx-auto text-navy-200" />
          <h3 className="font-bold text-lg mt-3">Your wishlist is empty</h3>
          <p className="text-sm text-muted mt-1.5">Tap the heart on any product to save it here.</p>
          <Link to="/shop" className="btn-primary mt-5">Browse products</Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {products.map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
      )}
    </div>
  );
}

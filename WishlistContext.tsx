import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';

type WishlistState = {
  productIds: Set<string>;
  loading: boolean;
  toggle: (productId: string) => Promise<void>;
  refresh: () => Promise<void>;
};

const WishlistContext = createContext<WishlistState>({
  productIds: new Set(),
  loading: true,
  toggle: async () => {},
  refresh: async () => {},
});

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [productIds, setProductIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    if (!user) {
      setProductIds(new Set());
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data } = await supabase
      .from('wishlist_items')
      .select('product_id')
      .eq('user_id', user.id);
    if (data) setProductIds(new Set(data.map((r: any) => r.product_id)));
    setLoading(false);
  };

  useEffect(() => {
    (async () => {
      await refresh();
    })();
  }, [user?.id]);

  const toggle = async (productId: string) => {
    if (!user) return;
    if (productIds.has(productId)) {
      const { error } = await supabase
        .from('wishlist_items')
        .delete()
        .eq('user_id', user.id)
        .eq('product_id', productId);
      if (!error) {
        const next = new Set(productIds);
        next.delete(productId);
        setProductIds(next);
      }
    } else {
      const { error } = await supabase
        .from('wishlist_items')
        .insert({ product_id: productId });
      if (!error) {
        const next = new Set(productIds);
        next.add(productId);
        setProductIds(next);
      }
    }
  };

  return (
    <WishlistContext.Provider value={{ productIds, loading, toggle, refresh }}>
      {children}
    </WishlistContext.Provider>
  );
}

export const useWishlist = () => useContext(WishlistContext);

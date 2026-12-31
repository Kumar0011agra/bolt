import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';

export type CartItem = {
  id: string;
  variant_id: string;
  qty: number;
  variant: {
    id: string;
    name: string;
    sku: string;
    price: number;
    mrp: number;
    stock_qty: number;
    product_id: string;
    product_name: string;
    product_slug: string;
    image_url: string | null;
  };
};

type CartState = {
  items: CartItem[];
  loading: boolean;
  count: number;
  subtotal: number;
  add: (variantId: string, qty?: number) => Promise<string | null>;
  setQty: (variantId: string, qty: number) => Promise<void>;
  remove: (variantId: string) => Promise<void>;
  clear: () => Promise<void>;
  refresh: () => Promise<void>;
};

const CartContext = createContext<CartState>({
  items: [],
  loading: true,
  count: 0,
  subtotal: 0,
  add: async () => null,
  setQty: async () => {},
  remove: async () => {},
  clear: async () => {},
  refresh: async () => {},
});

const VARIANT_SELECT = `id, variant_id, qty,
  variants!inner(id, name, sku, price, mrp, stock_qty, is_active, product_id,
    products!inner(id, name, slug, is_active, product_images(url, sort_order)))`;

function mapRow(row: any): CartItem {
  const v = row.variants;
  const img = (v.products?.product_images ?? []).sort(
    (a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
  )[0];
  return {
    id: row.id,
    variant_id: row.variant_id,
    qty: row.qty,
    variant: {
      id: v.id,
      name: v.name,
      sku: v.sku,
      price: Number(v.price),
      mrp: Number(v.mrp),
      stock_qty: v.stock_qty,
      product_id: v.product_id,
      product_name: v.products.name,
      product_slug: v.products.slug,
      image_url: img?.url ?? null,
    },
  };
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [items, setItems] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    if (!user) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from('cart_items')
      .select(VARIANT_SELECT)
      .eq('user_id', user.id)
      .order('created_at', { ascending: true });
    if (!error && data) setItems((data as any[]).map(mapRow));
    else if (error) console.error(error.message);
    setLoading(false);
  };

  useEffect(() => {
    (async () => {
      await refresh();
    })();
  }, [user?.id]);

  const add = async (variantId: string, qty = 1): Promise<string | null> => {
    if (!user) return 'Please sign in to add items to your cart';
    const existing = items.find((i) => i.variant_id === variantId);
    if (existing) {
      const next = Math.min(existing.qty + qty, existing.variant.stock_qty);
      if (next === existing.qty) return 'Only ' + existing.variant.stock_qty + ' in stock';
      const { error } = await supabase
        .from('cart_items')
        .update({ qty: next })
        .eq('user_id', user.id)
        .eq('variant_id', variantId);
      if (error) return error.message;
    } else {
      const { error } = await supabase
        .from('cart_items')
        .insert({ variant_id: variantId, qty });
      if (error) return error.message;
    }
    await refresh();
    return null;
  };

  const setQty = async (variantId: string, qty: number) => {
    if (!user) return;
    if (qty <= 0) return remove(variantId);
    const { error } = await supabase
      .from('cart_items')
      .update({ qty })
      .eq('user_id', user.id)
      .eq('variant_id', variantId);
    if (!error) await refresh();
  };

  const remove = async (variantId: string) => {
    if (!user) return;
    const { error } = await supabase
      .from('cart_items')
      .delete()
      .eq('user_id', user.id)
      .eq('variant_id', variantId);
    if (!error) await refresh();
  };

  const clear = async () => {
    if (!user) return;
    await supabase.from('cart_items').delete().eq('user_id', user.id);
    setItems([]);
  };

  const count = items.reduce((s, i) => s + i.qty, 0);
  const subtotal = items.reduce((s, i) => s + i.qty * i.variant.price, 0);

  return (
    <CartContext.Provider
      value={{ items, loading, count, subtotal, add, setQty, remove, clear, refresh }}
    >
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => useContext(CartContext);

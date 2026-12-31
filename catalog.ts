import { supabase } from '@/lib/supabase';

export type Category = {
  id: string;
  name: string;
  slug: string;
  parent_id: string | null;
  icon: string | null;
  sort_order: number;
  is_active?: boolean;
};

export type ProductImage = { id: string; url: string; alt: string | null; sort_order: number };

export type Variant = {
  id: string;
  name: string;
  sku: string;
  price: number;
  mrp: number;
  stock_qty: number;
  low_stock_threshold: number;
  is_active: boolean;
};

export type Product = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  brand: string | null;
  category_id: string | null;
  rating_avg: number;
  rating_count: number;
  category?: { id: string; name: string; slug: string } | null;
  product_images: ProductImage[];
  product_variants: Variant[];
};

let categoryCache: Category[] | null = null;

export async function fetchCategories(force = false): Promise<Category[]> {
  if (categoryCache && !force) return categoryCache;
  const { data, error } = await supabase
    .from('categories')
    .select('id, name, slug, parent_id, icon, sort_order')
    .order('sort_order');
  if (error) {
    console.error(error.message);
    return categoryCache ?? [];
  }
  categoryCache = (data ?? []) as Category[];
  return categoryCache;
}

export type ProductQuery = {
  search?: string;
  categorySlug?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: 'new' | 'price_asc' | 'price_desc' | 'popular';
  limit?: number;
  excludeId?: string;
};

const PRODUCT_SELECT = `id, name, slug, description, brand, category_id, rating_avg, rating_count,
  category:categories(id, name, slug),
  product_images(id, url, alt, sort_order),
  product_variants(id, name, sku, price, mrp, stock_qty, low_stock_threshold, is_active)`;

function decorate(p: any): Product & { minPrice: number; maxMRP: number; inStock: boolean; discountPct: number } {
  const variants = (p.product_variants ?? []) as Variant[];
  const prices = variants.map((v) => v.price).filter((n) => !isNaN(n));
  const minPrice = prices.length ? Math.min(...prices) : 0;
  const maxMRP = prices.length ? Math.max(...variants.map((v) => v.mrp)) : 0;
  const inStock = variants.some((v) => v.stock_qty > 0);
  const discountPct = maxMRP > minPrice ? Math.round(((maxMRP - minPrice) / maxMRP) * 100) : 0;
  return { ...(p as Product), minPrice, maxMRP, inStock, discountPct };
}

export type ProductListItem = ReturnType<typeof decorate>;

export async function fetchProducts(q: ProductQuery = {}): Promise<ProductListItem[]> {
  let query = supabase.from('products').select(PRODUCT_SELECT).eq('is_active', true);

  if (q.categorySlug) query = query.eq('category.slug', q.categorySlug);
  if (q.search) {
    const term = `%${q.search}%`;
    query = query.or(`name.ilike.${term},description.ilike.${term},brand.ilike.${term}`);
  }
  if (q.excludeId) query = query.neq('id', q.excludeId);

  if (q.sort === 'price_asc') query = query.order('product_variants(price)', { ascending: true });
  else if (q.sort === 'price_desc') query = query.order('product_variants(price)', { ascending: false });
  else if (q.sort === 'popular') query = query.order('rating_count', { ascending: false });
  else query = query.order('created_at', { ascending: false });

  if (q.limit) query = query.limit(q.limit);

  const { data, error } = await query;
  if (error) {
    console.error(error.message);
    return [];
  }
  let list = (data ?? []).map(decorate);
  if (q.minPrice != null) list = list.filter((p) => p.minPrice >= q.minPrice!);
  if (q.maxPrice != null) list = list.filter((p) => p.minPrice <= q.maxPrice!);
  if (q.sort === 'price_asc') list.sort((a, b) => a.minPrice - b.minPrice);
  if (q.sort === 'price_desc') list.sort((a, b) => b.minPrice - a.minPrice);
  return list;
}

export async function fetchProductBySlug(slug: string): Promise<ProductListItem | null> {
  const { data, error } = await supabase
    .from('products')
    .select(PRODUCT_SELECT)
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle();
  if (error || !data) return null;
  return decorate(data);
}

export async function fetchProductReviews(productId: string) {
  const { data } = await supabase
    .from('reviews')
    .select('id, rating, title, body, created_at, user_id, profiles(full_name)')
    .eq('product_id', productId)
    .eq('is_approved', true)
    .order('created_at', { ascending: false });
  return (data ?? []).map((r: any) => ({
    id: r.id as string,
    rating: r.rating as number,
    title: r.title as string | null,
    body: r.body as string | null,
    created_at: r.created_at as string,
    user_id: r.user_id as string,
    profiles: Array.isArray(r.profiles) ? r.profiles[0] ?? null : r.profiles,
  }));
}

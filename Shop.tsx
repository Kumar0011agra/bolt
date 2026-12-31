import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SlidersHorizontal } from 'lucide-react';
import { fetchProducts, type Category, type ProductListItem } from '@/lib/catalog';
import ProductCard from '@/components/ProductCard';

type Props = { categories: Category[] };

const SORTS = [
  { value: 'new', label: 'Newest' },
  { value: 'popular', label: 'Most reviewed' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
] as const;

export default function Shop({ categories }: Props) {
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const categorySlug = params.get('cat') ?? '';
  const sort = (params.get('sort') ?? 'new') as 'new' | 'popular' | 'price_asc' | 'price_desc';
  const minPrice = params.get('min') ? Number(params.get('min')) : undefined;
  const maxPrice = params.get('max') ? Number(params.get('max')) : undefined;

  const [products, setProducts] = useState<ProductListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const activeCategory = useMemo(
    () => categories.find((c) => c.slug === categorySlug),
    [categories, categorySlug],
  );

  useEffect(() => {
    setLoading(true);
    fetchProducts({ search, categorySlug, sort, minPrice, maxPrice }).then((p) => {
      setProducts(p);
      setLoading(false);
    });
  }, [search, categorySlug, sort, minPrice, maxPrice]);

  const update = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === '') next.delete(k);
      else next.set(k, v);
    }
    setParams(next);
  };

  return (
    <div className="container-kb py-6">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">
            {search ? `Results for “${search}”` : activeCategory ? activeCategory.name : 'All Products'}
          </h1>
          <p className="text-sm text-muted mt-1">{products.length} product{products.length === 1 ? '' : 's'}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setFiltersOpen((o) => !o)}
            className="btn-secondary py-2.5 text-sm lg:hidden"
          >
            <SlidersHorizontal size={16} /> Filters
          </button>
          <select
            value={sort}
            onChange={(e) => update({ sort: e.target.value })}
            className="input py-2.5 text-sm w-auto"
            aria-label="Sort products"
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        <aside className={`${filtersOpen ? 'block' : 'hidden'} lg:block w-full lg:w-56 shrink-0`}>
          <div className="card p-4 lg:sticky lg:top-36">
            <h3 className="text-sm font-bold mb-2.5">Category</h3>
            <div className="grid gap-1 text-sm">
              <button
                onClick={() => update({ cat: undefined })}
                className={`text-left px-3 py-2 rounded-lg font-semibold transition ${!categorySlug ? 'bg-brand-50 text-brand-dark' : 'text-navy hover:bg-surface'}`}
              >
                All Products
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  onClick={() => update({ cat: c.slug })}
                  className={`text-left px-3 py-2 rounded-lg font-semibold transition ${categorySlug === c.slug ? 'bg-brand-50 text-brand-dark' : 'text-navy hover:bg-surface'}`}
                >
                  {c.name}
                </button>
              ))}
            </div>

            <h3 className="text-sm font-bold mt-5 mb-2.5">Price</h3>
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                update({ min: (fd.get('min') as string) || undefined, max: (fd.get('max') as string) || undefined });
              }}
            >
              <input name="min" type="number" min="0" placeholder="Min" defaultValue={minPrice ?? ''} className="input px-2.5 py-2 text-sm" />
              <input name="max" type="number" min="0" placeholder="Max" defaultValue={maxPrice ?? ''} className="input px-2.5 py-2 text-sm" />
              <button className="btn-navy px-3 py-2 text-sm">Go</button>
            </form>
            {(minPrice != null || maxPrice != null) && (
              <button onClick={() => update({ min: undefined, max: undefined })} className="mt-2 text-xs font-semibold text-brand-dark hover:underline">
                Clear price filter
              </button>
            )}
          </div>
        </aside>

        <div className="flex-1">
          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 animate-pulse">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="rounded-2xl bg-navy-50 h-64" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="card p-10 text-center">
              <h3 className="font-bold text-lg">No products found</h3>
              <p className="text-sm text-muted mt-1.5">
                {search ? 'Try a different search, or check back soon — the shop is adding products.' : 'Products will appear here as soon as the shop adds them.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {products.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

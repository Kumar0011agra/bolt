import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Heart, ShoppingBag, Star, ImageOff, ChevronRight, Truck, RotateCcw, ShieldCheck } from 'lucide-react';
import { fetchProductBySlug, fetchProductReviews, fetchProducts, type ProductListItem } from '@/lib/catalog';
import { useCart } from '@/context/CartContext';
import { useWishlist } from '@/context/WishlistContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { supabase } from '@/lib/supabase';
import { formatINR, formatDate } from '@/lib/format';
import ProductCard from '@/components/ProductCard';

type Review = Awaited<ReturnType<typeof fetchProductReviews>>[number];

export default function ProductDetail() {
  const { slug } = useParams<{ slug: string }>();
  const { add } = useCart();
  const { productIds, toggle } = useWishlist();
  const { user } = useAuth();
  const { toast } = useToast();

  const [product, setProduct] = useState<ProductListItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [imgIdx, setImgIdx] = useState(0);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [related, setRelated] = useState<ProductListItem[]>([]);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    setLoading(true);
    setImgIdx(0);
    setQty(1);
    fetchProductBySlug(slug ?? '').then(async (p) => {
      setProduct(p);
      setVariantId(p?.product_variants?.[0]?.id ?? null);
      setLoading(false);
      if (p) {
        const [r, rel] = await Promise.all([
          fetchProductReviews(p.id),
          fetchProducts({ categorySlug: p.category?.slug, limit: 4, excludeId: p.id }),
        ]);
        setReviews(r);
        setRelated(rel);
      }
    });
  }, [slug]);

  if (loading) {
    return (
      <div className="container-kb py-10 grid md:grid-cols-2 gap-8 animate-pulse">
        <div className="rounded-2xl bg-navy-50 aspect-square" />
        <div className="space-y-4">
          <div className="h-8 bg-navy-50 rounded w-3/4" />
          <div className="h-6 bg-navy-50 rounded w-1/3" />
          <div className="h-24 bg-navy-50 rounded" />
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="container-kb py-16 text-center">
        <h1 className="text-2xl font-extrabold">Product not found</h1>
        <p className="text-muted mt-2">It may have been removed or renamed.</p>
        <Link to="/shop" className="btn-primary mt-6">Back to shop</Link>
      </div>
    );
  }

  const images = product.product_images ?? [];
  const variant = product.product_variants.find((v) => v.id === variantId) ?? product.product_variants[0];
  const wished = productIds.has(product.id);
  const discountPct = variant && variant.mrp > variant.price
    ? Math.round(((variant.mrp - variant.price) / variant.mrp) * 100)
    : 0;
  const lowStock = variant && variant.stock_qty > 0 && variant.stock_qty <= variant.low_stock_threshold;

  const onAdd = async (goToCart: boolean) => {
    if (!variant) return;
    setAdding(true);
    const err = await add(variant.id, qty);
    setAdding(false);
    if (err) toast(err, 'error');
    else {
      toast('Added to cart');
      if (goToCart) window.location.href = '/cart';
    }
  };

  const submitReview = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) {
      toast('Please sign in to write a review', 'error');
      return;
    }
    const fd = new FormData(e.currentTarget);
    const rating = Number(fd.get('rating'));
    const title = (fd.get('title') as string)?.trim();
    const body = (fd.get('body') as string)?.trim();
    if (!rating) {
      toast('Please choose a star rating', 'error');
      return;
    }
    const { error } = await supabase.from('reviews').insert({
      product_id: product.id,
      rating,
      title: title || null,
      body: body || null,
    });
    if (error) {
      toast(error.message.includes('duplicate') ? 'You already reviewed this product' : error.message, 'error');
    } else {
      toast('Review submitted — thank you!');
      (e.target as HTMLFormElement).reset();
      fetchProductReviews(product.id).then(setReviews);
    }
  };

  return (
    <div className="container-kb py-6">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-1.5 text-[13px] text-muted mb-4 flex-wrap">
        <Link to="/" className="hover:text-brand-dark">Home</Link>
        <ChevronRight size={14} />
        {product.category ? (
          <>
            <Link to={'/shop?cat=' + product.category.slug} className="hover:text-brand-dark">{product.category.name}</Link>
            <ChevronRight size={14} />
          </>
        ) : null}
        <span className="text-navy font-semibold line-clamp-1">{product.name}</span>
      </nav>

      <div className="grid md:grid-cols-2 gap-8">
        {/* Gallery */}
        <div>
          <div className="card overflow-hidden aspect-square grid place-items-center relative">
            {images[imgIdx]?.url ? (
              <img src={images[imgIdx].url} alt={images[imgIdx].alt ?? product.name} className="w-full h-full object-cover" />
            ) : (
              <div className="text-navy-200 text-center">
                <ImageOff size={44} className="mx-auto mb-2" />
                <span className="text-sm font-semibold">Photo coming soon</span>
              </div>
            )}
            {discountPct > 0 && (
              <span className="absolute left-3 top-3 bg-success text-white text-xs font-bold px-2.5 py-1 rounded-lg">{discountPct}% OFF</span>
            )}
          </div>
          {images.length > 1 && (
            <div className="flex gap-2.5 mt-3 overflow-x-auto no-scrollbar">
              {images.map((im, i) => (
                <button
                  key={im.id}
                  onClick={() => setImgIdx(i)}
                  className={`w-16 h-16 rounded-xl overflow-hidden border-2 transition shrink-0 ${i === imgIdx ? 'border-brand' : 'border-line hover:border-navy-200'}`}
                >
                  <img src={im.url} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info */}
        <div>
          <span className="text-xs font-bold uppercase tracking-[0.07em] text-brand-dark">{product.category?.name ?? 'Kitchen'}</span>
          <h1 className="text-2xl sm:text-3xl font-extrabold mt-1 leading-tight">{product.name}</h1>
          {product.brand && <p className="text-sm text-muted mt-1">Brand: {product.brand}</p>}

          {product.rating_count > 0 && (
            <div className="flex items-center gap-1.5 mt-2">
              <span className="flex items-center gap-1 bg-success text-white text-xs font-bold px-2 py-0.5 rounded-md">
                {Number(product.rating_avg).toFixed(1)} <Star size={11} fill="currentColor" />
              </span>
              <span className="text-sm text-muted">{product.rating_count} review{product.rating_count === 1 ? '' : 's'}</span>
            </div>
          )}

          {/* Variants */}
          {product.product_variants.length > 1 && (
            <div className="mt-5">
              <span className="label">Choose option</span>
              <div className="flex flex-wrap gap-2">
                {product.product_variants.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => { setVariantId(v.id); setQty(1); }}
                    disabled={v.stock_qty === 0}
                    className={`px-4 py-2.5 rounded-xl border-2 text-sm font-semibold transition disabled:opacity-40 disabled:line-through ${
                      v.id === variant?.id ? 'border-brand bg-brand-50 text-brand-dark' : 'border-line bg-white hover:border-navy-200'
                    }`}
                  >
                    {v.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Price */}
          <div className="mt-5 flex items-baseline gap-3">
            <span className="text-3xl font-extrabold text-navy">{formatINR(variant?.price ?? 0)}</span>
            {variant && variant.mrp > variant.price && (
              <span className="text-lg text-muted line-through">{formatINR(variant.mrp)}</span>
            )}
          </div>
          <p className="mt-1 text-sm font-semibold">
            {variant && variant.stock_qty > 0
              ? lowStock
                ? <span className="text-brand-dark">Hurry — only {variant.stock_qty} left</span>
                : <span className="text-success">In stock</span>
              : <span className="text-muted">Currently unavailable</span>}
          </p>

          {/* Qty + actions */}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <div className="flex items-center border-2 border-line rounded-xl overflow-hidden bg-white">
              <button onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-4 py-2.5 font-bold text-navy hover:bg-surface transition" aria-label="Decrease quantity">−</button>
              <span className="w-10 text-center font-bold">{qty}</span>
              <button
                onClick={() => setQty((q) => variant ? Math.min(q + 1, variant.stock_qty) : q + 1)}
                className="px-4 py-2.5 font-bold text-navy hover:bg-surface transition"
                aria-label="Increase quantity"
              >+</button>
            </div>
            <button onClick={() => onAdd(false)} disabled={adding || !variant || variant.stock_qty === 0} className="btn-primary flex-1 min-w-36">
              <ShoppingBag size={17} /> Add to Cart
            </button>
            <button onClick={() => onAdd(true)} disabled={adding || !variant || variant.stock_qty === 0} className="btn-navy flex-1 min-w-36">
              Buy Now
            </button>
            <button
              onClick={async () => {
                if (!user) { toast('Please sign in to use your wishlist', 'error'); return; }
                toggle(product.id);
              }}
              className={`w-12 h-12 rounded-xl border-2 grid place-items-center transition ${wished ? 'border-danger text-danger bg-red-50' : 'border-line text-navy hover:border-danger hover:text-danger'}`}
              aria-label="Wishlist"
            >
              <Heart size={19} fill={wished ? 'currentColor' : 'none'} />
            </button>
          </div>

          {/* Reassurance */}
          <div className="grid grid-cols-3 gap-2 mt-6">
            {[
              { icon: Truck, t: 'Anpara delivery' },
              { icon: ShieldCheck, t: 'UPI & COD' },
              { icon: RotateCcw, t: 'Easy returns' },
            ].map(({ icon: Icon, t }) => (
              <div key={t} className="card p-3 text-center">
                <Icon size={18} className="mx-auto text-brand-dark" />
                <span className="block text-[12px] font-semibold text-navy mt-1">{t}</span>
              </div>
            ))}
          </div>

          {/* Description */}
          {product.description && (
            <div className="mt-6">
              <h3 className="font-bold mb-1.5">Product details</h3>
              <p className="text-[15px] text-ink/90 leading-relaxed whitespace-pre-line">{product.description}</p>
            </div>
          )}
        </div>
      </div>

      {/* Reviews */}
      <section className="mt-12">
        <h2 className="text-xl font-extrabold mb-4">Customer reviews</h2>
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="grid gap-3">
            {reviews.length === 0 ? (
              <p className="text-sm text-muted">No reviews yet. Be the first to review!</p>
            ) : (
              reviews.map((r) => (
                <div key={r.id} className="card p-4">
                  <div className="flex items-center gap-1 text-brand">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} size={14} fill={i < r.rating ? 'currentColor' : 'none'} className={i < r.rating ? '' : 'text-line'} />
                    ))}
                  </div>
                  {r.title && <h4 className="font-bold mt-1.5 text-[15px]">{r.title}</h4>}
                  {r.body && <p className="text-sm text-ink/90 mt-1">{r.body}</p>}
                  <p className="text-xs text-muted mt-2">{r.profiles?.full_name || 'Customer'} · {formatDate(r.created_at)}</p>
                </div>
              ))
            )}
          </div>
          <form onSubmit={submitReview} className="card p-5 h-fit">
            <h3 className="font-bold mb-3">Write a review</h3>
            <div className="mb-3">
              <span className="label">Rating</span>
              <select name="rating" className="input" defaultValue="5">
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>{n} star{n > 1 ? 's' : ''}</option>
                ))}
              </select>
            </div>
            <div className="mb-3">
              <span className="label">Title</span>
              <input name="title" className="input" placeholder="Great value for money" maxLength={80} />
            </div>
            <div className="mb-4">
              <span className="label">Your review</span>
              <textarea name="body" className="input min-h-24" placeholder="What did you like or dislike?" maxLength={600} />
            </div>
            {user ? (
              <button className="btn-primary w-full">Submit review</button>
            ) : (
              <Link to="/login" className="btn-secondary w-full block text-center">Sign in to review</Link>
            )}
          </form>
        </div>
      </section>

      {/* Related */}
      {related.length > 0 && (
        <section className="mt-12">
          <h2 className="text-xl font-extrabold mb-4">You may also like</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

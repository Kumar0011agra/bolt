import { Link } from 'react-router-dom';
import { Heart, ShoppingBag, ImageOff } from 'lucide-react';
import type { ProductListItem } from '@/lib/catalog';
import { useCart } from '@/context/CartContext';
import { useWishlist } from '@/context/WishlistContext';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import { formatINR } from '@/lib/format';

export default function ProductCard({ product }: { product: ProductListItem }) {
  const { add } = useCart();
  const { productIds, toggle } = useWishlist();
  const { toast } = useToast();
  const { user } = useAuth();

  const img = product.product_images?.[0]?.url;
  const wished = productIds.has(product.id);
  const firstVariant = product.product_variants?.[0];

  const onAdd = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (!firstVariant) return;
    const err = await add(firstVariant.id, 1);
    if (err) toast(err, 'error');
    else toast('Added to cart');
  };

  const onWish = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (!user) {
      toast('Please sign in to use your wishlist', 'error');
      return;
    }
    await toggle(product.id);
  };

  return (
    <Link
      to={'/product/' + product.slug}
      className="group card overflow-hidden transition hover:-translate-y-1 hover:shadow-card hover:border-brand/40 flex flex-col"
    >
      <div className="relative aspect-[4/3.4] bg-navy-50 grid place-items-center overflow-hidden">
        {img ? (
          <img src={img} alt={product.name} loading="lazy" className="w-full h-full object-cover transition group-hover:scale-[1.04]" />
        ) : (
          <div className="grid place-items-center text-navy-200 text-center px-6">
            <div>
              <ImageOff size={34} className="mx-auto mb-2" />
              <span className="text-xs font-semibold">Photo coming soon</span>
            </div>
          </div>
        )}
        {product.discountPct > 0 && (
          <span className="absolute left-2.5 top-2.5 bg-success text-white text-[11px] font-bold px-2 py-0.5 rounded-md">
            {product.discountPct}% OFF
          </span>
        )}
        <button
          onClick={onWish}
          aria-label="Wishlist"
          className={`absolute right-2.5 top-2.5 w-9 h-9 rounded-full bg-white shadow-card grid place-items-center transition ${wished ? 'text-danger' : 'text-navy hover:text-danger'}`}
        >
          <Heart size={17} fill={wished ? 'currentColor' : 'none'} />
        </button>
        {!product.inStock && (
          <span className="absolute inset-x-0 bottom-0 bg-navy/85 text-white text-xs font-bold text-center py-1.5">Out of stock</span>
        )}
      </div>

      <div className="p-3.5 flex flex-col flex-1">
        <span className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-brand-dark">{product.category?.name ?? 'Kitchen'}</span>
        <h3 className="text-[15px] font-semibold leading-snug mt-1 line-clamp-2">{product.name}</h3>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-lg font-bold text-navy">{formatINR(product.minPrice)}</span>
          {product.maxMRP > product.minPrice && (
            <span className="text-sm text-muted line-through">{formatINR(product.maxMRP)}</span>
          )}
        </div>
        <div className="mt-1 text-[12.5px] font-semibold">
          {product.inStock ? <span className="text-success">In stock</span> : <span className="text-muted">Currently unavailable</span>}
        </div>
        <button
          onClick={onAdd}
          disabled={!firstVariant || !product.inStock}
          className="btn-primary w-full mt-3 py-2.5 text-sm"
        >
          <ShoppingBag size={16} />
          Add to Cart
        </button>
      </div>
    </Link>
  );
}

import { useEffect, useState, useMemo } from 'react';
import { Plus, Pencil, Trash2, X, Upload, ImageOff } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/context/ToastContext';
import { formatINR } from '@/lib/format';
import type { Category } from '@/lib/catalog';

type Variant = {
  id?: string; name: string; sku: string; mrp: number; price: number; cost_price: number;
  stock_qty: number; low_stock_threshold: number; is_active: boolean;
};

type Product = {
  id: string; name: string; slug: string; description: string | null; brand: string | null;
  category_id: string | null; is_active: boolean;
  category?: { name: string } | null;
  product_images: { id: string; url: string }[];
  product_variants: Variant[];
};

const emptyVariant = (): Variant => ({
  name: 'Standard', sku: '', mrp: 0, price: 0, cost_price: 0,
  stock_qty: 0, low_stock_threshold: 5, is_active: true,
});

export default function Products() {
  const { toast } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Product | 'new' | null>(null);

  const load = async () => {
    setLoading(true);
    const [p, c] = await Promise.all([
      supabase.from('products').select('*, category:categories(name), product_images(id, url), product_variants(*)').order('created_at', { ascending: false }),
      supabase.from('categories').select('*').order('sort_order'),
    ]);
    setProducts((p.data ?? []) as Product[]);
    setCategories((c.data ?? []) as Category[]);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-5">
        <h1 className="text-2xl font-extrabold">Products</h1>
        <button onClick={() => setEditing('new')} className="btn-primary py-2.5 text-sm"><Plus size={16} /> Add product</button>
      </div>

      {loading ? <div className="h-40 rounded-2xl bg-navy-50 animate-pulse" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm min-w-[640px]">
            <thead>
              <tr className="text-left text-muted border-b border-line">
                <th className="px-4 py-3 font-semibold">Product</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Variants</th>
                <th className="px-4 py-3 font-semibold">Price from</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {products.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-muted">No products yet — add your first one.</td></tr>
              )}
              {products.map((p) => (
                <tr key={p.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="w-10 h-10 rounded-lg bg-navy-50 grid place-items-center overflow-hidden shrink-0">
                        {p.product_images?.[0]?.url ? <img src={p.product_images[0].url} className="w-full h-full object-cover" /> : <ImageOff size={16} className="text-navy-200" />}
                      </span>
                      <span className="font-semibold">{p.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted">{p.category?.name ?? '—'}</td>
                  <td className="px-4 py-3">{p.product_variants?.length ?? 0}</td>
                  <td className="px-4 py-3 font-semibold">
                    {p.product_variants?.length ? formatINR(Math.min(...p.product_variants.map((v) => Number(v.price)))) : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`badge ${p.is_active ? 'bg-[#E8F5EF] text-success' : 'bg-red-50 text-danger'}`}>{p.is_active ? 'Active' : 'Hidden'}</span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => setEditing(p)} className="p-1.5 text-muted hover:text-navy" aria-label="Edit"><Pencil size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <ProductForm
          product={editing === 'new' ? null : editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}
    </div>
  );
}

function ProductForm({ product, categories, onClose, onSaved }: {
  product: Product | null;
  categories: Category[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [variants, setVariants] = useState<Variant[]>(
    product?.product_variants?.length ? product.product_variants : [emptyVariant()],
  );
  const [uploading, setUploading] = useState(false);
  const isNew = !product;

  const slugify = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9\u0900-\u097F]+/g, '-').replace(/^-+|-+$/g, '') || 'product-' + Date.now();

  const uploadImage = async (file: File, productId: string) => {
    setUploading(true);
    const ext = file.name.split('.').pop();
    const path = `${productId}/${Date.now()}.${ext}`;
    const up = await supabase.storage.from('product-images').upload(path, file);
    if (up.error) {
      toast('Image upload failed: ' + up.error.message, 'error');
      setUploading(false);
      return null;
    }
    const { data } = supabase.storage.from('product-images').getPublicUrl(path);
    setUploading(false);
    return data.publicUrl;
  };

  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    try {
      const fd = new FormData(e.currentTarget);
      const name = fd.get('name') as string;
      const payload = {
        name,
        slug: product?.slug ?? slugify(name),
        description: (fd.get('description') as string) || null,
        brand: (fd.get('brand') as string) || null,
        category_id: (fd.get('category_id') as string) || null,
        is_active: fd.get('is_active') === 'on',
      };

      let productId = product?.id;
      if (isNew) {
        const { data, error } = await supabase.from('products').insert(payload).select('id').single();
        if (error) throw error;
        productId = data.id;
      } else {
        const { error } = await supabase.from('products').update(payload).eq('id', product!.id);
        if (error) throw error;
      }

      for (const v of variants) {
        if (!v.name || !v.sku) continue;
        const row = {
          product_id: productId,
          name: v.name,
          sku: v.sku.toUpperCase(),
          mrp: Number(v.mrp),
          price: Number(v.price),
          cost_price: Number(v.cost_price),
          stock_qty: Number(v.stock_qty),
          low_stock_threshold: Number(v.low_stock_threshold),
          is_active: v.is_active,
        };
        if (v.id) {
          const { error } = await supabase.from('product_variants').update(row).eq('id', v.id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from('product_variants').insert(row);
          if (error) throw error;
        }
      }

      const imageFile = (fd.get('image') as unknown as FileList | null)?.[0];
      if (imageFile && imageFile.size > 0) {
        const url = await uploadImage(imageFile, productId!);
        if (url) {
          const { error } = await supabase.from('product_images').insert({
            product_id: productId, url, sort_order: 0,
          });
          if (error) throw error;
        }
      }

      toast('Product saved');
      onSaved();
    } catch (err: any) {
      toast(String(err.message ?? err).replace(/^.*?error: /i, ''), 'error');
    } finally {
      setBusy(false);
    }
  };

  const removeImage = async (imgId: string) => {
    const { error } = await supabase.from('product_images').delete().eq('id', imgId);
    if (error) toast(error.message, 'error');
    else toast('Image removed');
    onSaved();
  };

  return (
    <div className="fixed inset-0 z-[80] bg-navy/50 grid place-items-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white flex items-center justify-between px-6 py-4 border-b border-line">
          <h2 className="font-extrabold text-lg">{isNew ? 'Add product' : 'Edit product'}</h2>
          <button onClick={onClose} className="p-1.5 text-muted hover:text-navy" aria-label="Close"><X size={20} /></button>
        </div>
        <form onSubmit={save} className="p-6 grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="label">Product name *</label>
            <input name="name" required defaultValue={product?.name} className="input" />
          </div>
          <div>
            <label className="label">Category</label>
            <select name="category_id" defaultValue={product?.category_id ?? ''} className="input">
              <option value="">— None —</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Brand</label>
            <input name="brand" defaultValue={product?.brand ?? ''} className="input" />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Description</label>
            <textarea name="description" defaultValue={product?.description ?? ''} className="input min-h-20" />
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" name="is_active" defaultChecked={product?.is_active ?? true} className="w-4 h-4 accent-[#F28C28]" />
            Visible on the website
          </label>

          {product?.product_images?.length ? (
            <div className="sm:col-span-2 flex gap-2 flex-wrap">
              {product.product_images.map((im) => (
                <span key={im.id} className="relative w-16 h-16 rounded-lg overflow-hidden border border-line group">
                  <img src={im.url} className="w-full h-full object-cover" />
                  <button type="button" onClick={() => removeImage(im.id)} className="absolute inset-0 bg-navy/60 text-white opacity-0 group-hover:opacity-100 grid place-items-center transition">
                    <Trash2 size={16} />
                  </button>
                </span>
              ))}
            </div>
          ) : null}
          <div className="sm:col-span-2">
            <label className="label flex items-center gap-2"><Upload size={14} /> {product?.product_images?.length ? 'Add another photo' : 'Product photo'}</label>
            <input type="file" name="image" accept="image/*" className="text-sm" />
          </div>

          {/* Variants */}
          <div className="sm:col-span-2">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-bold">Variants / SKUs</h3>
              <button type="button" onClick={() => setVariants((v) => [...v, emptyVariant()])} className="text-sm font-bold text-brand-dark hover:underline flex items-center gap-1">
                <Plus size={14} /> Add variant
              </button>
            </div>
            <div className="grid gap-3">
              {variants.map((v, i) => (
                <div key={i} className="rounded-xl border border-line p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <input placeholder="Variant name" value={v.name} onChange={(e) => setVariants((vs) => vs.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} className="input py-2 text-sm" />
                  <input placeholder="SKU" value={v.sku} onChange={(e) => setVariants((vs) => vs.map((x, j) => j === i ? { ...x, sku: e.target.value } : x))} className="input py-2 text-sm uppercase" />
                  <input type="number" min="0" placeholder="MRP" value={v.mrp || ''} onChange={(e) => setVariants((vs) => vs.map((x, j) => j === i ? { ...x, mrp: Number(e.target.value) } : x))} className="input py-2 text-sm" />
                  <input type="number" min="0" placeholder="Selling price" value={v.price || ''} onChange={(e) => setVariants((vs) => vs.map((x, j) => j === i ? { ...x, price: Number(e.target.value) } : x))} className="input py-2 text-sm" />
                  <input type="number" min="0" placeholder="Cost price" value={v.cost_price || ''} onChange={(e) => setVariants((vs) => vs.map((x, j) => j === i ? { ...x, cost_price: Number(e.target.value) } : x))} className="input py-2 text-sm" />
                  <input type="number" min="0" placeholder="Stock" value={v.stock_qty} onChange={(e) => setVariants((vs) => vs.map((x, j) => j === i ? { ...x, stock_qty: Number(e.target.value) } : x))} className="input py-2 text-sm" disabled={!!v.id} />
                  <input type="number" min="0" placeholder="Low-stock alert" value={v.low_stock_threshold} onChange={(e) => setVariants((vs) => vs.map((x, j) => j === i ? { ...x, low_stock_threshold: Number(e.target.value) } : x))} className="input py-2 text-sm" />
                  {variants.length > 1 && (
                    <button type="button" onClick={() => setVariants((vs) => vs.filter((_, j) => j !== i))} className="text-danger text-sm font-semibold justify-self-start col-span-2 sm:col-span-1">
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
            <p className="text-xs text-muted mt-2">Stock of existing variants is managed in Inventory (with history). New variants start at the stock you enter.</p>
          </div>

          <div className="sm:col-span-2 flex gap-2 justify-end border-t border-line pt-4">
            <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
            <button disabled={busy || uploading} className="btn-primary">{busy ? 'Saving…' : 'Save product'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

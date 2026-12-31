import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/context/ToastContext';
import { formatINR } from '@/lib/format';
import { AlertTriangle } from 'lucide-react';

type Variant = {
  id: string; name: string; sku: string; stock_qty: number; low_stock_threshold: number;
  cost_price: number; price: number; products: { name: string } | null;
};

export default function Inventory() {
  const { toast } = useToast();
  const [variants, setVariants] = useState<Variant[]>([]);
  const [loading, setLoading] = useState(true);
  const [adjusting, setAdjusting] = useState<Variant | null>(null);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('product_variants')
      .select('id, name, sku, stock_qty, low_stock_threshold, cost_price, price, products(name)')
      .order('stock_qty', { ascending: true });
    setVariants((data ?? []).map((v: any) => ({ ...v, products: Array.isArray(v.products) ? v.products[0] ?? null : v.products })) as Variant[]);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const adjust = async (type: 'adjustment_in' | 'damage', qty: number, note: string) => {
    if (!adjusting || qty <= 0) return;
    const { error } = await supabase.from('stock_movements').insert({
      variant_id: adjusting.id,
      move_type: type,
      qty,
      note: note || (type === 'damage' ? 'Damaged stock' : 'Manual adjustment'),
    });
    if (error) toast(String(error.message).replace(/^.*?error: /i, ''), 'error');
    else {
      toast(type === 'damage' ? 'Recorded as damaged' : 'Stock added');
      setAdjusting(null);
      load();
    }
  };

  const lowCount = variants.filter((v) => v.stock_qty <= v.low_stock_threshold).length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <h1 className="text-2xl font-extrabold">Inventory</h1>
        {lowCount > 0 && (
          <span className="badge bg-brand-50 text-brand-dark py-1.5 px-3">
            <AlertTriangle size={13} /> {lowCount} low-stock item{lowCount > 1 ? 's' : ''}
          </span>
        )}
      </div>

      {loading ? <div className="h-40 rounded-2xl bg-navy-50 animate-pulse" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm min-w-[760px]">
            <thead>
              <tr className="text-left text-muted border-b border-line">
                <th className="px-4 py-3 font-semibold">Product</th>
                <th className="px-4 py-3 font-semibold">Variant</th>
                <th className="px-4 py-3 font-semibold">SKU</th>
                <th className="px-4 py-3 font-semibold">Stock</th>
                <th className="px-4 py-3 font-semibold">Alert at</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {variants.map((v) => {
                const low = v.stock_qty <= v.low_stock_threshold;
                return (
                  <tr key={v.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-3 font-semibold">{v.products?.name ?? '—'}</td>
                    <td className="px-4 py-3 text-muted">{v.name}</td>
                    <td className="px-4 py-3 text-muted uppercase">{v.sku}</td>
                    <td className="px-4 py-3 font-bold">{v.stock_qty}</td>
                    <td className="px-4 py-3 text-muted">{v.low_stock_threshold}</td>
                    <td className="px-4 py-3">
                      <span className={`badge ${v.stock_qty === 0 ? 'bg-red-50 text-danger' : low ? 'bg-brand-50 text-brand-dark' : 'bg-[#E8F5EF] text-success'}`}>
                        {v.stock_qty === 0 ? 'Out of stock' : low ? 'Low' : 'Healthy'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button onClick={() => setAdjusting(v)} className="text-sm font-bold text-brand-dark hover:underline">Adjust</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {adjusting && (
        <AdjustModal
          variant={adjusting}
          onClose={() => setAdjusting(null)}
          onSubmit={adjust}
        />
      )}
    </div>
  );
}

function AdjustModal({ variant, onClose, onSubmit }: {
  variant: Variant;
  onClose: () => void;
  onSubmit: (type: 'adjustment_in' | 'damage', qty: number, note: string) => void;
}) {
  const [type, setType] = useState<'adjustment_in' | 'damage'>('adjustment_in');
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');

  return (
    <div className="fixed inset-0 z-[80] bg-navy/50 grid place-items-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-md p-6">
        <h2 className="font-extrabold text-lg mb-1">Adjust stock</h2>
        <p className="text-sm text-muted mb-4">{variant.products?.name} — {variant.name} ({variant.sku}) · current stock {variant.stock_qty}</p>
        <div className="grid gap-3">
          <div>
            <label className="label">Type</label>
            <select value={type} onChange={(e) => setType(e.target.value as any)} className="input">
              <option value="adjustment_in">Add stock (found / correction)</option>
              <option value="damage">Remove damaged stock</option>
            </select>
          </div>
          <div>
            <label className="label">Quantity *</label>
            <input type="number" min="1" value={qty} onChange={(e) => setQty(Number(e.target.value))} className="input" />
          </div>
          <div>
            <label className="label">Note</label>
            <input value={note} onChange={(e) => setNote(e.target.value)} className="input" placeholder="Optional note for the history" />
          </div>
          <div className="flex gap-2 justify-end border-t border-line pt-4">
            <button onClick={onClose} className="btn-secondary">Cancel</button>
            <button onClick={() => onSubmit(type, qty, note)} className="btn-primary">Apply</button>
          </div>
        </div>
      </div>
    </div>
  );
}

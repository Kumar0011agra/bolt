import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/context/ToastContext';
import { formatDateTime, STATUS_LABELS } from '@/lib/format';

export default function Returns() {
  const { toast } = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [refunds, setRefunds] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [r, f] = await Promise.all([
      supabase
        .from('return_requests')
        .select('*, orders(order_no, total, payment_status, profiles(full_name)), order_items(product_name, variant_name)')
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('refunds')
        .select('*, orders(order_no, payment_method)')
        .order('created_at', { ascending: false })
        .limit(100),
    ]);
    setRows(r.data ?? []);
    setRefunds(f.data ?? []);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const decide = async (id: string, status: string, restock: boolean) => {
    const note = window.prompt('Note for the customer (optional)') ?? null;
    const { error } = await supabase
      .from('return_requests')
      .update({ status, admin_note: note })
      .eq('id', id);
    if (error) { toast(error.message, 'error'); return; }

    if (restock) {
      const row = rows.find((r) => r.id === id);
      // Restock each item of the order via return_in movements (guard against double restock)
      const orderId = row?.order_id;
      const { data: already } = await supabase
        .from('stock_movements')
        .select('id')
        .eq('order_id', orderId)
        .eq('move_type', 'return_in')
        .limit(1);
      if (already && already.length > 0) {
        toast('Stock was already restored for this order');
      } else if (orderId) {
        const { data: oItems } = await supabase
          .from('order_items')
          .select('variant_id, qty')
          .eq('order_id', orderId)
          .not('variant_id', 'is', null);
        for (const it of oItems ?? []) {
          await supabase.from('stock_movements').insert({
            variant_id: (it as any).variant_id,
            move_type: 'return_in',
            qty: (it as any).qty,
            order_id: orderId,
            note: 'Return completed — stock restored',
          });
        }
      }
    }
    toast('Return updated');
    load();
  };

  const completeRefund = async (id: string, complete: boolean) => {
    const { error } = await supabase.rpc('admin_complete_refund', { p_refund_id: id, p_complete: complete });
    if (error) toast(String(error.message).replace(/^.*?error: /i, ''), 'error');
    else { toast(complete ? 'Refund completed' : 'Refund rejected'); load(); }
  };

  return (
    <div>
      <h1 className="text-2xl font-extrabold mb-5">Returns, Replacements & Refunds</h1>

      {loading ? <div className="h-40 rounded-2xl bg-navy-50 animate-pulse" /> : (
        <>
          <h2 className="font-bold mb-3">Customer requests</h2>
          {rows.length === 0 ? (
            <div className="card p-8 text-center text-muted">No return or replacement requests.</div>
          ) : (
            <div className="grid gap-3">
              {rows.map((r) => (
                <div key={r.id} className="card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-bold">
                        {r.type === 'return' ? 'Return' : 'Replacement'} · {r.orders?.order_no}
                      </p>
                      <p className="text-sm text-muted mt-0.5">
                        {r.orders?.profiles?.full_name ?? 'Customer'} · {formatDateTime(r.created_at)}
                      </p>
                      {r.order_items && (
                        <p className="text-sm text-muted">{r.order_items.product_name} ({r.order_items.variant_name})</p>
                      )}
                      <p className="text-sm mt-1.5">Reason: {r.reason}</p>
                      {r.admin_note && <p className="text-sm text-muted mt-1">Your note: {r.admin_note}</p>}
                    </div>
                    <span className={`badge ${r.status === 'completed' ? 'bg-[#E8F5EF] text-success' : r.status === 'rejected' ? 'bg-red-50 text-danger' : 'bg-brand-50 text-brand-dark'}`}>
                      {r.status}
                    </span>
                  </div>
                  {['requested', 'approved', 'picked'].includes(r.status) && (
                    <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-line">
                      {r.status === 'requested' && (
                        <>
                          <button onClick={() => decide(r.id, 'approved', false)} className="btn-primary py-2 text-sm">Approve</button>
                          <button onClick={() => decide(r.id, 'rejected', false)} className="btn-secondary py-2 text-sm border-danger text-danger">Reject</button>
                        </>
                      )}
                      {r.status === 'approved' && (
                        <button onClick={() => decide(r.id, 'picked', false)} className="btn-primary py-2 text-sm">Mark picked up</button>
                      )}
                      {r.status === 'picked' && (
                        <button onClick={() => decide(r.id, 'completed', true)} className="btn-primary py-2 text-sm">Complete & restock</button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <h2 className="font-bold mt-8 mb-3">Refunds</h2>
          {refunds.length === 0 ? (
            <div className="card p-8 text-center text-muted">No refunds pending. Refunds are created automatically when a paid order is cancelled or returned.</div>
          ) : (
            <div className="card overflow-x-auto">
              <table className="w-full text-sm min-w-[560px]">
                <thead>
                  <tr className="text-left text-muted border-b border-line">
                    <th className="px-4 py-3 font-semibold">Order</th>
                    <th className="px-4 py-3 font-semibold">Method</th>
                    <th className="px-4 py-3 font-semibold">Amount</th>
                    <th className="px-4 py-3 font-semibold">Reason</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {refunds.map((f) => (
                    <tr key={f.id} className="border-b border-line last:border-0">
                      <td className="px-4 py-3 font-semibold">{f.orders?.order_no}</td>
                      <td className="px-4 py-3 uppercase">{f.orders?.payment_method}</td>
                      <td className="px-4 py-3 font-semibold">₹{Number(f.amount).toLocaleString('en-IN')}</td>
                      <td className="px-4 py-3 text-muted">{f.reason ?? '—'}</td>
                      <td className="px-4 py-3">
                        <span className={`badge ${f.status === 'completed' ? 'bg-[#E8F5EF] text-success' : f.status === 'rejected' ? 'bg-red-50 text-danger' : 'bg-brand-50 text-brand-dark'}`}>{f.status}</span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {f.status === 'pending' && (
                          <>
                            <button onClick={() => completeRefund(f.id, true)} className="text-sm font-bold text-success hover:underline mr-3">Complete</button>
                            <button onClick={() => completeRefund(f.id, false)} className="text-sm font-bold text-danger hover:underline">Reject</button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

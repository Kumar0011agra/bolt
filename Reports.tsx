import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { formatINR } from '@/lib/format';

type Range = { from: string; to: string };

export default function Reports() {
  const [range, setRange] = useState<Range>({
    from: new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10),
    to: new Date().toISOString().slice(0, 10),
  });
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    (async () => {
      const [ordersRes, expensesRes, purchasesRes] = await Promise.all([
        supabase
          .from('orders')
          .select('id, total, subtotal, delivery_fee, discount_amount, status, payment_method, payment_status, created_at')
          .gte('created_at', range.from)
          .lte('created_at', range.to + 'T23:59:59'),
        supabase.from('expenses').select('amount').gte('expense_date', range.from).lte('expense_date', range.to),
        supabase.from('purchases').select('total, status, purchase_date').gte('purchase_date', range.from).lte('purchase_date', range.to),
      ]);

      const orders = (ordersRes.data ?? []).filter((o: any) => !['cancelled', 'payment_failed'].includes(o.status));

      // Cost of goods from order items' variant cost prices
      const orderIds = orders.map((o: any) => o.id);
      let cogs = 0;
      let codCollected = 0;
      let codPending = 0;
      if (orderIds.length) {
        const { data: items } = await supabase
          .from('order_items')
          .select('order_id, qty, unit_price, variant_id, product_variants(cost_price)')
          .in('order_id', orderIds);
        for (const it of items ?? []) {
          const cost = Number((it as any).product_variants?.cost_price ?? 0);
          cogs += cost * it.qty;
        }
      }
      for (const o of orders) {
        if (o.payment_method === 'cod') {
          if (o.payment_status === 'paid') codCollected += Number(o.total);
          else codPending += Number(o.total);
        }
      }

      const revenue = orders.reduce((s: number, o: any) => s + Number(o.total), 0);
      const productSales = orders.reduce((s: number, o: any) => s + Number(o.subtotal), 0);
      const deliveryIncome = orders.reduce((s: number, o: any) => s + Number(o.delivery_fee), 0);
      const discounts = orders.reduce((s: number, o: any) => s + Number(o.discount_amount), 0);
      const expenses = (expensesRes.data ?? []).reduce((s: number, r: any) => s + Number(r.amount), 0);
      const purchases = (purchasesRes.data ?? [])
        .filter((p: any) => p.status === 'received')
        .reduce((s: number, r: any) => s + Number(r.total), 0);

      setData({
        orders: orders.length,
        revenue, productSales, deliveryIncome, discounts,
        cogs, grossProfit: productSales - discounts - cogs,
        expenses, purchases, netProfit: productSales - discounts - cogs - expenses,
        codCollected, codPending,
        upiCollected: orders.filter((o: any) => o.payment_method === 'upi' && o.payment_status === 'paid').reduce((s: number, o: any) => s + Number(o.total), 0),
      });
      setLoading(false);
    })();
  }, [range.from, range.to]);

  const setPreset = (days: number) => {
    setRange({
      from: new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10),
      to: new Date().toISOString().slice(0, 10),
    });
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <h1 className="text-2xl font-extrabold">Sales & Profit Reports</h1>
        <div className="flex flex-wrap items-center gap-2">
          {[7, 30, 90].map((d) => (
            <button key={d} onClick={() => setPreset(d)} className="btn-secondary py-2 text-sm">{d} days</button>
          ))}
          <input type="date" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} className="input py-2 text-sm w-auto" />
          <input type="date" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} className="input py-2 text-sm w-auto" />
        </div>
      </div>

      {loading || !data ? <div className="h-40 rounded-2xl bg-navy-50 animate-pulse" /> : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            {[
              { label: 'Revenue', value: formatINR(data.revenue) },
              { label: 'Orders', value: data.orders },
              { label: 'Gross profit (est.)', value: formatINR(data.grossProfit) },
              { label: 'Net profit (est.)', value: formatINR(data.netProfit) },
            ].map((c) => (
              <div key={c.label} className="card p-4">
                <p className="text-xs text-muted">{c.label}</p>
                <p className="text-xl font-extrabold text-navy mt-1">{c.value}</p>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-4 mt-5">
            <section className="card p-5">
              <h2 className="font-bold mb-3">Sales breakdown</h2>
              <div className="grid gap-2 text-sm">
                {[
                  ['Product sales', data.productSales],
                  ['Discounts given', -data.discounts],
                  ['Delivery income', data.deliveryIncome],
                ].map(([label, v]) => (
                  <div key={label as string} className="flex justify-between">
                    <span className="text-muted">{label}</span>
                    <span className="font-semibold">{formatINR(v as number)}</span>
                  </div>
                ))}
                <div className="flex justify-between border-t border-line pt-2 font-extrabold text-navy">
                  <span>Total revenue</span><span>{formatINR(data.revenue)}</span>
                </div>
              </div>
            </section>

            <section className="card p-5">
              <h2 className="font-bold mb-3">Profit & loss (estimated)</h2>
              <div className="grid gap-2 text-sm">
                {[
                  ['Cost of goods sold', -data.cogs],
                  ['Shop expenses', -data.expenses],
                ].map(([label, v]) => (
                  <div key={label as string} className="flex justify-between">
                    <span className="text-muted">{label}</span>
                    <span className="font-semibold text-danger">{formatINR(v as number)}</span>
                  </div>
                ))}
                <div className="flex justify-between border-t border-line pt-2 font-extrabold text-navy">
                  <span>Net profit</span><span>{formatINR(data.netProfit)}</span>
                </div>
                <p className="text-[11px] text-muted mt-1">
                  Based on the cost prices recorded on each product variant. Purchases recorded in the period: {formatINR(data.purchases)}.
                </p>
              </div>
            </section>

            <section className="card p-5">
              <h2 className="font-bold mb-3">Collections</h2>
              <div className="grid gap-2 text-sm">
                <div className="flex justify-between"><span className="text-muted">UPI received</span><span className="font-semibold text-success">{formatINR(data.upiCollected)}</span></div>
                <div className="flex justify-between"><span className="text-muted">COD collected</span><span className="font-semibold text-success">{formatINR(data.codCollected)}</span></div>
                <div className="flex justify-between"><span className="text-muted">COD still to collect</span><span className="font-semibold text-brand-dark">{formatINR(data.codPending)}</span></div>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

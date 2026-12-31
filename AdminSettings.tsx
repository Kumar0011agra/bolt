import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/context/ToastContext';
import { useSettings } from '@/lib/useSettings';
import { formatINR, formatDateTime, STATUS_LABELS } from '@/lib/format';

type Setting = { key: string; value: any };

const EDITABLE: { key: string; label: string; type: 'text' | 'number'; hint?: string }[] = [
  { key: 'shop_name', label: 'Shop name', type: 'text' },
  { key: 'shop_tagline', label: 'Tagline', type: 'text' },
  { key: 'support_phone', label: 'Support phone', type: 'text' },
  { key: 'support_whatsapp', label: 'WhatsApp number', type: 'text', hint: 'Digits with country code, e.g. 919876543210' },
  { key: 'shop_address', label: 'Shop address', type: 'text' },
  { key: 'shop_timings', label: 'Shop timings', type: 'text' },
  { key: 'upi_id', label: 'UPI ID (payee address)', type: 'text', hint: 'Customers pay to this UPI ID' },
  { key: 'upi_payee_name', label: 'UPI payee name', type: 'text' },
  { key: 'upi_min_order_value', label: 'UPI minimum order (₹)', type: 'number' },
  { key: 'cod_min_order_value', label: 'COD minimum order (₹)', type: 'number' },
  { key: 'free_delivery_above', label: 'Free delivery above (₹)', type: 'number' },
];

export default function AdminSettings() {
  const { toast } = useToast();
  const settings = useSettings();
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [logs, setLogs] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);

  useEffect(() => {
    setValues({
      shop_name: settings.shop_name,
      shop_tagline: settings.shop_tagline,
      support_phone: settings.support_phone,
      support_whatsapp: settings.support_whatsapp,
      shop_address: settings.shop_address,
      shop_timings: settings.shop_timings,
      upi_id: settings.upi_id,
      upi_payee_name: settings.upi_payee_name,
      upi_min_order_value: String(settings.upi_min_order_value),
      cod_min_order_value: String(settings.cod_min_order_value),
      free_delivery_above: String(settings.free_delivery_above),
    });
  }, [settings]);

  useEffect(() => {
    supabase.from('audit_logs').select('*, profiles(full_name)').order('created_at', { ascending: false }).limit(30)
      .then(({ data }) => setLogs(data ?? []));
    supabase.from('payments').select('*, orders(order_no)').order('updated_at', { ascending: false }).limit(30)
      .then(({ data }) => setPayments(data ?? []));
  }, []);

  const save = async () => {
    setSaving(true);
    let failed = false;
    for (const { key, type } of EDITABLE) {
      const raw = values[key] ?? '';
      const payload = type === 'number' ? Number(raw) || 0 : raw;
      const value = type === 'number' ? payload : JSON.stringify(payload);
      const { error } = await supabase
        .from('settings')
        .upsert({ key, value }, { onConflict: 'key' });
      if (error) { failed = true; toast(`${key}: ${error.message}`, 'error'); }
    }
    setSaving(false);
    if (!failed) toast('Settings saved — the website updates instantly');
  };

  return (
    <div>
      <h1 className="text-2xl font-extrabold mb-5">Website Settings</h1>

      <div className="card p-5 max-w-2xl">
        <h2 className="font-bold mb-4">Shop & payment details</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          {EDITABLE.map(({ key, label, type, hint }) => (
            <div key={key} className={type === 'text' && ['shop_address', 'shop_tagline'].includes(key) ? 'sm:col-span-2' : ''}>
              <label className="label">{label}</label>
              <input
                type={type === 'number' ? 'number' : 'text'}
                value={values[key] ?? ''}
                onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
                className="input"
              />
              {hint && <p className="text-[11px] text-muted mt-1">{hint}</p>}
            </div>
          ))}
        </div>
        <button onClick={save} disabled={saving} className="btn-primary mt-5">{saving ? 'Saving…' : 'Save settings'}</button>
      </div>

      <h2 className="text-xl font-extrabold mt-8 mb-3">Recent payments</h2>
      <div className="card overflow-x-auto max-w-3xl">
        <table className="w-full text-sm min-w-[520px]">
          <thead>
            <tr className="text-left text-muted border-b border-line">
              <th className="px-4 py-3 font-semibold">Order</th>
              <th className="px-4 py-3 font-semibold">Method</th>
              <th className="px-4 py-3 font-semibold">Amount</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Reference</th>
            </tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id} className="border-b border-line last:border-0">
                <td className="px-4 py-3 font-semibold">{p.orders?.order_no}</td>
                <td className="px-4 py-3 uppercase">{p.method}</td>
                <td className="px-4 py-3">{formatINR(p.amount)}</td>
                <td className="px-4 py-3">
                  <span className={`badge ${p.status === 'paid' ? 'bg-[#E8F5EF] text-success' : p.status === 'pending' ? 'bg-brand-50 text-brand-dark' : 'bg-red-50 text-danger'}`}>{p.status}</span>
                </td>
                <td className="px-4 py-3 text-muted">{p.provider_ref ?? '—'}</td>
              </tr>
            ))}
            {payments.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-muted">No payments yet.</td></tr>}
          </tbody>
        </table>
      </div>

      <h2 className="text-xl font-extrabold mt-8 mb-3">Audit log</h2>
      <div className="card p-5 max-w-3xl">
        {logs.length === 0 ? <p className="text-sm text-muted">No activity recorded yet.</p> : (
          <ol className="grid gap-2 text-sm">
            {logs.map((l) => (
              <li key={l.id} className="flex gap-2.5">
                <span className="w-2 h-2 rounded-full bg-brand mt-1.5 shrink-0" />
                <span>
                  <b className="capitalize">{(l.action ?? '').replace(/_/g, ' ')}</b>
                  {l.profiles?.full_name ? ` — ${l.profiles.full_name}` : ''}
                  {l.details?.total != null ? ` · ${formatINR(l.details.total)}` : ''}
                  <span className="text-muted"> · {formatDateTime(l.created_at)}</span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

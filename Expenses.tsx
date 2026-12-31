import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/context/ToastContext';
import { formatINR, formatDate } from '@/lib/format';

const CATEGORIES = ['Rent', 'Electricity', 'Transport', 'Salary', 'Packaging', 'Repair', 'Other'];

export default function Expenses() {
  const { toast } = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase.from('expenses').select('*').order('expense_date', { ascending: false }).limit(200);
    setRows(data ?? []);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const total = rows.reduce((s, r) => s + Number(r.amount), 0);
  const thisMonth = rows
    .filter((r) => r.expense_date.startsWith(new Date().toISOString().slice(0, 7)))
    .reduce((s, r) => s + Number(r.amount), 0);

  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const { error } = await supabase.from('expenses').insert({
      expense_date: fd.get('expense_date') as string,
      category: fd.get('category') as string,
      description: (fd.get('description') as string) || null,
      amount: Number(fd.get('amount')),
      paid_to: (fd.get('paid_to') as string) || null,
    });
    if (error) toast(error.message, 'error');
    else { toast('Expense saved'); setShowForm(false); load(); }
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from('expenses').delete().eq('id', id);
    if (error) toast(error.message, 'error');
    else { toast('Expense removed'); load(); }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <h1 className="text-2xl font-extrabold">Expenses</h1>
        <button onClick={() => setShowForm((s) => !s)} className="btn-primary py-2.5 text-sm"><Plus size={16} /> Add expense</button>
      </div>

      <div className="grid grid-cols-2 gap-3.5 mb-5 max-w-sm">
        <div className="card p-4">
          <p className="text-xs text-muted">This month</p>
          <p className="text-xl font-extrabold text-navy mt-1">{formatINR(thisMonth)}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-muted">All shown</p>
          <p className="text-xl font-extrabold text-navy mt-1">{formatINR(total)}</p>
        </div>
      </div>

      {showForm && (
        <form onSubmit={save} className="card p-5 grid sm:grid-cols-3 gap-3 mb-5">
          <div><label className="label">Date</label><input name="expense_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} className="input" /></div>
          <div>
            <label className="label">Category</label>
            <select name="category" className="input">
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div><label className="label">Amount *</label><input name="amount" type="number" min="0" required className="input" /></div>
          <div><label className="label">Paid to</label><input name="paid_to" className="input" /></div>
          <div className="sm:col-span-2"><label className="label">Description</label><input name="description" className="input" /></div>
          <div className="sm:col-span-3"><button className="btn-primary w-full sm:w-auto">Save expense</button></div>
        </form>
      )}

      {loading ? <div className="h-40 rounded-2xl bg-navy-50 animate-pulse" /> : rows.length === 0 ? (
        <div className="card p-10 text-center text-muted">No expenses recorded.</div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm min-w-[600px]">
            <thead>
              <tr className="text-left text-muted border-b border-line">
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Description</th>
                <th className="px-4 py-3 font-semibold">Paid to</th>
                <th className="px-4 py-3 font-semibold">Amount</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3">{formatDate(r.expense_date)}</td>
                  <td className="px-4 py-3"><span className="badge bg-navy-50 text-navy">{r.category}</span></td>
                  <td className="px-4 py-3 text-muted">{r.description ?? '—'}</td>
                  <td className="px-4 py-3 text-muted">{r.paid_to ?? '—'}</td>
                  <td className="px-4 py-3 font-semibold">{formatINR(r.amount)}</td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => remove(r.id)} className="p-1.5 text-muted hover:text-danger" aria-label="Delete"><Trash2 size={15} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

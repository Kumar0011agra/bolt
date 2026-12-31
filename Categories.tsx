import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/context/ToastContext';
import type { Category } from '@/lib/catalog';

export default function Categories() {
  const { toast } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase.from('categories').select('*').order('sort_order');
    setCategories((data ?? []) as Category[]);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const remove = async (c: Category) => {
    const { error } = await supabase.from('categories').delete().eq('id', c.id);
    if (error) toast('Cannot delete: ' + error.message, 'error');
    else { toast('Category deleted'); load(); }
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-5">
        <h1 className="text-2xl font-extrabold">Categories</h1>
        <button onClick={() => setEditing('new')} className="btn-primary py-2.5 text-sm"><Plus size={16} /> Add category</button>
      </div>

      {loading ? <div className="h-40 rounded-2xl bg-navy-50 animate-pulse" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm min-w-[560px]">
            <thead>
              <tr className="text-left text-muted border-b border-line">
                <th className="px-4 py-3 font-semibold">Name</th>
                <th className="px-4 py-3 font-semibold">Slug</th>
                <th className="px-4 py-3 font-semibold">Sort order</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => (
                <tr key={c.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 font-semibold">{c.name}</td>
                  <td className="px-4 py-3 text-muted">{c.slug}</td>
                  <td className="px-4 py-3">{c.sort_order}</td>
                  <td className="px-4 py-3">
                    <span className={`badge ${c.is_active ? 'bg-[#E8F5EF] text-success' : 'bg-red-50 text-danger'}`}>{c.is_active ? 'Active' : 'Hidden'}</span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button onClick={() => setEditing(c)} className="p-1.5 text-muted hover:text-navy" aria-label="Edit"><Pencil size={16} /></button>
                    <button onClick={() => remove(c)} className="p-1.5 text-muted hover:text-danger" aria-label="Delete"><Trash2 size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <CategoryForm
          category={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}
    </div>
  );
}

function CategoryForm({ category, onClose, onSaved }: {
  category: Category | null; onClose: () => void; onSaved: () => void;
}) {
  const { toast } = useToast();
  const isNew = !category;

  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const name = fd.get('name') as string;
    const payload = {
      name,
      slug: isNew
        ? (name.toLowerCase().trim().replace(/[^a-z0-9\u0900-\u097F]+/g, '-').replace(/^-+|-+$/g, '') || 'cat-' + Date.now())
        : category!.slug,
      sort_order: Number(fd.get('sort_order')) || 0,
      is_active: fd.get('is_active') === 'on',
    };
    const { error } = isNew
      ? await supabase.from('categories').insert(payload)
      : await supabase.from('categories').update(payload).eq('id', category!.id);
    if (error) toast(error.message, 'error');
    else { toast('Category saved'); onSaved(); }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-navy/50 grid place-items-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-md">
        <div className="flex items-center justify-between px-6 py-4 border-b border-line">
          <h2 className="font-extrabold">{isNew ? 'Add category' : 'Edit category'}</h2>
          <button onClick={onClose} className="p-1.5 text-muted hover:text-navy" aria-label="Close"><X size={20} /></button>
        </div>
        <form onSubmit={save} className="p-6 grid gap-4">
          <div><label className="label">Name *</label><input name="name" required defaultValue={category?.name} className="input" /></div>
          <div><label className="label">Sort order</label><input name="sort_order" type="number" defaultValue={category?.sort_order ?? 0} className="input" /></div>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" name="is_active" defaultChecked={category?.is_active ?? true} className="w-4 h-4 accent-[#F28C28]" />
            Visible on the website
          </label>
          <div className="flex gap-2 justify-end border-t border-line pt-4">
            <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
            <button className="btn-primary">Save</button>
          </div>
        </form>
      </div>
    </div>
  );
}

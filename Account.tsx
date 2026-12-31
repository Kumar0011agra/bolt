import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, User as UserIcon, MapPin, Heart, Package, Plus, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useSettings } from '@/lib/useSettings';

type Address = {
  id: string; label: string; receiver_name: string; phone: string; line1: string;
  line2: string | null; landmark: string | null; pincode: string; area_name: string | null;
  city: string | null; is_default: boolean;
};

export default function Account() {
  const { user, profile, signOut } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const settings = useSettings();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    if (!user) return;
    const { data } = await supabase
      .from('addresses')
      .select('*')
      .eq('user_id', user.id)
      .order('is_default', { ascending: false });
    setAddresses((data ?? []) as Address[]);
  };

  useEffect(() => {
    load();
  }, [user?.id]);

  useEffect(() => {
    setName(profile?.full_name ?? '');
    setPhone(profile?.phone ?? '');
  }, [profile?.full_name, profile?.phone]);

  if (!user) {
    return (
      <div className="container-kb py-16 text-center">
        <UserIcon size={44} className="mx-auto text-navy-200" />
        <h1 className="text-2xl font-extrabold mt-4">Sign in to your account</h1>
        <Link to="/login?next=/account" className="btn-primary mt-6">Sign in</Link>
      </div>
    );
  }

  const saveProfile = async () => {
    setSaving(true);
    const { error } = await supabase.from('profiles').update({ full_name: name, phone }).eq('id', user.id);
    setSaving(false);
    if (error) toast('Could not save: ' + error.message, 'error');
    else toast('Profile updated');
  };

  const saveAddress = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const { error } = await supabase.from('addresses').insert({
      label: (fd.get('label') as string) || 'Home',
      receiver_name: fd.get('receiver_name') as string,
      phone: (fd.get('phone') as string).trim(),
      line1: fd.get('line1') as string,
      line2: (fd.get('line2') as string) || null,
      landmark: (fd.get('landmark') as string) || null,
      pincode: (fd.get('pincode') as string).trim(),
      area_name: (fd.get('area_name') as string) || null,
      city: (fd.get('city') as string) || null,
    });
    if (error) { toast(error.message, 'error'); return; }
    setShowForm(false);
    toast('Address saved');
    load();
  };

  const makeDefault = async (id: string) => {
    await supabase.from('addresses').update({ is_default: false }).eq('user_id', user!.id);
    await supabase.from('addresses').update({ is_default: true }).eq('id', id);
    load();
  };

  const removeAddress = async (id: string) => {
    await supabase.from('addresses').delete().eq('id', id);
    load();
  };

  return (
    <div className="container-kb py-6">
      <h1 className="text-2xl sm:text-3xl font-extrabold mb-6">My Account</h1>
      <div className="grid lg:grid-cols-2 gap-5 items-start">
        {/* Profile */}
        <section className="card p-5">
          <h2 className="font-bold mb-3 flex items-center gap-2"><UserIcon size={18} className="text-brand-dark" /> Profile</h2>
          <p className="text-sm text-muted mb-4">{user.email}</p>
          <div className="grid gap-3">
            <div><label className="label">Full name</label><input value={name} onChange={(e) => setName(e.target.value)} className="input" /></div>
            <div><label className="label">Phone</label><input value={phone ?? ''} onChange={(e) => setPhone(e.target.value)} className="input" placeholder="10-digit mobile" /></div>
            <button onClick={saveProfile} disabled={saving} className="btn-primary justify-self-start">Save profile</button>
          </div>
          <div className="grid grid-cols-3 gap-2 mt-5">
            <Link to="/orders" className="btn-secondary py-2.5 text-sm"><Package size={15} /> Orders</Link>
            <Link to="/wishlist" className="btn-secondary py-2.5 text-sm"><Heart size={15} /> Wishlist</Link>
            <Link to="/cart" className="btn-secondary py-2.5 text-sm">Cart</Link>
          </div>
          <button
            onClick={async () => { await signOut(); navigate('/'); }}
            className="mt-4 text-sm font-semibold text-danger hover:underline flex items-center gap-1.5"
          >
            <LogOut size={15} /> Sign out
          </button>
        </section>

        {/* Addresses */}
        <section className="card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-bold flex items-center gap-2"><MapPin size={18} className="text-brand-dark" /> Saved addresses</h2>
            <button onClick={() => setShowForm((s) => !s)} className="text-sm font-bold text-brand-dark hover:underline flex items-center gap-1">
              <Plus size={15} /> Add
            </button>
          </div>
          <div className="grid gap-3">
            {addresses.length === 0 && <p className="text-sm text-muted">No saved addresses yet.</p>}
            {addresses.map((a) => (
              <div key={a.id} className={`rounded-xl border-2 p-3.5 ${a.is_default ? 'border-brand/60' : 'border-line'}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="badge bg-navy-50 text-navy">{a.label}{a.is_default ? ' · Default' : ''}</span>
                  <span className="flex gap-2">
                    {!a.is_default && (
                      <button onClick={() => makeDefault(a.id)} className="text-xs font-bold text-brand-dark hover:underline">Set default</button>
                    )}
                    <button onClick={() => removeAddress(a.id)} className="text-muted hover:text-danger" aria-label="Delete"><Trash2 size={14} /></button>
                  </span>
                </div>
                <p className="font-semibold text-sm mt-2">{a.receiver_name} · {a.phone}</p>
                <p className="text-[13px] text-muted mt-0.5">{a.line1}{a.line2 ? ', ' + a.line2 : ''}, {a.area_name ?? ''} {a.city ?? ''} — {a.pincode}</p>
              </div>
            ))}
          </div>

          {showForm && (
            <form onSubmit={saveAddress} className="grid sm:grid-cols-2 gap-3 mt-4 border-t border-line pt-4">
              <div><label className="label">Full name *</label><input name="receiver_name" required className="input" /></div>
              <div><label className="label">Phone *</label><input name="phone" required pattern="[0-9+\s-]{10,15}" className="input" /></div>
              <div className="sm:col-span-2"><label className="label">House / street / shop *</label><input name="line1" required className="input" /></div>
              <div className="sm:col-span-2"><label className="label">Area / locality</label><input name="line2" className="input" /></div>
              <div><label className="label">Landmark</label><input name="landmark" className="input" /></div>
              <div><label className="label">Pincode *</label><input name="pincode" required pattern="[0-9]{6}" className="input" placeholder="231225" /></div>
              <div><label className="label">Area name</label><input name="area_name" className="input" /></div>
              <div><label className="label">City</label><input name="city" className="input" defaultValue="Anpara" /></div>
              <div><label className="label">Save as</label><input name="label" className="input" placeholder="Home / Shop" /></div>
              <div className="sm:col-span-2"><button className="btn-primary w-full">Save address</button></div>
            </form>
          )}

          <p className="text-xs text-muted mt-4">
            We deliver within Anpara only (pincode 231225). Shop timings: {settings.shop_timings}.
          </p>
        </section>
      </div>
    </div>
  );
}

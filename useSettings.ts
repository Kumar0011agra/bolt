import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

export type ShopSettings = {
  shop_name: string;
  shop_tagline: string;
  upi_min_order_value: number;
  cod_min_order_value: number;
  free_delivery_above: number;
  upi_id: string;
  upi_payee_name: string;
  support_phone: string;
  support_whatsapp: string;
  shop_address: string;
  shop_timings: string;
};

const DEFAULTS: ShopSettings = {
  shop_name: 'Kumar Bartan',
  shop_tagline: 'Kitchen appliances & utensils — Anpara',
  upi_min_order_value: 299,
  cod_min_order_value: 499,
  free_delivery_above: 999,
  upi_id: 'kumarbartan@upi',
  upi_payee_name: 'Kumar Bartan',
  support_phone: '',
  support_whatsapp: '',
  shop_address: 'Anpara, Sonebhadra, Uttar Pradesh',
  shop_timings: '10:00 AM – 8:30 PM',
};

let cache: ShopSettings | null = null;

export function useSettings() {
  const [settings, setSettings] = useState<ShopSettings>(cache ?? DEFAULTS);

  useEffect(() => {
    if (cache) return;
    supabase
      .from('settings')
      .select('key, value')
      .in(
        'key',
        Object.keys(DEFAULTS),
      )
      .then(({ data }) => {
        if (!data) return;
        const merged = { ...DEFAULTS } as any;
        for (const row of data) {
          const v = row.value;
          if (row.key.endsWith('_value') || row.key === 'free_delivery_above') {
            merged[row.key] = Number(typeof v === 'string' ? v.replace(/"/g, '') : v);
          } else {
            merged[row.key] = typeof v === 'string' ? v.replace(/^"|"$/g, '') : String(v);
          }
        }
        cache = merged as ShopSettings;
        setSettings(cache);
      });
  }, []);

  return settings;
}

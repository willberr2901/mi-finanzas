/**
 * ════════════════════════════════════════════════════════════════════
 * 🧾 PANTALLA FACTURAS
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: Facturas escaneadas guardadas en el celular.
 * Dónde se ve: Menú → Facturas.
 * Si lo cambias: Solo esta lista.
 * Fase 5: resumen del mes con tiendas, buscador y lista con fecha en
 * mosaico. Abrir una factura muestra todos sus productos. Los datos
 * se leen y guardan igual que antes (no se borra nada).
 * ════════════════════════════════════════════════════════════════════
 */
import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Search, ScanLine, Trash2, ChevronDown } from 'lucide-react';
import { secureStorage } from '../utils/security';
import { askConfirm } from '../components/ui/ConfirmDialog';
import { formatCOP } from '../utils/format';

interface Invoice {
  id: string;
  store: string;
  date: string;
  total: number;
  payment?: string;
  products: Array<{ name: string; price: number; quantity: number; unitPrice?: number }>;
  isValid?: boolean; // Para marcar facturas inválidas
}

const COLS = ['#C6F432', '#2F6BFF', '#FF8A3D', '#8B6CFF', '#F472B6'];
const toDate = (s: string) => { const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? s + 'T12:00' : s); return Number.isNaN(d.getTime()) ? null : d; };
const MES = (d: Date) => d.toLocaleDateString('es-CO', { month: 'short' }).replace('.', '').toUpperCase();

export default function ReceiptHistoryPage() {
  const navigate = useNavigate();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    const savedInvoices = secureStorage.getItem('miFinanzasInvoices');
    if (savedInvoices) {
      // Filtrar solo facturas válidas
      const validInvoices = savedInvoices.filter((inv: Invoice) => {
        return inv.isValid !== false && inv.total > 0 && inv.products.length > 0;
      });
      setInvoices(validInvoices);
    }
  }, []);

  const deleteInvoice = async (id: string) => {
    if (await askConfirm({ title: '¿Eliminar esta factura?', icon: 'trash', tone: 'danger', confirmText: 'Sí, eliminar' })) {
      // Se quita solo esa factura; las demás guardadas se conservan.
      const all: Invoice[] = secureStorage.getItem('miFinanzasInvoices') || invoices;
      secureStorage.setItem('miFinanzasInvoices', all.filter(inv => inv.id !== id));
      setInvoices(list => list.filter(inv => inv.id !== id));
    }
  };

  const sorted = useMemo(() => [...invoices].sort((a, b) => (toDate(b.date)?.getTime() ?? 0) - (toDate(a.date)?.getTime() ?? 0)), [invoices]);
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    if (!k) return sorted;
    return sorted.filter(inv => (inv.store || '').toLowerCase().includes(k) || inv.products.some(p => (p.name || '').toLowerCase().includes(k)));
  }, [sorted, q]);

  // Resumen del mes de la factura más reciente (o el actual si no hay).
  const month = useMemo(() => {
    const ref = sorted.length ? toDate(sorted[0].date) ?? new Date() : new Date();
    const inMonth = sorted.filter(inv => { const d = toDate(inv.date); return d && d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth(); });
    const total = inMonth.reduce((s, x) => s + x.total, 0);
    const by = new Map<string, number>();
    inMonth.forEach(x => { const n = (x.store || 'Factura').trim() || 'Factura'; by.set(n, (by.get(n) ?? 0) + x.total); });
    const stores = [...by.entries()].sort((a, b) => b[1] - a[1]);
    const top = stores.slice(0, 4);
    const rest = stores.slice(4).reduce((s, x) => s + x[1], 0);
    if (rest > 0) top.push(['Otras', rest]);
    return { name: ref.toLocaleDateString('es-CO', { month: 'long' }), count: inMonth.length, total, stores: top };
  }, [sorted]);

  return (
    <div className="px-4 pt-2 pb-32">
      <div className="flex items-center gap-2.5 h-12">
        <button onClick={() => navigate(-1)} aria-label="Volver" className="w-11 h-11 rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] flex items-center justify-center text-white shrink-0"><ArrowLeft size={20} /></button>
        <div className="flex-1 min-w-0"><h1 className="v3-head text-[22px] font-semibold text-white leading-[26px]">Facturas</h1><p className="text-[12.5px] text-slate-400 truncate">Las que escaneaste, en tu celular</p></div>
      </div>

      {invoices.length === 0 ? (
        <div className="mt-6 text-center">
          <div className="w-20 h-20 mx-auto rounded-[26px] bg-[#2F6BFF]/15 text-[#2F6BFF] flex items-center justify-center"><ScanLine size={36} /></div>
          <p className="v3-head text-[18px] font-semibold text-white mt-4">Aún no tienes facturas</p>
          <p className="text-[13px] text-slate-400 mt-1 max-w-[280px] mx-auto">Toma una foto a la factura del súper y aquí queda guardada, con cada producto y su precio.</p>
        </div>
      ) : (
        <>
          <section className="theme-dark mt-3 rounded-[28px] bg-[#000] border border-[#262A35] p-4 text-white">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><p className="text-[12px] text-slate-400">Escaneaste en {month.name}</p><p className="v3-head text-[30px] font-semibold leading-tight">{formatCOP(month.total)}</p></div>
              <div className="text-right shrink-0"><p className="text-[11px] text-slate-400">Facturas</p><p className="v3-head text-[24px] font-semibold text-[#C6F432]">{month.count}</p></div>
            </div>
            {month.total > 0 && (
              <>
                <div className="mt-3 h-2.5 rounded-full overflow-hidden flex bg-white/10">
                  {month.stores.map(([n, v], i) => <span key={n} style={{ width: `${(v / month.total) * 100}%`, background: COLS[i % COLS.length] }} />)}
                </div>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                  {month.stores.map(([n, v], i) => <span key={n} className="text-[11px] text-slate-300 flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{ background: COLS[i % COLS.length] }} />{n} · {Math.round((v / month.total) * 100)} %</span>)}
                </div>
              </>
            )}
          </section>

          <label className="mt-3 h-12 rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] flex items-center gap-2 px-4 text-slate-400">
            <Search size={16} />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar por tienda o producto" aria-label="Buscar factura" className="flex-1 min-w-0 bg-transparent outline-none text-[14px] text-white placeholder:text-slate-400" />
          </label>

          <div className="mt-3 rounded-[24px] bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] overflow-hidden">
            {shown.length === 0 && <p className="p-5 text-center text-[13px] text-slate-400">Nada coincide con “{q}”.</p>}
            {shown.map((inv, i) => {
              const d = toDate(inv.date);
              const isOpen = open === inv.id;
              return (
                <div key={inv.id} className={i ? 'border-t border-white/10 [html.light_&]:border-slate-200' : ''}>
                  <button onClick={() => setOpen(isOpen ? null : inv.id)} aria-expanded={isOpen} className="w-full flex items-center gap-3 p-3 text-left">
                    <span className="w-12 h-12 rounded-2xl bg-[#2F6BFF]/12 text-[#2F6BFF] [html:not(.light)_&]:text-[#8FB0FF] flex flex-col items-center justify-center shrink-0">
                      <b className="v3-head text-[17px] leading-none">{d ? d.getDate() : '·'}</b><span className="text-[9.5px] font-bold mt-0.5">{d ? MES(d) : ''}</span>
                    </span>
                    <span className="flex-1 min-w-0"><span className="block text-[14px] font-semibold text-white truncate">{inv.store || 'Factura'}</span><span className="block text-[11.5px] text-slate-400 truncate">{inv.products.length} {inv.products.length === 1 ? 'producto' : 'productos'}{inv.payment ? ` · ${inv.payment}` : ''}</span></span>
                    <b className="v3-head text-[15px] text-white shrink-0">{formatCOP(inv.total)}</b>
                    <ChevronDown size={16} className={`text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {isOpen && (
                    <div className="px-3 pb-3">
                      <div className="rounded-2xl bg-appbg p-3 space-y-1.5">
                        {inv.products.map((p, idx) => (
                          <div key={idx} className="flex justify-between gap-3 text-[13px]">
                            <span className="text-white min-w-0 truncate">{p.quantity > 1 ? `${String(p.quantity).replace('.', ',')} × ` : ''}{p.name}</span>
                            <span className="text-slate-400 shrink-0">{formatCOP(p.price)}</span>
                          </div>
                        ))}
                      </div>
                      <button onClick={() => deleteInvoice(inv.id)} className="mt-2 h-10 px-4 rounded-full text-[13px] font-semibold text-[#FF5A5F] bg-[#FF5A5F]/10 flex items-center gap-1.5"><Trash2 size={14} />Eliminar factura</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      <div className="fixed left-4 right-4 bottom-[calc(env(safe-area-inset-bottom,0px)_+_18px)] max-w-md mx-auto z-30">
        <motion.button whileTap={{ scale: 0.97 }} onClick={() => navigate('/escaner')} className="w-full h-14 rounded-full bg-[#C6F432] text-[#111216] text-[15px] font-bold flex items-center justify-center gap-2 shadow-[0_12px_26px_rgba(198,244,50,0.3)]"><ScanLine size={19} strokeWidth={2.6} />Escanear una factura</motion.button>
      </div>
    </div>
  );
}

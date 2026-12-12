/**
 * ════════════════════════════════════════════════════════════════════
 * 🛒 PANTALLA MERCADO
 * ────────────────────────────────────────────────────────────────────
 * Pestañas: Lista · Historial · Precios.
 * Lista tiene dos modos:
 *   🏠 Planear   → armar la lista en casa (sin precios) con total aproximado.
 *   🛒 Comprando → en el súper: escribes lo que echas al carrito con su precio,
 *                  si estaba en la lista se tacha solo; si no, sale el aviso
 *                  "Producto adicional" (Sí lo agrega / No lo borra).
 * Datos: services/market/marketStore.ts · Hogar: services/household/householdSync.ts
 * Piezas: components/market/* (ItemSheet, FinishSheet, MarketHistory, TrendBadge, QtyUnit, StorePicker, StoreBadge)
 * 🎤 Dictar: botón "Dictar" del cuadro de agregar → components/voice/VoiceSheet.tsx
 * 🏪 Tienda: en Comprando eliges dónde estás; se guarda con el mercado para comparar precios.
 * ➕ Agregar: botón flotante abajo → ventana para agregar (o echar al carrito).
 * 🗂️ La lista se agrupa sola por categoría según el nombre (services/market/categories.ts).
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Check, Pencil, ShoppingBasket, Sparkles, ShoppingCart, ClipboardList, History, Tag, Repeat, X, ListChecks, Users, Mic, Store, Search } from 'lucide-react';
import ModuleHeader from '../components/ui/ModuleHeader';
import MoneyInput from '../components/ui/MoneyInput';
import { usePageTour } from '../components/tour/Tour';
import { askConfirm } from '../components/ui/ConfirmDialog';
import { notify } from '../services/notificationService';
import { formatCOP } from '../utils/format';
import {
  useMarket, addItem, checkItem, uncheckItem, removeItem, setBudget, matchPending, lastPrice, priceHistory, trendOf, knownProducts,
  estimateList, repeatLastTrip, norm, unitLabel, myName, lastPriceAt, useCurrentStore, setCurrentStore, type ListItem, type Unit, type Trip,
} from '../services/market/marketStore';
import VoiceSheet from '../components/voice/VoiceSheet';
import StorePicker from '../components/market/StorePicker';
import StoreBadge from '../components/market/StoreBadge';
import { useHousehold } from '../services/household/householdSync';
import { useSeason } from '../services/season';

/** 🎄 Plantilla de diciembre: la cena navideña colombiana, a la lista con un toque. */
const CENA_NAVIDAD = ['Natilla', 'Buñuelos', 'Hojuelas', 'Pernil de cerdo', 'Uvas', 'Sidra', 'Queso costeño', 'Galletas', 'Pan de bono', 'Gaseosa'];
import { HouseholdChip, openHousehold } from '../components/household/HouseholdSheet';
import { QtyStepper, UnitPicker, fmtQty } from '../components/market/QtyUnit';
import TrendBadge from '../components/market/TrendBadge';
import ItemSheet from '../components/market/ItemSheet';
import FinishSheet from '../components/market/FinishSheet';
import { TripsHistory, PricesHistory } from '../components/market/MarketHistory';
import { celebrateWithInstagram } from '../components/social/Instagram';
import BottomSheet from '../components/ui/BottomSheet';
import CategoryIcon from '../components/market/CategoryIcon';
import { CATEGORIES, categoryOf, setCategoryFor, groupByCategory, searchCatalog, BASICS, type CategoryId } from '../services/market/categories';

type Mode = 'plan' | 'shop';
type Tab = 'lista' | 'historial' | 'precios';
const MODE_KEY = 'mf_market_mode';
const BUDGET_PRESETS = [200000, 300000, 500000, 800000];

export default function MarketPage() {
  // ═══ SECCIÓN: Estado de la pantalla ═══
  const { items, trips, budget } = useMarket();
  const { household } = useHousehold();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'lista';
  const setTab = (t: Tab) => setParams(t === 'lista' ? {} : { tab: t }, { replace: true });
  const [mode, setModeState] = useState<Mode>(() => (localStorage.getItem(MODE_KEY) as Mode) || 'plan');
  const setMode = (m: Mode) => { setModeState(m); try { localStorage.setItem(MODE_KEY, m); } catch { /* sin almacenamiento */ } };

  const [name, setName] = useState('');
  const [qty, setQty] = useState(1);
  const [unit, setUnit] = useState<Unit>('und');
  const [price, setPrice] = useState(0);
  const [focused, setFocused] = useState(false);
  const [editingBudget, setEditingBudget] = useState(false);
  const [sheet, setSheet] = useState<{ item: ListItem; mode: 'check' | 'edit' } | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [celebrate, setCelebrate] = useState<Trip | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [pickingStore, setPickingStore] = useState(false);
  const [adding, setAdding] = useState(false);
  const [pickCat, setPickCat] = useState(false);
  const [, setCatTick] = useState(0);
  const store = useCurrentStore();
  const nameRef = useRef<HTMLInputElement>(null);

  usePageTour('mercado2', [
    { target: 'mk-mode', title: 'Dos momentos', text: 'En "Planear" armas la lista en casa, sin precios. En "Comprando" escribes lo que echas al carrito y se tacha solo de la lista.' },
    { target: 'mk-hero', title: 'Total aproximado', text: 'Con los precios de tus mercados anteriores te decimos cuánto costaría la lista. Es un aproximado: los precios cambian.' },
    { target: 'mk-composer', title: 'Agrega productos', text: 'Toca "Agregar": escribe el producto (se clasifica solo en su categoría), la cantidad y la unidad, o toca el micrófono y dilo en voz alta.' },
    { target: 'mk-list', title: 'Precios con flechitas', text: '🔻 verde: bajó frente a la última compra. 🔺 rojo: subió. 🟰 sigue igual.' },
    { target: 'mk-household', title: 'Comparte con tu hogar', text: 'Crea tu hogar y une a tu familia con un QR: la lista se actualiza en vivo en todos los celulares, cifrada.' },
  ]);

  // ═══ SECCIÓN: Cálculos ═══
  const [search, setSearch] = useState('');
  const sq = norm(search);
  const matches = (i: ListItem) => !sq || norm(i.name).includes(sq) || norm(i.name).split(' ').some(w => w.startsWith(sq));
  const pending = items.filter(i => !i.checked);
  const inCart = items.filter(i => i.checked);
  const pendingShown = pending.filter(matches);
  const inCartShown = inCart.filter(matches);
  const cartTotal = inCart.reduce((s, i) => s + (i.paid || 0) * i.qty, 0);
  const extras = inCart.filter(i => i.extra);
  const extrasTotal = extras.reduce((s, i) => s + (i.paid || 0) * i.qty, 0);
  const est = useMemo(() => estimateList(items), [items]);
  const shown = mode === 'shop' ? cartTotal : est.total;
  const pct = budget > 0 ? (shown / budget) * 100 : 0;
  const left = budget - shown;
  const barColor = pct >= 100 ? 'from-[#FF5A5F] to-[#FF5A5F]' : pct >= 85 ? 'from-[#FF8A3D] to-[#FF8A3D]' : 'from-[#C6F432] to-[#C6F432]';
  const known = useMemo(() => knownProducts(), [trips.length]);
  const me = myName();

  // Sugerencias mientras escribe: primero lo que está en la lista (al comprar), luego lo comprado antes.
  const q = norm(name);
  const suggestions = useMemo(() => {
    type Sug = { name: string; price: number | null; unit: Unit; inList?: ListItem };
    if (!q) return [] as Sug[];
    const fromList: Sug[] = mode === 'shop' ? pending.filter(i => norm(i.name).includes(q)).map(i => ({ name: i.name, price: lastPrice(i.name), unit: i.unit, inList: i })) : [];
    const taken = new Set([...items.map(i => norm(i.name))]);
    const fromKnown: Sug[] = known.filter(k => norm(k.name).includes(q) && !taken.has(norm(k.name))).map(k => ({ name: k.name, price: k.price, unit: k.unit }));
    // Catálogo de productos comunes: aparece mientras escribes ("hue" → Huevos)
    const seen = new Set([...taken, ...fromKnown.map(k => norm(k.name)), ...fromList.map(k => norm(k.name))]);
    const fromCatalog: Sug[] = searchCatalog(name, seen, 8).map(c => ({ name: c.name, price: lastPrice(c.name), unit: 'und' as Unit }));
    return [...fromList, ...fromKnown, ...fromCatalog].slice(0, 7);
  }, [q, mode, items, known]);
  // V3 ronda 2: cuándo y dónde lo compraste la última vez, y si subió o bajó.
  const lastInfo = (n: string) => {
    const h = priceHistory(n); const l = h[0];
    if (!l) return null;
    const days = Math.max(0, Math.round((Date.now() - new Date(l.date + 'T12:00:00').getTime()) / 86400000));
    const when = days === 0 ? 'hoy' : days === 1 ? 'ayer' : days < 30 ? `hace ${days} días` : `hace ${Math.round(days / 30)} mes${days < 60 ? '' : 'es'}`;
    const t = h[1] ? trendOf(n, l.price, true) : null;
    return { text: `Última vez ${formatCOP(l.price)}${l.store ? ` en ${l.store}` : ''} · ${when}`, t };
  };
  const frequent = known.filter(k => !items.some(i => norm(i.name) === norm(k.name))).slice(0, 8);
  // "Agrega con un toque": lo que más compras + lo básico que aún no está en la lista
  const quick = useMemo(() => {
    const taken = new Set(items.filter(i => !i.checked).map(i => norm(i.name)));
    const out: { name: string; unit: Unit; price: number | null }[] = [];
    for (const k of known) if (!taken.has(norm(k.name)) && out.length < 8) { out.push({ name: k.name, unit: k.unit, price: k.price }); taken.add(norm(k.name)); }
    for (const b of BASICS) if (!taken.has(norm(b)) && out.length < 14) { out.push({ name: b, unit: 'und', price: lastPrice(b) }); taken.add(norm(b)); }
    return out;
  }, [items, known]);
  // 🎄 Navidad: plantilla de la cena (sale en diciembre o con /mercado?plantilla=navidad)
  const season = useSeason();
  const showXmas = mode === 'plan' && (season?.id === 'navidad' || params.get('plantilla') === 'navidad');
  const xmasMissing = CENA_NAVIDAD.filter(n => !items.some(i => !i.checked && norm(i.name) === norm(n)));
  const addXmas = () => {
    xmasMissing.forEach(n => addItem({ name: n, qty: 1, unit: 'und' }));
    notify({ title: 'Cena navideña en tu lista 🎄', message: `${xmasMissing.length} productos agregados. ¡Feliz Navidad!`, type: 'success', log: false });
  };
  /** Agrega a la lista con un solo toque (sin escribir ni presionar +). */
  const quickAdd = (n: string, u: Unit = 'und', q2 = 1) => {
    const dup = items.find(i => !i.checked && norm(i.name) === norm(n));
    if (dup) return notify({ title: `${dup.name} ya está en la lista`, type: 'info', log: false });
    const it = addItem({ name: n, qty: q2, unit: u });
    setFresh(it.id);
    notify({ title: `${n} agregado`, message: `En ${CATEGORIES.find(c => c.id === categoryOf(n))?.label}`, type: 'success', log: false });
  };

  useEffect(() => { if (fresh) { const t = setTimeout(() => setFresh(null), 1600); return () => clearTimeout(t); } }, [fresh]);

  const reset = () => { setName(''); setQty(1); setUnit('und'); setPrice(0); setPickCat(false); };
  const pick = (s: { name: string; price: number | null; unit: Unit }) => {
    setName(s.name); setUnit(s.unit);
    const here = lastPriceAt(s.name, store);
    if (mode === 'shop' && (here || s.price)) setPrice(here || s.price || 0);
    nameRef.current?.focus();
  };

  // ═══ SECCIÓN: Agregar (planear) / Echar al carrito (comprando) ═══
  const submit = async () => {
    const clean = name.trim();
    if (!clean) { nameRef.current?.focus(); return notify({ title: mode === 'shop' ? '¿Qué echaste al carrito?' : '¿Qué hace falta comprar?', type: 'info', log: false }); }

    if (mode === 'plan') {
      const dup = items.find(i => !i.checked && norm(i.name) === norm(clean));
      if (dup) return notify({ title: `${dup.name} ya está en la lista`, message: `${fmtQty(dup.qty)} ${unitLabel(dup.unit)}. Tócalo para cambiar la cantidad.`, type: 'info', log: false });
      const it = addItem({ name: clean, qty, unit });
      setFresh(it.id); reset(); nameRef.current?.focus();
      return;
    }

    if (!price) return notify({ title: `¿Cuánto costó ${clean}?`, message: `Escribe el precio por ${unitLabel(unit)}.`, type: 'info', log: false });
    const match = matchPending(clean);
    if (match) {
      checkItem(match.id, price, qty, unit);
      const t = trendOf(match.name, price);
      notify({
        title: `${match.name} tachado de la lista`,
        message: `${fmtQty(qty)} ${unitLabel(unit)} × ${formatCOP(price)} = ${formatCOP(price * qty)}${t ? ` · ${t.dir === 'down' ? '↓ bajó' : t.dir === 'up' ? '↑ subió' : '= igual que antes'}${t.dir !== 'same' ? ` ${formatCOP(Math.abs(t.diff))}` : ''}` : ''}`,
        type: 'success', log: false,
      });
      setFresh(match.id); reset(); nameRef.current?.focus();
      return;
    }

    // Producto que no estaba en la lista → aviso bonito
    const subtotal = price * qty;
    const ok = await askConfirm({
      title: 'Producto adicional',
      message: `"${clean}" no estaba en tu lista de mercado. ¿Deseas agregarlo al mercado?`,
      icon: 'cart', confirmText: 'Sí, agregar', cancelText: 'No, quitarlo',
      details: (
        <div className="rounded-2xl bg-white/[0.05] ring-1 ring-white/10 p-3.5 text-left">
          <div className="flex items-center justify-between">
            <span className="text-white font-bold truncate">{clean}</span>
            <span className="text-brand-lime font-extrabold">{formatCOP(subtotal)}</span>
          </div>
          <p className="text-[11px] text-slate-400">{fmtQty(qty)} {unitLabel(unit)} × {formatCOP(price)}</p>
          <div className="mt-2.5 pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px]">
            <span className="text-slate-400 flex items-center gap-1"><Sparkles size={11} className="text-amber-300" /> Antojos de este mercado</span>
            <span className="text-amber-300 font-bold">{formatCOP(extrasTotal)} → {formatCOP(extrasTotal + subtotal)}</span>
          </div>
        </div>
      ),
    });
    if (ok) {
      const it = addItem({ name: clean, qty, unit, checked: true, paid: price, extra: true });
      setFresh(it.id);
      notify({ title: `${clean} agregado como extra`, message: `Antojos: ${formatCOP(extrasTotal + subtotal)}`, type: 'warning', log: false });
    } else {
      notify({ title: 'Producto descartado', message: `${clean} no quedó registrado.`, type: 'info', log: false });
    }
    reset(); nameRef.current?.focus();
  };

  /**
   * Cerrar la hoja de Agregar. Si quedó algo escrito, se guarda primero (antes se perdía al tocar "Listo").
   * Comprando sin precio: con "Listo" pide el precio; con la X o deslizando se descarta.
   */
  const closeAdd = async (dismiss: boolean) => {
    const clean = name.trim();
    if (clean) {
      if (mode === 'plan' || price) await submit();
      else if (!dismiss) { nameRef.current?.focus(); return notify({ title: `¿Cuánto costó ${clean}?`, message: 'Escribe el precio para echarlo al carrito.', type: 'info', log: false }); }
    }
    setAdding(false); reset();
  };

  const repeat = () => {
    const n = repeatLastTrip();
    notify(n ? { title: `Agregamos ${n} productos`, message: 'Los de tu último mercado. Quita lo que no necesites.', type: 'success', log: false }
      : { title: 'Ya tienes todo en la lista', message: 'Lo de tu último mercado ya está agregado.', type: 'info', log: false });
  };

  const tapItem = (i: ListItem) => {
    if (i.checked) setSheet({ item: i, mode: 'edit' });
    else if (mode === 'shop') setSheet({ item: i, mode: 'check' });
    else setSheet({ item: i, mode: 'edit' });
  };
  const toggleBox = (i: ListItem) => {
    if (i.checked) { uncheckItem(i.id); return; }
    const p = lastPrice(i.name);
    if (mode === 'shop' || !p) setSheet({ item: i, mode: 'check' });
    else { checkItem(i.id, p); setFresh(i.id); }
  };

  // ═══ SECCIÓN: Fila de producto ═══
  const row = (i: ListItem) => {
    const p = i.checked ? i.paid : lastPrice(i.name);
    const trend = i.checked && i.paid ? trendOf(i.name, i.paid) : null;
    const isFresh = i.id === fresh;
    const other = household && i.addedBy && i.addedBy !== me ? i.addedBy : null;
    return (
      <motion.li key={i.id} layout
        initial={isFresh ? { opacity: 0, y: -24, scale: 0.92 } : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: -120, transition: { duration: 0.18 } }}
        transition={{ type: 'spring', damping: 22, stiffness: 280 }}
        drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={{ left: 0.5, right: 0 }}
        onDragEnd={async (_, info) => { if (info.offset.x < -110 && await askConfirm({ title: `¿Quitar ${i.name}?`, icon: 'trash', tone: 'danger', confirmText: 'Sí, quitar' })) removeItem(i.id); }}
        className={`relative flex items-center gap-3 py-2.5 px-3.5 bg-surface border-b border-black/[0.06] [html:not(.light)_&]:border-white/[0.07] last:border-0 ${i.checked && !i.extra ? 'opacity-90' : ''} ${isFresh ? 'bg-[#C6F432]/10' : ''}`}>
        <motion.button whileTap={{ scale: 0.8 }} onClick={() => toggleBox(i)} aria-label={i.checked ? `Sacar ${i.name} del carrito` : `Tachar ${i.name}`}
          className={`w-9 h-9 shrink-0 rounded-full border-2 flex items-center justify-center transition-colors ${i.checked ? 'bg-[#C6F432] border-[#C6F432]' : 'border-slate-400'}`}>
          <AnimatePresence>{i.checked && <motion.span initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }}><Check size={18} className="text-[#111216]" strokeWidth={3.2} /></motion.span>}</AnimatePresence>
        </motion.button>
        <button className="flex-1 min-w-0 text-left" onClick={() => tapItem(i)}>
          <span className="relative inline-flex max-w-full items-center gap-1.5">
            <span className={`text-white font-semibold truncate transition-opacity ${i.checked ? 'opacity-55' : ''}`}>{i.name}</span>
            {/* Línea animada del tachado */}
            <motion.span aria-hidden="true" className="absolute left-0 top-1/2 h-[2px] bg-slate-400 rounded-full" initial={false} animate={{ width: i.checked ? '100%' : '0%' }} transition={{ duration: 0.35, ease: 'easeOut' }} />
          </span>
          <span className="flex items-center gap-1.5 flex-wrap mt-0.5">
            <span className="text-[11px] text-slate-400">{fmtQty(i.qty)} {unitLabel(i.unit)}{p ? ` · ${i.checked ? '' : '≈ '}${formatCOP(p)} c/u` : ' · sin precio aún'}</span>
            {i.extra && <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-amber-400/15 text-amber-300">ANTOJO</span>}
            {other && <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-white/[0.07] text-slate-300 flex items-center gap-0.5"><Users size={9} />{other}</span>}
            {trend && <TrendBadge trend={trend} compact />}
          </span>
        </button>
        <div className="text-right shrink-0">
          {p ? <p className={`font-bold text-sm ${i.checked ? 'text-white' : 'text-slate-300'}`}>{i.checked ? '' : '≈ '}{formatCOP(p * i.qty)}</p> : <p className="text-xs text-slate-500">—</p>}
          <button onClick={() => setSheet({ item: i, mode: 'edit' })} aria-label={`Editar ${i.name}`} className="mt-0.5 p-1 text-slate-500"><Pencil size={13} /></button>
        </div>
      </motion.li>
    );
  };

  // ═══ SECCIÓN: Dibujo de la pantalla ═══
  return (
    <div className="pb-44">
      <ModuleHeader module="mercado" right={<span data-tour="mk-household"><HouseholdChip /></span>} />

      {/* En línea con el hogar */}
      {household && <p className="-mt-1 mb-3 text-[12.5px] text-slate-400 flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#22C55E]" aria-hidden="true" />En línea con {household.name} · se guarda solo</p>}

      {/* Mosaicos (Fase 5): Lista, Comprando, Historial y Precios */}
      <div data-tour="mk-mode" className="mk-tiles grid grid-cols-4 gap-2 mb-4" role="tablist" aria-label="Partes del mercado">
        {([
          ['lista', 'Lista', items.length ? `${items.length} ${items.length === 1 ? 'cosa' : 'cosas'}` : 'en casa', ClipboardList, '#C6F432', '#111216'],
          ['comp', 'Comprando', items.length ? `${inCart.length}/${items.length} carrito` : 'en el súper', ShoppingCart, '#2F6BFF', '#FFFFFF'],
          ['historial', 'Historial', trips.length ? `${trips.length} ${trips.length === 1 ? 'mercado' : 'mercados'}` : 'tus compras', History, '#8B6CFF', '#FFFFFF'],
          ['precios', 'Precios', 'subió o bajó', Tag, '#FF8A3D', '#111216'],
        ] as const).map(([id, label, sub, Icon, col, fg]) => {
          const on = id === 'lista' ? tab === 'lista' && mode === 'plan' : id === 'comp' ? tab === 'lista' && mode === 'shop' : tab === id;
          return (
            <motion.button key={id} role="tab" aria-selected={on} whileTap={{ scale: 0.95 }}
              onClick={() => { if (id === 'lista') { setTab('lista'); setMode('plan'); } else if (id === 'comp') { setTab('lista'); setMode('shop'); } else setTab(id); }}
              className="h-[84px] rounded-[20px] p-2.5 flex flex-col justify-between text-left min-w-0" style={on ? { background: col, color: fg, boxShadow: `0 10px 22px ${col}40` } : undefined}>
              <span className="w-8 h-8 rounded-full flex items-center justify-center" style={on ? { background: fg === '#111216' ? 'rgba(17,18,22,0.12)' : 'rgba(255,255,255,0.2)', color: fg } : { background: `${col}26`, color: col === '#C6F432' ? '#2F6BFF' : col }}><Icon size={16} strokeWidth={2.3} /></span>
              <span className="min-w-0 w-full"><span className={`block text-[12px] font-bold leading-[15px] truncate ${on ? '' : 'text-white'}`}>{label}</span><span className={`block text-[10px] truncate ${on ? 'opacity-80' : 'text-slate-400'}`}>{sub}</span></span>
            </motion.button>
          );
        })}
        <style>{`.mk-tiles > button[aria-selected="false"]{background:rgb(var(--c-surface));box-shadow:0 4px 14px rgba(16,24,40,0.06)}`}</style>
      </div>

      {tab === 'historial' && <TripsHistory trips={trips} />}
      {tab === 'precios' && <PricesHistory />}

      {tab === 'lista' && <>
        {/* Tarjeta principal */}
        <motion.div data-tour="mk-hero" layout className="theme-dark v3-hero relative overflow-hidden rounded-[28px] p-5">
          <div className="relative">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[#C9CDD6] text-[13.5px]">{mode === 'shop' ? 'Llevas en el carrito' : 'Este mercado costaría más o menos'}</p>
              <button onClick={() => setEditingBudget(v => !v)} className="flex items-center gap-1 text-[11.5px] text-[#FFFFFF] bg-white/[0.08] rounded-full px-3 py-1.5 shrink-0"><Pencil size={11} /> {formatCOP(budget)}</button>
            </div>
            <motion.p key={`${mode}-${shown}`} initial={{ scale: 1.06, opacity: 0.6 }} animate={{ scale: 1, opacity: 1 }} className="v3-head text-white text-4xl font-semibold mt-1 tracking-tight origin-left">
              {mode === 'plan' && est.total > 0 && <span className="text-brand-lime">≈ </span>}{formatCOP(shown)}
            </motion.p>
            <div className="h-2.5 rounded-full bg-white/10 mt-3 overflow-hidden">
              <motion.div className={`h-full rounded-full bg-gradient-to-r ${barColor}`} animate={{ width: `${Math.min(pct, 100)}%` }} transition={{ type: 'spring', damping: 20 }} />
            </div>
            <div className="flex justify-between text-xs mt-2">
              <span className={left < 0 ? 'text-rose-300 font-semibold' : 'text-slate-300'}>{left < 0 ? `Te pasaste ${formatCOP(-left)}` : `Te quedan ${formatCOP(left)}`}</span>
              <span className="text-slate-400">{Math.round(pct)}% del presupuesto</span>
            </div>
            {mode === 'plan' && est.unknown > 0 && items.length > 0 && <p className="text-[11px] text-slate-400 mt-2">{est.unknown} {est.unknown === 1 ? 'producto aún no tiene' : 'productos aún no tienen'} precio conocido. Es un valor aproximado: los precios pueden variar.</p>}
            <div className="grid grid-cols-3 gap-2 mt-4 text-center">
              {(mode === 'shop'
                ? [[`${pending.length}`, 'faltan'], [`${inCart.length - extras.length}`, 'de la lista'], [formatCOP(extrasTotal), `antojos${extras.length ? ` (${extras.length})` : ''}`]]
                : [[`${items.length}`, 'productos'], [`${items.length - est.unknown}`, 'con precio'], [`${trips.length}`, trips.length === 1 ? 'mercado' : 'mercados']]
              ).map(([v, l], n) => (
                <div key={n} className="bg-white/[0.07] rounded-2xl py-2 px-1"><p className={`font-bold text-sm truncate ${mode === 'shop' && n === 2 && extras.length ? 'text-amber-300' : 'text-white'}`}>{v}</p><p className="text-[10px] text-slate-400">{l}</p></div>
              ))}
            </div>
            <AnimatePresence>
              {editingBudget && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <div className="pt-4">
                    <MoneyInput value={budget} onChange={setBudget} prefix ariaLabel="Presupuesto del mercado" className="w-full h-12 px-4 rounded-2xl bg-white/[0.07] border border-white/10 text-white text-lg font-bold outline-none focus:border-brand-lime" />
                    <div className="flex gap-2 mt-2 flex-wrap">
                      {BUDGET_PRESETS.map(b => <button key={b} onClick={() => setBudget(b)} className={`px-3 py-1.5 rounded-full text-xs font-semibold ${budget === b ? 'bg-brand-lime text-brand-ink' : 'bg-white/[0.07] text-slate-200'}`}>{formatCOP(b)}</button>)}
                      <button onClick={() => setEditingBudget(false)} className="ml-auto px-3 py-1.5 rounded-full text-xs font-bold bg-[#fff] text-brand-ink">Listo</button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>

        {/* Tienda donde se está comprando */}
        {mode === 'shop' && (
          <div className="card3d mt-4 rounded-[24px] p-3.5">
            {store && !pickingStore ? (
              <button onClick={() => setPickingStore(true)} className="w-full flex items-center gap-3 text-left">
                <StoreBadge name={store} size={40} />
                <span className="flex-1 min-w-0"><span className="block text-[11px] text-slate-400">Estás comprando en</span><span className="block text-white font-bold truncate">{store}</span></span>
                <span className="text-xs font-bold text-brand-lime">Cambiar</span>
              </button>
            ) : (
              <>
                <p className="text-white text-sm font-bold mb-2 flex items-center gap-1.5"><Store size={15} className="text-brand-lime" /> ¿Dónde estás comprando?</p>
                <StorePicker value={store} onChange={s => { setCurrentStore(s); if (s) setPickingStore(false); }} />
                <p className="text-[10px] text-slate-500 mt-1.5">Así comparamos precios entre tiendas. Es opcional.</p>
              </>
            )}
          </div>
        )}

        {/* Escribe un producto: abre la hoja con el precio anterior de cada cosa */}
        <div className="mt-4 flex items-center gap-2">
          <button onClick={() => { reset(); setAdding(true); setTimeout(() => nameRef.current?.focus(), 350); }}
            className="flex-1 h-[52px] rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] flex items-center gap-2.5 px-4 text-left text-slate-400 text-[14.5px]">
            <Search size={18} aria-hidden="true" />{mode === 'shop' ? '¿Qué echaste al carrito?' : 'Escribe un producto: arroz, aceite…'}
          </button>
          <button onClick={() => setVoiceOpen(true)} aria-label="Dictar productos" className="w-[52px] h-[52px] rounded-full bg-[#111216] text-[#C6F432] flex items-center justify-center shrink-0"><Mic size={21} /></button>
        </div>
        <p className="mt-1.5 px-2 text-[11.5px] text-slate-400">Al escribir ves cuánto te costó la última vez, dónde y si subió o bajó.</p>

        {showXmas && xmasMissing.length > 0 && (
          <div className="snow-cap relative mt-4 rounded-[22px] p-4 bg-gradient-to-br from-[#14532D] to-[#7A1424] ring-1 ring-amber-300/40 overflow-hidden">
            <span aria-hidden="true" className="absolute -right-3 -top-3 text-6xl opacity-25">🎄</span>
            <p className="relative text-white font-extrabold text-[15px]">🎄 Plantilla: Cena de Navidad</p>
            <p className="relative text-[12px] text-amber-100/90 mt-0.5">{xmasMissing.slice(0, 5).join(' · ')}{xmasMissing.length > 5 ? '…' : ''}</p>
            <button onClick={addXmas} className="relative mt-3 w-full h-11 rounded-2xl bg-brand-lime text-brand-ink font-extrabold text-sm active:scale-[0.98]">Agregar {xmasMissing.length} a mi lista</button>
          </div>
        )}

        {/* Agrega con un toque (sin escribir) */}
        {mode === 'plan' && quick.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-bold text-slate-400 mb-2 tracking-wide flex items-center gap-1"><Sparkles size={12} className="text-brand-lime" /> AGREGA CON UN TOQUE</p>
            <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
              {quick.map(k => (
                <motion.button whileTap={{ scale: 0.88 }} key={k.name} onClick={() => quickAdd(k.name, k.unit)}
                  className="card3d shrink-0 flex items-center gap-2 pl-2 pr-3 py-2 rounded-full text-left">
                  <CategoryIcon id={categoryOf(k.name)} size={13} boxed />
                  <span><span className="block text-white text-xs font-bold whitespace-nowrap">{k.name}</span><span className="block text-[10px] text-slate-400">{k.price ? `≈ ${formatCOP(k.price)}` : 'Toca para agregar'}</span></span>
                  <Plus size={15} className="text-brand-lime" strokeWidth={3} />
                </motion.button>
              ))}
            </div>
          </div>
        )}

        {/* Lista */}
        <div data-tour="mk-list" className="mt-5">
          {items.length === 0 ? (
            <div className="text-center py-10">
              <motion.div animate={{ y: [0, -6, 0] }} transition={{ duration: 2.5, repeat: Infinity }} className="w-20 h-20 mx-auto rounded-full bg-[#C6F432] flex items-center justify-center shadow-xl">
                <ShoppingBasket size={36} className="text-[#111216]" />
              </motion.div>
              <p className="text-white font-semibold mt-4">Tu lista está vacía</p>
              <p className="text-slate-400 text-sm">Toca <strong className="text-white">Agregar</strong> y escribe lo que hace falta: se ordena solo por categoría.</p>
              {!household && <button onClick={openHousehold} className="mt-4 text-xs font-bold text-brand-lime flex items-center gap-1 mx-auto"><Users size={14} /> Compartir la lista con mi hogar</button>}
            </div>
          ) : (
            <>
              {/* 🔎 Buscar en la lista */}
              {items.length >= 5 && (
                <div className="relative mb-4">
                  <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                  <input value={search} onChange={e => setSearch(e.target.value)} placeholder={`Buscar en tu lista (${items.length} productos)`} aria-label="Buscar en tu lista"
                    enterKeyHint="search" autoComplete="off"
                    className="card3d w-full h-12 pl-11 pr-10 rounded-full border border-transparent text-white text-[15px] outline-none focus:border-[#2F6BFF] transition-colors" />
                  {search && <button onClick={() => setSearch('')} aria-label="Borrar búsqueda" className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400"><X size={16} /></button>}
                </div>
              )}
              {sq && !pendingShown.length && !inCartShown.length && (
                <div className="text-center py-6 rounded-2xl bg-white/[0.03] ring-1 ring-white/10 mb-4">
                  <p className="text-sm text-slate-300">No tienes <b className="text-white">"{search.trim()}"</b> en la lista</p>
                  <button onClick={() => { quickAdd(search.trim().replace(/^./, c => c.toUpperCase())); setSearch(''); }} className="mt-3 px-4 py-2 rounded-xl bg-brand-lime text-brand-ink text-sm font-extrabold inline-flex items-center gap-1.5"><Plus size={16} strokeWidth={3} /> Agregarlo</button>
                </div>
              )}
              {pendingShown.length > 0 && <p className="v3-head text-[16px] font-semibold text-white mb-2">{mode === 'shop' ? 'Por comprar' : 'Tu lista'} <span className="text-slate-400 font-normal text-[13px]"> · {sq ? `${pendingShown.length} de ${pending.length}` : pending.length}</span></p>}
              <div className="space-y-4">
                {groupByCategory(pendingShown).map(g => (
                  <div key={g.cat.id}>
                    <p className="flex items-center gap-2 text-[11px] font-bold text-slate-300 mb-1.5"><CategoryIcon id={g.cat.id} size={13} boxed />{g.cat.label}<span className="text-slate-500">· {g.items.length}</span></p>
                    <ul className="rounded-[22px] overflow-hidden shadow-[0_4px_14px_rgba(16,24,40,0.06)]"><AnimatePresence initial={false}>{g.items.map(row)}</AnimatePresence></ul>
                  </div>
                ))}
              </div>
              {inCartShown.length > 0 && <p className="text-xs font-bold text-brand-lime mt-5 mb-2 tracking-wide flex items-center gap-1"><Check size={13} /> EN EL CARRITO · {sq ? `${inCartShown.length} de ${inCart.length}` : inCart.length}</p>}
              <ul className="rounded-[22px] overflow-hidden shadow-[0_4px_14px_rgba(16,24,40,0.06)]"><AnimatePresence initial={false}>{inCartShown.map(row)}</AnimatePresence></ul>
              <p className="text-center text-[10px] text-slate-500 mt-3">Desliza un producto a la izquierda para quitarlo</p>
            </>
          )}
        </div>

        {/* Barra fija para terminar */}
        <AnimatePresence>
          {inCart.length > 0 && (
            <motion.div initial={{ y: 120 }} animate={{ y: 0 }} exit={{ y: 120 }} transition={{ type: 'spring', damping: 24 }}
              className="theme-dark v3-hero fixed bottom-[calc(var(--v2-nav,0px)_+_16px)] inset-x-4 max-w-md mx-auto z-40 rounded-[28px] p-3 flex items-center gap-3 shadow-2xl shadow-black/30">
              <div className="flex-1 pl-2 min-w-0">
                <p className="text-[11px] text-slate-400 truncate">En el carrito · {inCart.length} {pending.length ? `· faltan ${pending.length}` : '· ¡lista completa!'}</p>
                <motion.p key={cartTotal} initial={{ y: -6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="text-white font-extrabold text-xl">{formatCOP(cartTotal)}</motion.p>
              </div>
              <motion.button whileTap={{ scale: 0.95 }} onClick={() => setFinishing(true)} className="px-5 h-12 rounded-full bg-[#C6F432] text-[#111216] font-semibold flex items-center gap-2">
                <Check size={18} strokeWidth={3} /> Terminar
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </>}

      {/* Ventana para agregar (abre con el botón flotante) */}
      <BottomSheet open={adding} onClose={() => closeAdd(true)} labelId="mk-add-title"
        title={mode === 'shop' ? '¿Qué echaste al carrito?' : '¿Qué hace falta en la casa?'}
        subtitle={mode === 'shop' ? 'Si estaba en la lista se tacha solo' : 'Escribe y yo lo organizo por ti'}
        icon={mode === 'shop' ? <ShoppingCart size={20} /> : <ShoppingBasket size={20} />}>
        <div className="flex justify-end -mt-2 mb-2">
          <motion.button whileTap={{ scale: 0.9 }} onClick={() => { setAdding(false); setVoiceOpen(true); }}
            className="shrink-0 flex items-center gap-1.5 pl-2.5 pr-3 h-9 rounded-full bg-brand-lime/15 ring-1 ring-brand-lime/40 text-brand-lime text-xs font-bold">
            <Mic size={15} /> Dictar
          </motion.button>
        </div>
        <form className="relative" onSubmit={e => { e.preventDefault(); submit(); }}>
          {mode === 'shop' ? <ShoppingCart size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" /> : <ShoppingBasket size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />}
          <input ref={nameRef} value={name} onChange={e => setName(e.target.value)}
            onFocus={() => setFocused(true)} onBlur={() => setTimeout(() => setFocused(false), 150)}
            placeholder={mode === 'shop' ? 'Ej: Arroz Diana 500 g' : 'Ej: Arroz, leche, huevos…'} aria-label="Nombre del producto" autoComplete="off" enterKeyHint={mode === 'shop' ? 'next' : 'done'}
            className="w-full h-14 pl-11 pr-10 rounded-full bg-surface border-2 border-transparent text-white text-base outline-none focus:border-[#2F6BFF] transition-colors" />
          {name && <button type="button" onClick={reset} aria-label="Borrar" className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400"><X size={16} /></button>}
        </form>
        {/* Categoría automática */}
        {name.trim() && (
          <div className="mt-2">
            <button onClick={() => setPickCat(v => !v)} className="flex items-center gap-2 text-xs text-slate-300">
              <CategoryIcon id={categoryOf(name)} size={14} boxed />
              <span>Va en <strong className="text-white">{CATEGORIES.find(c => c.id === categoryOf(name))?.label}</strong></span>
              <span className="text-brand-lime font-bold">{pickCat ? 'Listo' : 'Cambiar'}</span>
            </button>
            <AnimatePresence>
              {pickCat && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {CATEGORIES.map(c => (
                      <button key={c.id} onClick={() => { setCategoryFor(name, c.id as CategoryId); setCatTick(t => t + 1); setPickCat(false); }}
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-bold ${categoryOf(name) === c.id ? 'bg-brand-lime text-brand-ink' : 'bg-white/[0.06] text-slate-200 ring-1 ring-white/10'}`}>
                        <CategoryIcon id={c.id} size={12} />{c.label}
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
        <AnimatePresence>
          {(focused || mode === 'plan') && suggestions.length > 0 && (
            <motion.ul initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mt-2 rounded-[22px] bg-surface shadow-[0_6px_20px_rgba(16,24,40,0.06)] divide-y divide-black/[0.06] [html:not(.light)_&]:divide-white/5 overflow-hidden">
              {suggestions.map(s => (
                <li key={s.name}>
                  <button onMouseDown={e => e.preventDefault()} onClick={() => { if (mode === 'plan') { quickAdd(s.name, s.unit, qty); setName(''); nameRef.current?.focus(); } else pick(s); }} className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left">
                    <CategoryIcon id={categoryOf(s.name)} size={13} boxed />
                    <span className="flex-1 min-w-0"><span className="block text-sm font-semibold text-white truncate">{s.name}</span>{(() => { const li = lastInfo(s.name); return li ? <span className="block text-[11px] text-slate-400 truncate">{li.text}</span> : null; })()}</span>
                    {(() => { const t = lastInfo(s.name)?.t; return t && t.dir !== 'same' && t.pct > 0 ? <span className={`shrink-0 h-[22px] px-2 rounded-full text-[10.5px] font-bold flex items-center ${t.dir === 'up' ? 'bg-[#FFE4D2] text-[#C2410C]' : 'bg-[#ECF9C6] text-[#3F5A00]'}`}>{t.dir === 'up' ? '▲' : '▼'} {t.pct} %</span> : null; })()}
                    {s.inList && <span className="shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[#ECF9C6] text-[#3F5A00] flex items-center gap-0.5"><ListChecks size={9} />EN TU LISTA</span>}
                    {s.price ? <span className="shrink-0 text-xs font-bold text-white">{formatCOP(s.price)}</span> : null}
                    {mode === 'plan' && <span className="w-8 h-8 rounded-full bg-[#111216] text-[#FFFFFF] flex items-center justify-center shrink-0"><Plus size={16} strokeWidth={3} /></span>}
                  </button>
                </li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>
        <div className="mt-3"><UnitPicker unit={unit} onChange={setUnit} /></div>
        <div className="flex items-stretch gap-2 mt-3">
          <QtyStepper qty={qty} unit={unit} onChange={setQty} />
          {mode === 'shop'
            ? <MoneyInput value={price} onChange={setPrice} prefix placeholder={`Precio por ${unitLabel(unit)}`} ariaLabel="Precio por unidad" className="flex-1 min-w-0 h-12 px-4 rounded-2xl bg-white/5 border border-white/10 text-white outline-none focus:border-brand-lime" />
            : <div className="flex-1 min-w-0 h-12 px-3 rounded-2xl bg-white/[0.03] border border-dashed border-white/10 flex items-center text-[11px] text-slate-400">{lastPrice(name) ? <>≈ {formatCOP((lastPrice(name) || 0) * qty)} <span className="ml-1 opacity-70">según tu último mercado</span></> : 'El precio lo pones al comprar'}</div>}
          <motion.button whileTap={{ scale: 0.85 }} onClick={submit} aria-label={mode === 'shop' ? 'Echar al carrito' : 'Agregar a la lista'}
            className="w-12 h-12 shrink-0 rounded-full bg-[#111216] [html:not(.light)_&]:bg-[#C6F432] flex items-center justify-center">
            {mode === 'shop' ? <Check size={22} className="text-[#C6F432] [html:not(.light)_&]:text-[#111216]" strokeWidth={3} /> : <Plus size={24} className="text-[#C6F432] [html:not(.light)_&]:text-[#111216]" strokeWidth={3} />}
          </motion.button>
        </div>
        {mode === 'shop' && price > 0 && qty !== 1 && <p className="text-[11px] text-slate-400 mt-2">{fmtQty(qty)} × {formatCOP(price)} = <strong className="text-white">{formatCOP(qty * price)}</strong></p>}
        {mode === 'plan' && !name && (frequent.length > 0 || trips.length > 0) && (
          <div className="mt-3">
            <div className="flex items-center justify-between mb-1.5">
              <p className="text-[11px] text-slate-400 flex items-center gap-1"><Sparkles size={11} className="text-brand-lime" /> Lo que más compras</p>
              {trips.length > 0 && <button onClick={repeat} className="text-[11px] font-bold text-brand-lime flex items-center gap-1"><Repeat size={12} /> Lo de siempre</button>}
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {frequent.map(k => (
                <motion.button whileTap={{ scale: 0.9 }} key={k.name} onClick={() => { const it = addItem({ name: k.name, unit: k.unit }); setFresh(it.id); }} className="shrink-0 px-3 py-2 rounded-2xl bg-white/5 border border-white/10 text-left">
                  <span className="block text-white text-xs font-semibold">{k.name}</span>
                  <span className="block text-[10px] text-slate-400">≈ {formatCOP(k.price)}</span>
                </motion.button>
              ))}
            </div>
          </div>
        )}
        {mode === 'plan' && !name && quick.length > 0 && (
          <div className="mt-4">
            <p className="text-[11px] text-slate-400 mb-1.5 flex items-center gap-1"><Plus size={11} className="text-brand-lime" /> Toca para agregar</p>
            <div className="flex flex-wrap gap-1.5">
              {quick.map(k => (
                <motion.button whileTap={{ scale: 0.88 }} key={k.name} onClick={() => quickAdd(k.name, k.unit)}
                  className="flex items-center gap-1.5 pl-1.5 pr-3 py-1.5 rounded-full bg-white/[0.05] ring-1 ring-white/10 text-xs font-semibold text-white">
                  <CategoryIcon id={categoryOf(k.name)} size={11} boxed />{k.name}
                </motion.button>
              ))}
            </div>
          </div>
        )}
        <button onClick={() => closeAdd(false)} className={`mt-4 w-full h-12 rounded-2xl font-bold ${name.trim() ? 'bg-brand-lime text-brand-ink' : 'bg-white/[0.07] ring-1 ring-white/10 text-white'}`}>{name.trim() ? (mode === 'shop' ? 'Echar al carrito y cerrar' : 'Guardar y cerrar') : 'Listo'}</button>
      </BottomSheet>

      <ItemSheet item={sheet?.item ?? null} mode={sheet?.mode ?? 'edit'} onClose={() => setSheet(null)} />
      <VoiceSheet kind="market" open={voiceOpen} onClose={() => setVoiceOpen(false)} marketMode={mode} store={store} onAdded={ids => ids[0] && setFresh(ids[0])} />
      <FinishSheet open={finishing} items={items} store={store} onClose={() => setFinishing(false)} onDone={t => { setFinishing(false); setCelebrate(t); setMode('plan'); setCurrentStore(''); setTimeout(() => setCelebrate(null), 3200); celebrateWithInstagram('primer-mercado', '¡Terminaste tu primer mercado! 🎉'); }} />

      {/* Celebración al terminar */}
      <AnimatePresence>
        {celebrate && (
          <motion.div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setCelebrate(null)}>
            <motion.div initial={{ scale: 0.6, rotate: -6 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', damping: 12 }} className="theme-dark bg-gradient-to-b from-[#1D2550] to-[#0B1026] border border-brand-lime/40 rounded-[32px] p-8 text-center mx-6">
              <motion.div initial={{ scale: 0 }} animate={{ scale: [0, 1.3, 1] }} transition={{ delay: 0.15 }} className="w-20 h-20 mx-auto rounded-full bg-brand-lime flex items-center justify-center">
                <Check size={42} className="text-brand-ink" strokeWidth={3} />
              </motion.div>
              <p className="text-white text-xl font-bold mt-4">¡Mercado listo!</p>
              <p className="text-brand-lime text-3xl font-extrabold mt-1">{formatCOP(celebrate.total)}</p>
              {celebrate.store && <p className="text-slate-300 text-xs mt-1 flex items-center justify-center gap-1.5"><StoreBadge name={celebrate.store} size={18} /> en {celebrate.store}</p>}
              <p className="text-slate-300 text-sm mt-2">{celebrate.items.length} productos guardados en tu historial{household ? ' y en el de tu hogar' : ''}.</p>
              {celebrate.missing.length > 0 && <p className="text-slate-400 text-xs mt-1">{celebrate.missing.length} quedaron en la lista para la próxima.</p>}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

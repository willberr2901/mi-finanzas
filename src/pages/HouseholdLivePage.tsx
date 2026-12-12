/**
 * ════════════════════════════════════════════════════════════════════
 * 🏡 HOGAR EN VIVO (diseño V3 "Claro y fluido")
 * ────────────────────────────────────────────────────────────────────
 * Qué hace:
 *   1. Estado del hogar: nombre, "En vivo" cuando está sincronizado,
 *      cuántos celulares están conectados y hace cuánto se actualizó.
 *   2. Las personas del hogar arriba (con su parte del mercado) e Invitar.
 *   3. Tarjeta negra con tres círculos: lista del mercado, plata del mercado
 *      del mes contra el presupuesto y deudas del hogar pagadas este ciclo.
 *   4. Kai resume cómo va la casa.
 *   5. "Lo último en tu hogar": hoja blanca con quién compró qué y cuándo.
 * Si no hay hogar: explica qué es y abre "Crear o unir mi hogar".
 * Dónde se ve: barra de abajo → Hogar, y Menú → MI CASA → Hogar en vivo.
 * Todo se calcula en el celular; lo compartido viaja cifrado.
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { RefreshCw, ShieldCheck, ChevronRight, Plus, Share2 } from 'lucide-react';
import HoloKai from '../components/v2/HoloKai';
import Kai from '../components/assistant/Kai';
import { timeAgo } from '../components/v2/timeAgo';
import { useHousehold, syncNow } from '../services/household/householdSync';
import { useMarket, myName } from '../services/market/marketStore';
import { householdMembers, marketSpentThisMonth } from '../components/v2/householdStats';
import { getActivity, type ActivityEntry } from '../services/notificationService';
import { openHousehold } from '../components/household/HouseholdSheet';
import { useMonthData } from '../services/useMonthData';
import { formatCOP } from '../utils/format';
import { haptic } from '../utils/haptics';


const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('') || '?';

function Ring({ pct, color, size, stroke, children }: { pct: number; color: string; size: number; stroke: number; children?: React.ReactNode }) {
  const r = (size - stroke) / 2 - 2, c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={stroke} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c}
          initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - Math.min(100, Math.max(0, pct)) / 100) }} transition={{ duration: 1.3, ease: [0.2, 0.8, 0.2, 1] }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

const Title = ({ sub, right }: { sub: string; right?: React.ReactNode }) => (
  <div className="flex items-center justify-between min-h-12">
    <div className="min-w-0"><h1 className="v3-head text-[24px] leading-[30px] font-semibold text-white">Hogar en vivo</h1><p className="text-[13px] text-slate-400 truncate">{sub}</p></div>
    {right}
  </div>
);

function useHomeFeed() {
  const read = () => getActivity().filter(a => a.kind === 'hogar').slice(0, 6);
  const [feed, setFeed] = useState<ActivityEntry[]>(read);
  useEffect(() => {
    const on = () => setFeed(read());
    window.addEventListener('mf:alerts-changed', on);
    return () => window.removeEventListener('mf:alerts-changed', on);
  }, []);
  return feed;
}

export default function HouseholdLivePage() {
  const { household, status, lastSync, online } = useHousehold();
  const market = useMarket();
  const month = useMonthData();
  const feed = useHomeFeed();
  const [syncing, setSyncing] = useState(false);
  const me = myName();

  if (!household) {
    return (
      <div>
        <Title sub="Tu casa al día, en tiempo real" />
        <div className="theme-dark v3-hero mt-4 rounded-[28px] p-5 text-center">
          <div className="flex justify-center"><HoloKai size={96} /></div>
          <p className="v3-head mt-2 text-[19px] font-semibold text-[#FFFFFF]">Aún no tienes un hogar</p>
          <p className="mt-1 text-[13.5px] text-[#B8BCC8] leading-snug">Crea tu hogar o únete al de tu pareja o tu familia. Verán en vivo la lista del mercado, quién compró qué y las deudas que compartan.</p>
          <button onClick={() => { haptic('light'); openHousehold(); }} className="mt-4 w-full h-12 rounded-full bg-[#C6F432] text-[#111216] text-[15px] font-semibold active:scale-[0.98] transition-transform">Crear o unir mi hogar</button>
          <p className="mt-3 text-[11.5px] text-[#B8BCC8] flex items-center justify-center gap-1.5"><ShieldCheck size={13} className="text-[#C6F432]" aria-hidden="true" />Se comparte cifrado: el servidor no puede leerlo</p>
        </div>

        {/* Así funciona, en 3 pasos */}
        <section aria-label="Así funciona" className="mt-4 rounded-[26px] bg-surface p-4 shadow-[0_4px_14px_rgba(16,24,40,0.06)]">
          <p className="v3-head text-[16px] font-semibold text-white">Así funciona</p>
          {[
            ['1', 'Crea tu hogar', 'Ponle nombre, por ejemplo "Hogar Bermúdez".', '#C6F432', '#111216'],
            ['2', 'Invita con un QR', 'La otra persona lo escanea con su celular y entra.', '#2F6BFF', '#FFFFFF'],
            ['3', 'Elige qué compartir', 'Mercado y deudas van en vivo. Pagos, préstamos, metas y recordatorios, si tú quieres.', '#8B6CFF', '#FFFFFF'],
          ].map(([n, t, d, bg, fg]) => (
            <div key={n} className="flex items-start gap-3 mt-3">
              <span className="w-9 h-9 rounded-full flex items-center justify-center text-[15px] font-bold shrink-0" style={{ background: bg, color: fg }}>{n}</span>
              <span className="min-w-0"><span className="block text-[14.5px] font-semibold text-white">{t}</span><span className="block text-[12.5px] text-slate-400">{d}</span></span>
            </div>
          ))}
        </section>

        {/* Así se verá */}
        <section aria-label="Así se verá" className="mt-4 rounded-[26px] bg-surface p-4 shadow-[0_4px_14px_rgba(16,24,40,0.06)] opacity-80">
          <p className="text-[11.5px] font-bold tracking-wide text-slate-400">ASÍ SE VERÁ</p>
          <div className="mt-3 flex gap-3">
            {[['Tú', '#C6F432', '#111216'], ['Pareja', '#8B6CFF', '#FFFFFF']].map(([n, bg, fg]) => (
              <span key={n} className="flex flex-col items-center gap-1"><span className="w-12 h-12 rounded-full flex items-center justify-center font-bold" style={{ background: bg, color: fg }}>{n[0]}</span><span className="text-[12px] text-white font-semibold">{n}</span></span>
            ))}
          </div>
          <p className="mt-3 text-[12.5px] text-slate-400">Quién tachó qué del mercado, quién pagó el internet y cuánto llevan para la meta, al momento.</p>
        </section>
      </div>
    );
  }

  const synced = status === 'ok' || status === 'syncing';
  const members = householdMembers(market.items, me);
  const total = market.items.length;
  const checked = market.items.filter(i => i.checked).length;
  const spent = marketSpentThisMonth(market.trips);
  const budget = market.budget || 0;
  const sharedBills = month.bills.filter(b => b.bill.shared);
  const sharedPaid = sharedBills.filter(b => b.paid).length;
  const budgetPct = budget ? (spent / budget) * 100 : 0;

  const shared = [
    { label: 'Mercado', pct: total ? (checked / total) * 100 : 0, color: '#C6F432', value: total ? `${checked}/${total}` : '—', hint: total ? 'en el carrito' : 'lista vacía', to: '/mercado' },
    { label: 'Plata mercado', pct: budgetPct, color: budgetPct >= 90 ? '#FF5A5F' : '#FF8A3D', value: budget ? `${Math.round(budgetPct)}%` : '—', hint: budget ? `${formatCOP(spent)} de ${formatCOP(budget)}` : spent ? `${formatCOP(spent)} este mes` : 'sin presupuesto', to: '/mercado' },
    { label: 'Deudas', pct: sharedBills.length ? (sharedPaid / sharedBills.length) * 100 : 0, color: '#2F6BFF', value: sharedBills.length ? `${sharedPaid}/${sharedBills.length}` : '—', hint: sharedBills.length ? 'pagadas' : 'sin compartir', to: '/pagos' },
  ];

  const pending = total - checked;
  const kaiText = !total
    ? 'La lista del mercado está vacía. Cuando alguien agregue algo, lo verás aquí al instante.'
    : pending === 0 ? '¡Mercado completo! Todo lo de la lista ya está en el carrito.'
      : `Faltan ${pending} ${pending === 1 ? 'cosa' : 'cosas'} del mercado.${budget && budgetPct >= 90 ? ' Ojo: van cerca del presupuesto.' : ''}`;

  const doSync = async () => {
    haptic('light'); setSyncing(true);
    try { await syncNow(); } catch { /* el estado ya muestra el problema */ }
    setSyncing(false);
  };

  const COLORS = ['#C6F432', '#8B6CFF', '#2F6BFF', '#FF8A3D'];
  return (
    <div>
      <Title sub={`${household.name} · ${synced ? `${online > 1 ? `${online} conectados · ` : ''}${lastSync ? `al día ${timeAgo(lastSync)}` : 'sincronizado'}` : status === 'offline' ? 'sin internet: se pone al día solo' : status === 'error' ? 'no se pudo sincronizar' : 'conectando…'}`}
        right={synced
          ? <span className="h-8 px-3 rounded-full bg-[#111216] text-[#C6F432] text-[12px] font-bold flex items-center gap-1.5 shrink-0"><span className="v2-live w-[7px] h-[7px] rounded-full bg-[#C6F432]" aria-hidden="true" />En vivo</span>
          : <button onClick={doSync} disabled={syncing} aria-label="Sincronizar ahora" className="w-11 h-11 rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] flex items-center justify-center text-white shrink-0"><RefreshCw size={18} className={syncing ? 'animate-spin' : ''} /></button>} />

      {/* Personas del hogar */}
      <section aria-label="Quién mueve el mercado" className="mt-4 flex gap-2 overflow-x-auto -mx-1 px-1 pb-1">
        {members.map((m, i) => (
          <div key={m.name} className="w-[104px] shrink-0 rounded-[22px] bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] p-3 flex flex-col items-center gap-1">
            <span className="w-[52px] h-[52px] rounded-full text-[19px] font-bold flex items-center justify-center" style={{ background: COLORS[i % COLORS.length], color: i % COLORS.length === 0 ? '#111216' : '#FFFFFF' }}>{initials(m.name)}</span>
            <span className="text-[13px] font-semibold text-white truncate max-w-full">{m.name === me ? 'Tú' : m.name}</span>
            <span className="-mt-0.5 text-[10.5px] text-slate-400 text-center leading-tight">{Math.round(m.share)} % del mercado</span>
          </div>
        ))}
        <button onClick={() => { haptic('light'); openHousehold(); }} className="w-[104px] shrink-0 rounded-[22px] border-2 border-dashed border-slate-500/50 p-3 flex flex-col items-center gap-1">
          <span className="w-[52px] h-[52px] rounded-full bg-[#C6F432]/15 text-[#5A7A00] [html:not(.light)_&]:text-[#C6F432] flex items-center justify-center"><Plus size={22} /></span>
          <span className="text-[13px] font-semibold text-white">Invitar</span>
          <span className="-mt-1 text-[11px] text-slate-400">con un QR</span>
        </button>
      </section>

      {/* Tres círculos del hogar */}
      <div className="theme-dark v3-hero mt-4 rounded-[26px] px-2.5 py-3.5 flex">
        {shared.map(x => (
          <Link key={x.label} to={x.to} className="flex-1 flex flex-col items-center gap-1.5 active:scale-95 transition-transform">
            <Ring pct={x.pct} color={x.color} size={74} stroke={8}><span className="text-[14px] font-bold text-[#FFFFFF]">{x.value}</span></Ring>
            <span className="text-[12px] font-semibold text-[#FFFFFF] leading-tight">{x.label}</span>
            <span className="text-[10.5px] text-[#A1A6B4] leading-tight truncate max-w-full px-1">{x.hint}</span>
          </Link>
        ))}
      </div>

      {/* Kai resume */}
      <div className="theme-dark mt-3 rounded-[24px] p-3 flex items-center gap-2.5 bg-[#111216] text-[#FFFFFF]">
        <Kai size={44} mood="feliz" still />
        <p className="flex-1 text-[13px] leading-[18px]">{kaiText}</p>
        <Link to="/mercado" aria-label="Ir al mercado" className="w-11 h-11 shrink-0 rounded-full bg-[#C6F432] text-[#111216] flex items-center justify-center"><ChevronRight size={20} /></Link>
      </div>

      {/* Compartir más */}
      <Link to="/hogar-compartir" className="mt-3 rounded-[22px] bg-surface p-3.5 flex items-center gap-3 shadow-[0_4px_14px_rgba(16,24,40,0.06)] active:scale-[0.98] transition-transform">
        <span className="w-11 h-11 rounded-2xl bg-[#111216] text-[#C6F432] flex items-center justify-center shrink-0"><Share2 size={20} /></span>
        <span className="flex-1 min-w-0"><span className="block text-[14.5px] font-semibold text-white">Compartir con mi hogar</span><span className="block text-[12px] text-slate-400 truncate">Pagos, préstamos, metas y recordatorios</span></span>
        <ChevronRight size={18} className="text-slate-400" />
      </Link>

      {/* Lo último */}
      <section aria-label="Lo último en tu hogar" className="mt-4 -mx-4 px-5 pt-5 pb-4 rounded-t-[34px] bg-surface shadow-[0_-10px_30px_rgba(16,24,40,0.06)] min-h-[260px]">
        <p className="v3-head text-[16px] font-semibold text-white">Lo último en tu hogar</p>
        {feed.length ? (
          <ul className="mt-1" aria-live="polite">
            {feed.map(a => (
              <li key={a.id} className="v2-in h-[60px] flex items-center gap-3 border-b border-black/[0.06] [html:not(.light)_&]:border-white/[0.08] last:border-0">
                <span className="w-10 h-10 rounded-full bg-[#111216] text-[#C6F432] font-bold flex items-center justify-center shrink-0 [html:not(.light)_&]:bg-white/10">{initials(a.title)}</span>
                <span className="flex-1 min-w-0"><span className="block text-[14px] font-semibold text-white truncate">{a.title}</span>{a.message && <span className="block text-[12px] text-slate-400 truncate">{a.message}</span>}</span>
                <span className="text-[11.5px] text-slate-400 shrink-0">{timeAgo(a.at)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-[13px] text-slate-400">Todavía no hay movimientos. Cuando alguien compre o agregue algo, lo verás aquí.</p>}
        <button onClick={() => { haptic('light'); openHousehold(); }} className="mt-3 w-full text-center text-[13px] font-semibold text-[#2F6BFF] [html:not(.light)_&]:text-[#C6F432] py-1">Invitar, cambiar nombre o salir del hogar ›</button>
      </section>
    </div>
  );
}

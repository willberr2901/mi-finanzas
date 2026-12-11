/**
 * ════════════════════════════════════════════════════════════════════
 * 🏡 HOGAR EN VIVO (diseño tecnológico V2)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace:
 *   1. Estado del hogar: nombre, "En vivo" cuando está sincronizado,
 *      cuántos celulares están conectados y hace cuánto se actualizó.
 *   2. Quién mueve el mercado: un círculo por persona con su parte de lo
 *      que se agregó y tachó en la lista (sale de la lista compartida).
 *   3. Tres círculos del hogar: lista del mercado, plata del mercado del mes
 *      contra el presupuesto y deudas del hogar pagadas este ciclo.
 *   4. "Lo último en tu hogar": quién compró qué y cuándo.
 *   5. Kai resume cómo va la casa.
 * Si no hay hogar: explica qué es y abre "Crear o unir mi hogar".
 * Dónde se ve: barra de abajo → Hogar, y Menú → MI CASA → Hogar en vivo.
 * Todo se calcula en el celular; lo compartido viaja cifrado.
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { RefreshCw, Users, ShieldCheck, ChevronRight } from 'lucide-react';
import ModuleHeader from '../components/ui/ModuleHeader';
import HoloKai from '../components/v2/HoloKai';
import { timeAgo } from '../components/v2/timeAgo';
import { useHousehold, syncNow } from '../services/household/householdSync';
import { useMarket, myName } from '../services/market/marketStore';
import { householdMembers, marketSpentThisMonth } from '../components/v2/householdStats';
import { getActivity, type ActivityEntry } from '../services/notificationService';
import { openHousehold } from '../components/household/HouseholdSheet';
import { useMonthData } from '../services/useMonthData';
import { formatCOP } from '../utils/format';
import { haptic } from '../utils/haptics';

const MEMBER_COLORS = ['#3FD0FF', '#A47BFF', '#C6F432', '#FFB38A'];

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('') || '?';

function Ring({ pct, color, size, stroke, children }: { pct: number; color: string; size: number; stroke: number; children?: React.ReactNode }) {
  const r = (size - stroke) / 2 - 2, c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeOpacity="0.14" strokeWidth={stroke} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c}
          style={{ filter: `drop-shadow(0 0 5px ${color})` }}
          initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - Math.min(100, Math.max(0, pct)) / 100) }} transition={{ duration: 1.3, ease: [0.2, 0.8, 0.2, 1] }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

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
        <ModuleHeader module="hogar" />
        <div className="theme-dark card3d rounded-[28px] p-5 text-center">
          <div className="flex justify-center"><HoloKai size={96} /></div>
          <p className="mt-2 text-[18px] font-bold text-[#EAF3FF]">Aún no tienes un hogar</p>
          <p className="mt-1 text-[13.5px] text-[#9FB4DC] leading-snug">Crea tu hogar o únete al de tu pareja o tu familia. Verán en vivo la lista del mercado, quién compró qué y las deudas que compartan.</p>
          <button onClick={() => { haptic('light'); openHousehold(); }} className="mt-4 w-full h-12 rounded-full bg-gradient-to-b from-[#E4FF8A] to-[#9BD12A] text-[#071236] text-[15px] font-extrabold shadow-[inset_0_2px_0_rgba(255,255,255,.55),0_5px_0_#4E7A0E] active:translate-y-1 active:shadow-none transition-all">Crear o unir mi hogar</button>
          <p className="mt-3 text-[11.5px] text-[#9FB4DC] flex items-center justify-center gap-1.5"><ShieldCheck size={13} className="text-[#C6F432]" aria-hidden="true" />Se comparte cifrado: el servidor no puede leerlo</p>
        </div>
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
    { label: 'Plata mercado', pct: budgetPct, color: budgetPct >= 90 ? '#FF7A8A' : '#FFB38A', value: budget ? `${Math.round(budgetPct)}%` : '—', hint: budget ? `${formatCOP(spent)} de ${formatCOP(budget)}` : spent ? `${formatCOP(spent)} este mes` : 'sin presupuesto', to: '/mercado' },
    { label: 'Deudas', pct: sharedBills.length ? (sharedPaid / sharedBills.length) * 100 : 0, color: '#3FD0FF', value: sharedBills.length ? `${sharedPaid}/${sharedBills.length}` : '—', hint: sharedBills.length ? 'pagadas' : 'sin compartir', to: '/pagos' },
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

  return (
    <div className="space-y-4">
      <ModuleHeader module="hogar" />

      {/* 1. Estado del hogar */}
      <div className="theme-dark card3d rounded-[24px] p-4 flex items-center gap-3">
        <span className="w-11 h-11 rounded-[14px] bg-gradient-to-br from-[#7FE8FF] to-[#2E7BFF] text-[#071236] flex items-center justify-center shadow-[0_0_16px_rgba(63,208,255,.5)]"><Users size={21} aria-hidden="true" /></span>
        <div className="flex-1 min-w-0">
          <p className="text-[16px] font-bold text-[#EAF3FF] truncate">{household.name}</p>
          <p className="text-[12px] text-[#9FB4DC] truncate">
            {synced ? `${online > 1 ? `${online} celulares conectados · ` : ''}${lastSync ? `al día ${timeAgo(lastSync)}` : 'sincronizado'}` : status === 'offline' ? 'Sin internet: se pondrá al día solo' : status === 'error' ? 'No se pudo sincronizar' : 'Conectando…'}
          </p>
        </div>
        {synced
          ? <span className="h-7 px-2.5 rounded-full bg-[#C6F432]/15 text-[#C6F432] text-[11px] font-extrabold flex items-center gap-1.5"><span className="v2-live w-1.5 h-1.5 rounded-full bg-[#C6F432]" aria-hidden="true" />En vivo</span>
          : <button onClick={doSync} disabled={syncing} aria-label="Sincronizar ahora" className="w-10 h-10 rounded-full bg-white/[0.08] ring-1 ring-white/15 flex items-center justify-center text-[#7FE8FF]"><RefreshCw size={17} className={syncing ? 'animate-spin' : ''} /></button>}
      </div>

      {/* 2. Quién mueve el mercado */}
      <section aria-label="Quién mueve el mercado" className="theme-dark card3d rounded-[24px] p-4">
        <p className="text-[14px] font-bold text-[#EAF3FF]">Quién mueve el mercado</p>
        <p className="text-[11.5px] text-[#9FB4DC]">Lo que cada uno agregó y tachó de la lista</p>
        <div className={`mt-3 grid gap-3 ${members.length > 2 ? 'grid-cols-4' : 'grid-cols-2'}`}>
          {members.map((m, i) => (
            <div key={m.name} className="flex flex-col items-center gap-1.5 min-w-0">
              <Ring pct={m.share} color={MEMBER_COLORS[i]} size={members.length > 2 ? 72 : 104} stroke={members.length > 2 ? 7 : 9}>
                <span className={`${members.length > 2 ? 'w-10 h-10 text-[13px]' : 'w-14 h-14 text-[18px]'} rounded-full flex items-center justify-center font-extrabold text-[#071236]`} style={{ background: `linear-gradient(135deg, #F4F9FF, ${MEMBER_COLORS[i]})` }}>{initials(m.name)}</span>
              </Ring>
              <span className="text-[12.5px] font-bold text-[#EAF3FF] truncate max-w-full">{m.name === me ? `${m.name} (tú)` : m.name}</span>
              <span className="text-[11px] text-[#9FB4DC] -mt-1">{Math.round(m.share)}%</span>
            </div>
          ))}
        </div>
        {members.length < 2 && <p className="mt-2 text-[11.5px] text-[#9FB4DC]">Cuando alguien más del hogar agregue o tache algo, aparecerá aquí.</p>}
      </section>

      {/* 3. Círculos del hogar */}
      <div className="grid grid-cols-3 gap-2.5">
        {shared.map(x => (
          <Link key={x.label} to={x.to} className="theme-dark card3d card3d-tap rounded-[20px] p-2.5 flex flex-col items-center text-center">
            <Ring pct={x.pct} color={x.color} size={66} stroke={7}><span className="text-[12.5px] font-extrabold text-[#EAF3FF]">{x.value}</span></Ring>
            <span className="mt-1.5 text-[12px] font-bold text-[#EAF3FF] leading-tight">{x.label}</span>
            <span className="text-[10.5px] text-[#9FB4DC] leading-tight truncate max-w-full">{x.hint}</span>
          </Link>
        ))}
      </div>

      {/* 4. Lo último */}
      <section aria-label="Lo último en tu hogar" className="theme-dark card3d rounded-[24px] p-4">
        <p className="text-[14px] font-bold text-[#EAF3FF]">Lo último en tu hogar</p>
        {feed.length ? (
          <ul className="mt-2 divide-y divide-white/[0.07]" aria-live="polite">
            {feed.map(a => (
              <li key={a.id} className="v2-in py-2 flex items-start gap-2.5">
                <span className="mt-1.5 w-2 h-2 rounded-full bg-[#3FD0FF] shadow-[0_0_8px_#3FD0FF] shrink-0" aria-hidden="true" />
                <span className="flex-1 min-w-0">
                  <span className="block text-[13px] font-semibold text-[#EAF3FF] leading-snug">{a.title}</span>
                  {a.message && <span className="block text-[11.5px] text-[#9FB4DC] truncate">{a.message}</span>}
                </span>
                <span className="text-[11px] text-[#7F93BF] shrink-0">{timeAgo(a.at)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="mt-1.5 text-[12.5px] text-[#9FB4DC]">Todavía no hay movimientos. Cuando alguien compre o agregue algo, lo verás aquí.</p>}
      </section>

      {/* 5. Kai resume */}
      <div className="theme-dark card3d rounded-[22px] p-3 flex items-center gap-3">
        <HoloKai size={52} />
        <p className="flex-1 text-[13px] font-semibold text-[#EAF3FF] leading-snug">{kaiText}</p>
        <Link to="/mercado" aria-label="Ir al mercado" className="w-9 h-9 rounded-full bg-white/[0.08] flex items-center justify-center text-[#7FE8FF]"><ChevronRight size={18} /></Link>
      </div>

      <button onClick={() => { haptic('light'); openHousehold(); }} className="w-full text-center text-[12.5px] font-bold text-[#7FE8FF] py-1">Invitar, cambiar nombre o salir del hogar ›</button>
    </div>
  );
}

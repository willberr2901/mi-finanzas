/**
 * ════════════════════════════════════════════════════════════════════
 * 🤝 COMPARTIR CON MI HOGAR (V3 ronda 2)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace:
 *   1. Interruptores: qué compartes (pagos fijos, préstamos, metas, recordatorios).
 *      Mercado y deudas compartidas ya van en vivo.
 *   2. "Lo que comparte <nombre>": lo que te mostró la otra persona, por tipo.
 * Reglas: cada quien es dueño de lo suyo. Lo del otro se ve aparte, solo para
 * mirar; nunca se mezcla ni borra nada de tu celular. Apagar un tipo solo lo
 * quita de la vista del otro. Viaja cifrado como el mercado.
 * ════════════════════════════════════════════════════════════════════
 */
import { CalendarClock, HandCoins, Target, AlarmClock, ShoppingCart, ShieldCheck, Radio } from 'lucide-react';
import { Link } from 'react-router-dom';
import ModuleHeader from '../components/ui/ModuleHeader';
import Kai from '../components/assistant/Kai';
import { useHousehold } from '../services/household/householdSync';
import { openHousehold } from '../components/household/HouseholdSheet';
import { useShared, setShareKind, type ShareKind, type SharedPago, type SharedPrestamo, type SharedMeta, type SharedRecordatorio, type SharedItem } from '../services/household/sharedSync';
import { formatCOP } from '../utils/format';
import { haptic } from '../utils/haptics';

const KINDS: { k: ShareKind; label: string; sub: string; icon: typeof Target; color: string }[] = [
  { k: 'pagos', label: 'Pagos fijos', sub: 'Arriendo, servicios, tarjetas', icon: CalendarClock, color: '#2F6BFF' },
  { k: 'prestamos', label: 'Préstamos', sub: 'Lo que debes y te deben', icon: HandCoins, color: '#FF8A3D' },
  { k: 'metas', label: 'Metas', sub: 'Tus ahorros y cuánto llevas', icon: Target, color: '#8B6CFF' },
  { k: 'recordatorios', label: 'Recordatorios', sub: 'Lo que te toca cada día', icon: AlarmClock, color: '#FF5A5F' },
];

function Toggle({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={onChange}
      className={`w-[50px] h-[30px] rounded-full p-[3px] transition-colors shrink-0 ${on ? 'bg-[#C6F432]' : 'bg-black/15 [html:not(.light)_&]:bg-white/15'}`}>
      <span className={`block w-6 h-6 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
    </button>
  );
}

const Row = ({ title, sub, right }: { title: string; sub: string; right?: string }) => (
  <li className="flex items-center gap-3 py-2.5 border-b border-black/[0.06] [html:not(.light)_&]:border-white/[0.08] last:border-0">
    <span className="flex-1 min-w-0"><span className="block text-[14px] font-semibold text-white truncate">{title}</span><span className="block text-[12px] text-slate-400 truncate">{sub}</span></span>
    {right && <span className="text-[13.5px] font-bold text-white shrink-0">{right}</span>}
  </li>
);

export default function SharedHomePage() {
  const { household } = useHousehold();
  const { kinds, from } = useShared();

  if (!household) {
    return (
      <div>
        <ModuleHeader module="hogarCompartir" />
        <div className="theme-dark mt-4 rounded-[28px] bg-[#111216] p-5 text-center">
          <div className="flex justify-center"><Kai size={84} mood="pensando" /></div>
          <p className="v3-head mt-2 text-[18px] font-semibold text-[#FFFFFF]">Primero crea o únete a tu hogar</p>
          <p className="mt-1 text-[13px] text-[#B8BCC8]">Cuando estén en el mismo hogar, cada uno elige qué le muestra al otro.</p>
          <button onClick={() => { haptic('light'); openHousehold(); }} className="mt-4 w-full h-12 rounded-full bg-[#C6F432] text-[#111216] text-[15px] font-semibold">Crear o unir mi hogar</button>
        </div>
      </div>
    );
  }

  const pagos = from<SharedPago>('pagos'), prest = from<SharedPrestamo>('prestamos'), metas = from<SharedMeta>('metas'), recs = from<SharedRecordatorio>('recordatorios');
  const people = [...new Set([...pagos, ...prest, ...metas, ...recs].map(i => i.by))];
  const byWho = <T,>(list: SharedItem<T>[], who: string) => list.filter(i => i.by === who);
  const sharing = KINDS.filter(x => kinds[x.k]).length;

  return (
    <div>
      <ModuleHeader module="hogarCompartir" />

      {/* Ya en vivo */}
      <div className="theme-dark mt-4 rounded-[28px] bg-[#000] border border-[#262A35] p-4">
        <div className="flex items-center gap-3">
          <span className="relative w-[60px] h-[60px] shrink-0" aria-hidden="true">
            <svg width="60" height="60" viewBox="0 0 60 60" className="-rotate-90"><circle cx="30" cy="30" r="26" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="6" /><circle cx="30" cy="30" r="26" fill="none" stroke="#C6F432" strokeWidth="6" strokeLinecap="round" strokeDasharray={163.4} strokeDashoffset={163.4 * (1 - sharing / KINDS.length)} /></svg>
            <span className="absolute inset-0 flex items-center justify-center v3-head text-[15px] font-semibold text-[#FFFFFF]">{sharing}/{KINDS.length}</span>
          </span>
          <span className="min-w-0"><span className="block v3-head text-[18px] font-semibold text-[#FFFFFF] leading-tight">Compartes {sharing} de {KINDS.length}</span><span className="block text-[12px] text-[#B8BCC8]">Viaja cifrado · nada se mezcla ni se borra</span></span>
        </div>
        <p className="mt-4 text-[11.5px] font-bold tracking-wide text-[#C6F432] flex items-center gap-1.5"><Radio size={13} aria-hidden="true" />YA EN VIVO EN {household.name.toUpperCase()}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Link to="/mercado" className="rounded-2xl bg-white/[0.07] p-3 flex items-center gap-2"><ShoppingCart size={18} className="text-[#C6F432]" /><span className="text-[13.5px] font-semibold text-[#FFFFFF]">Mercado</span></Link>
          <Link to="/pagos" className="rounded-2xl bg-white/[0.07] p-3 flex items-center gap-2"><HandCoins size={18} className="text-[#C6F432]" /><span className="text-[13.5px] font-semibold text-[#FFFFFF]">Deudas del hogar</span></Link>
        </div>
      </div>

      {/* Qué comparto */}
      <section className="mt-4 rounded-[26px] bg-surface p-4 shadow-[0_4px_14px_rgba(16,24,40,0.06)]">
        <p className="v3-head text-[16px] font-semibold text-white">Lo que yo comparto</p>
        <p className="text-[12.5px] text-slate-400">Apágalo cuando quieras: solo se quita de la vista del otro, a ti no se te borra nada.</p>
        <ul className="mt-2">
          {KINDS.map(({ k, label, sub, icon: Icon, color }) => (
            <li key={k} className="flex items-center gap-3 py-2.5">
              <span className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0" style={{ background: `${color}22`, color }}><Icon size={20} /></span>
              <span className="flex-1 min-w-0"><span className="block text-[14.5px] font-semibold text-white">{label}</span><span className="block text-[12px] text-slate-400 truncate">{kinds[k] ? 'Compartiendo en vivo' : sub}</span></span>
              <Toggle on={kinds[k]} label={`Compartir ${label}`} onChange={() => { haptic('light'); setShareKind(k, !kinds[k]); }} />
            </li>
          ))}
        </ul>
      </section>

      {/* Lo que me comparten */}
      {people.length ? people.map(who => (
        <section key={who} className="mt-4 rounded-[26px] bg-surface p-4 shadow-[0_4px_14px_rgba(16,24,40,0.06)]">
          <p className="v3-head text-[16px] font-semibold text-white">Lo que comparte {who}</p>
          <p className="text-[12px] text-slate-400">Solo para ver. No se mezcla con lo tuyo.</p>
          {byWho(pagos, who).length > 0 && <><p className="mt-3 text-[11.5px] font-bold tracking-wide text-slate-400">PAGOS FIJOS</p><ul>{byWho(pagos, who).map(({ key, data: d }) => <Row key={key} title={d.name} sub={`Vence el día ${d.dueDay}`} right={formatCOP(d.amount)} />)}</ul></>}
          {byWho(prest, who).length > 0 && <><p className="mt-3 text-[11.5px] font-bold tracking-wide text-slate-400">PRÉSTAMOS</p><ul>{byWho(prest, who).map(({ key, data: d }) => <Row key={key} title={`${d.dir === 'debo' ? 'Le debe a' : 'Le debe'} ${d.person}`} sub={d.reason || (d.due ? `Para el ${d.due}` : 'Sin fecha')} right={formatCOP(d.left)} />)}</ul></>}
          {byWho(metas, who).length > 0 && <><p className="mt-3 text-[11.5px] font-bold tracking-wide text-slate-400">METAS</p><ul>{byWho(metas, who).map(({ key, data: d }) => <Row key={key} title={d.name} sub={`${d.target ? Math.round((d.current / d.target) * 100) : 0} % de ${formatCOP(d.target)}`} right={formatCOP(d.current)} />)}</ul></>}
          {byWho(recs, who).length > 0 && <><p className="mt-3 text-[11.5px] font-bold tracking-wide text-slate-400">RECORDATORIOS</p><ul>{byWho(recs, who).map(({ key, data: d }) => <Row key={key} title={`${d.emoji} ${d.title}`} sub={`${d.date}${d.time ? ` · ${d.time}` : ''}`} />)}</ul></>}
        </section>
      )) : (
        <div className="mt-4 rounded-[26px] bg-surface p-4 flex items-center gap-3">
          <Kai size={52} mood="calma" />
          <p className="text-[13px] text-slate-400">Cuando alguien de tu hogar active lo que comparte, lo verás aquí.</p>
        </div>
      )}

      <p className="mt-4 mb-2 text-[11.5px] text-slate-400 flex items-center justify-center gap-1.5"><ShieldCheck size={13} className="text-[#C6F432]" aria-hidden="true" />Viaja cifrado: el servidor no puede leerlo</p>
    </div>
  );
}

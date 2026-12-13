/**
 * ════════════════════════════════════════════════════════════════════
 * 📊 PANTALLA REPORTES (solo administradora)
 * ────────────────────────────────────────────────────────────────────
 * Pestañas: Uso de la app · Opiniones (components/feedback/FeedbackReport.tsx).
 * Qué hace: muestra cuántas personas abrieron, instalaron y usan la app,
 *           desde qué tipo de celular, y cuántas llegaron por tu enlace.
 *           Son SOLO sumas anónimas: no hay nombres ni datos de nadie.
 * Cómo se entra: Ajustes → Acerca de → toca 7 veces la versión, o /reportes.
 *           Pide la clave de administradora una vez. NO aparece en el menú (es secreto).
 * Datos: services/statsService.ts → función stats_report del servidor.
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { BarChart3, KeyRound, RefreshCw, Link2, LogOut, Info, Pencil, MessageSquare, ShoppingCart, Wallet, Users, Lock } from 'lucide-react';
import FeedbackReport from '../components/feedback/FeedbackReport';
import ModuleHeader from '../components/ui/ModuleHeader';
import { adminKey, fetchReport, forgetAdmin, myRefCode, LEGACY_REF, type StatsReport } from '../services/statsService';
import { notify } from '../services/notificationService';
import { usageCounts, fmtAvg } from '../services/usageReport';

const NAMES_KEY = 'mf_ref_names';
const readNames = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(NAMES_KEY) || '{}'); } catch { return {}; } };
const PLATFORM: Record<string, string> = { android: 'Android', ios: 'iPhone', desktop: 'Computador', otro: 'Otro' };
const num = (n: number) => n.toLocaleString('es-CO');

export default function ReportsPage() {
  const [key, setKey] = useState(adminKey() || '');
  const [data, setData] = useState<StatsReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetchedAt, setFetchedAt] = useState(0);
  const [error, setError] = useState('');
  const [names, setNames] = useState(readNames);
  const [hover, setHover] = useState<number | null>(null);
  const [tab, setTab] = useState<'uso' | 'opiniones'>('uso');
  const [period, setPeriod] = useState<7 | 30 | 0>(30);
  const [allRefs, setAllRefs] = useState(false);
  const mine = myRefCode();

  const load = async (k = key) => {
    if (!k.trim()) return;
    setLoading(true); setError('');
    try { setData(await fetchReport(k.trim())); setFetchedAt(Date.now()); }
    catch (e) { setError((e as Error).message === 'Clave incorrecta' ? 'Clave incorrecta' : 'No hay conexión con el servidor. Inténtalo de nuevo.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { if (adminKey()) load(adminKey()!); }, []);

  // ═══ SECCIÓN: Cálculos del reporte ═══
  const view = useMemo(() => {
    if (!data) return null;
    const days: { day: string; app: number; web: number }[] = [];
    const end = new Date(data.today + 'T12:00:00');
    const first = data.daily.reduce((m, r) => (r.day < m ? r.day : m), data.today);
    const span = Math.min(180, Math.max(30, Math.round((end.getTime() - new Date(first + 'T12:00:00').getTime()) / 86400000) + 1));
    for (let i = span - 1; i >= 0; i--) {
      const d = new Date(end); d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const rows = data.daily.filter(r => r.day === iso && r.kind === 'active');
      days.push({ day: iso, app: rows.filter(r => r.mode === 'app').reduce((s, r) => s + r.n, 0), web: rows.filter(r => r.mode === 'web').reduce((s, r) => s + r.n, 0) });
    }
    const total = (d: { app: number; web: number }) => d.app + d.web;
    const today = days[days.length - 1];
    const last7 = days.slice(-7).reduce((s, d) => s + total(d), 0) / 7;
    const max = Math.max(1, ...days.map(total));
    const plat = (kind: string) => Object.entries(PLATFORM).map(([k, label]) => ({ label, n: data.byPlatform.filter(p => p.kind === kind && p.platform === k).reduce((s, p) => s + p.n, 0) })).filter(p => p.n > 0);
    const refs = new Map<string, { opens: number; installs: number }>();
    for (const r of data.byRef) { const cur = refs.get(r.ref) ?? { opens: 0, installs: 0 }; if (r.kind === 'first_open') cur.opens += r.n; else cur.installs += r.n; refs.set(r.ref, cur); }
    // Quienes abrieron sin ningún código: llegaron por el enlace general (el que se compartía antes, sin ?r=).
    const withRef = (kind: string) => data.byRef.filter(r => r.kind === kind).reduce((s, r) => s + r.n, 0);
    const general = { ref: '', opens: Math.max(0, (data.totals.first_open ?? 0) - withRef('first_open')), installs: Math.max(0, (data.totals.install ?? 0) - withRef('install')) };
    const order = (r: string) => r === mine ? 0 : r === LEGACY_REF ? 1 : r === '' ? 2 : 3;
    const refList = [...[...refs].map(([ref, v]) => ({ ref, ...v })), ...(general.opens || general.installs ? [general] : [])]
      .sort((a, b) => order(a.ref) - order(b.ref) || b.opens - a.opens);
    return { days, today, last7, max, total, platOpens: plat('first_open'), refList };
  }, [data, mine]);

  const rename = (ref: string) => {
    const n = window.prompt('¿De quién es este enlace? (solo se guarda en tu celular)', names[ref] || '');
    if (n === null) return;
    const next = { ...names, [ref]: n.trim().slice(0, 30) };
    setNames(next); try { localStorage.setItem(NAMES_KEY, JSON.stringify(next)); } catch { /* sin almacenamiento */ }
  };

  // ═══ SECCIÓN: Pantalla de clave ═══
  if (!data) return (
    <div className="pb-24">
      <ModuleHeader module="reportes" />
      <div className="theme-dark rounded-[28px] p-6 bg-[#111216] ring-1 text-center">
        <span className="w-16 h-16 mx-auto rounded-3xl bg-brand-lime flex items-center justify-center"><KeyRound size={30} className="text-brand-ink" /></span>
        <p className="text-white text-lg font-extrabold mt-4">Solo para la administradora</p>
        <p className="text-slate-300 text-sm mt-1">Escribe tu clave de administradora para ver cuántas personas usan la app.</p>
        <input value={key} onChange={e => setKey(e.target.value)} onKeyDown={e => e.key === 'Enter' && load()} type="password" autoComplete="off" aria-label="Clave de administradora" placeholder="MF-…"
          className="mt-4 w-full h-12 px-4 rounded-2xl bg-white/[0.07] border border-white/10 text-white outline-none focus:border-brand-lime text-center tracking-wider" />
        {error && <p className="text-rose-300 text-xs mt-2 font-semibold">{error}</p>}
        <button onClick={() => load()} disabled={loading || !key.trim()} className="mt-3 w-full h-12 rounded-2xl bg-brand-lime text-brand-ink font-extrabold disabled:opacity-40">{loading ? 'Revisando…' : 'Ver reportes'}</button>
      </div>
    </div>
  );

  const v = view!;
  const T = data.totals;
  const days = period ? v.days.slice(-period) : v.days;
  const maxD = Math.max(1, ...days.map(v.total));
  const selI = hover !== null && hover < days.length ? hover : days.length - 1;
  const sel = days[selI];
  const opens = T.first_open ?? 0, installs = T.install ?? 0, todayN = v.total(v.today);
  // Línea de la gráfica
  const W = 320, GH = 116;
  const pts = days.map((d, i) => [days.length > 1 ? (i * W) / (days.length - 1) : W / 2, GH - (v.total(d) / maxD) * (GH - 12)] as const);
  const line = pts.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(' ');
  const area = `${line} L${W} ${GH} L0 ${GH} Z`;
  const pct = (n: number) => (opens ? Math.round((n / opens) * 100) : 0);
  const funnel = [
    { label: 'Abrieron la app', n: opens, p: 100, bg: '#C6F432', fg: '#111216' },
    { label: 'La instalaron', n: installs, p: pct(installs), bg: '#2F6BFF', fg: '#FFFFFF' },
    { label: 'Activas hoy', n: todayN, p: pct(todayN), bg: '#FF8A3D', fg: '#111216' },
  ];
  const uc = usageCounts(data, v.days.map(d => d.day), period);
  const RCOL = ['#C6F432', '#2F6BFF', '#8B6CFF', '#FF8A3D', '#FF6FA3', '#22D3EE'];
  const refs = [...v.refList].sort((x, y) => y.opens - x.opens);
  const topOpens = Math.max(1, ...refs.map(r => r.opens));
  const refName = (r: string) => r === mine ? 'Tu enlace' : r === LEGACY_REF ? 'Ya la usaban' : r === '' ? 'Enlace general' : names[r] || `Enlace ${r}`;
  const PCOL: Record<string, string> = { Android: '#2F6BFF', Computador: '#FF8A3D', iPhone: '#8B6CFF', Otro: '#9CA3AF' };
  const platTotal = Math.max(1, v.platOpens.reduce((x, q) => x + q.n, 0));
  const card = 'rounded-[24px] bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)]';
  const fmtDay = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' }).replace('.', '');

  // ═══ SECCIÓN: Reporte ═══
  return (
    <div className="pb-24">
      <ModuleHeader module="reportes" right={<button onClick={() => load()} aria-label="Actualizar" className="w-11 h-11 rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] flex items-center justify-center text-white"><RefreshCw size={18} className={loading ? 'animate-spin' : ''} /></button>} />
      <p className="-mt-1 mb-2 text-[12px] text-slate-400 flex items-center gap-1.5"><span className="w-[7px] h-[7px] rounded-full bg-[#22C55E]" />{loading ? 'Actualizando…' : `En vivo · al día ${fetchedAt ? new Date(fetchedAt).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' }) : ''}`}</p>

      {/* Pestañas: Uso de la app · Opiniones */}
      <div className="grid grid-cols-2 gap-2 mb-3" role="tablist">
        {([['uso', 'Uso de la app', BarChart3, '#C6F432', '#111216'], ['opiniones', 'Opiniones', MessageSquare, '#8B6CFF', '#FFFFFF']] as const).map(([id, label, Icon, bg, fg]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`h-[46px] rounded-full text-[14px] font-bold flex items-center justify-center gap-2 ${tab === id ? '' : 'bg-surface text-white shadow-[0_4px_14px_rgba(16,24,40,0.06)]'}`}
            style={tab === id ? { background: bg, color: fg } : undefined}><Icon size={17} />{label}</button>
        ))}
      </div>

      {tab === 'opiniones' ? <FeedbackReport adminKey={adminKey() || key} /> : <>

      {/* Tarjeta negra: total, periodo y línea de activas por día */}
      <section className="theme-dark rounded-[28px] bg-[#111216] p-4 text-[#FFFFFF]">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[12px] text-[#B8BCC8]">Personas que la abrieron</p>
            <motion.p key={opens} initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="v3-head text-[40px] leading-[46px] font-bold">{num(opens)}</motion.p>
            <p className="text-[12px] font-semibold text-[#C6F432]">{num(installs)} la instalaron</p>
          </div>
          <div className="flex gap-1 rounded-full bg-[#FFFFFF]/[0.08] p-[3px] shrink-0" role="group" aria-label="Periodo">
            {([[7, '7 d'], [30, '30 d'], [0, 'Todo']] as const).map(([pv, l]) => (
              <button key={l} onClick={() => { setPeriod(pv); setHover(null); }} aria-pressed={period === pv}
                className={`h-7 px-2.5 rounded-full text-[11.5px] font-bold ${period === pv ? 'bg-[#C6F432] text-[#111216]' : 'text-[#FFFFFF]'}`}>{l}</button>
            ))}
          </div>
        </div>
        <p className="mt-3 text-[12px] text-[#D1D5DB] h-4 truncate">{fmtDay(sel.day)}: <b className="text-[#FFFFFF]">{v.total(sel)}</b> {v.total(sel) === 1 ? 'persona activa' : 'personas activas'} <span className="text-[#8B90A0]">({sel.app} con la app · {sel.web} en el navegador)</span></p>
        <div className="relative mt-2" onMouseLeave={() => setHover(null)}>
          <svg viewBox={`0 0 ${W} ${GH}`} className="w-full h-[116px]" preserveAspectRatio="none" role="img" aria-label="Gráfica de personas activas por día">
            <defs><linearGradient id="rp-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#C6F432" stopOpacity=".45" /><stop offset="1" stopColor="#C6F432" stopOpacity="0" /></linearGradient></defs>
            <motion.path key={`a${period}`} d={area} fill="url(#rp-area)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }} />
            <motion.path key={`l${period}`} d={line} fill="none" stroke="#C6F432" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9 }} />
            <line x1={pts[selI][0]} y1="0" x2={pts[selI][0]} y2={GH} stroke="#FFFFFF44" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
          </svg>
          <span aria-hidden="true" className="absolute w-3 h-3 -ml-1.5 -mt-1.5 rounded-full bg-[#C6F432] ring-2 ring-[#111216]" style={{ left: `${(pts[selI][0] / W) * 100}%`, top: `${(pts[selI][1] / GH) * 116}px` }} />
          <div className="absolute inset-0 flex">
            {days.map((d, i) => <button key={d.day} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onClick={() => setHover(i)} aria-label={`${fmtDay(d.day)}: ${v.total(d)} personas`} className="flex-1 h-full" />)}
          </div>
        </div>
        <div className="flex justify-between text-[10.5px] text-[#8B90A0] mt-1"><span>{period ? `hace ${period} días` : fmtDay(days[0].day)}</span><span>hoy</span></div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {[['Hoy', num(todayN)], ['Promedio', `${v.last7.toFixed(1).replace('.', ',')} al día`], ['Hogares', num(data.households)]].map(([l, val]) => (
            <div key={l} className="rounded-[14px] bg-[#FFFFFF]/[0.07] px-2.5 py-2"><p className="text-[10.5px] text-[#B8BCC8]">{l}</p><p className="text-[14px] font-bold truncate">{val}</p></div>
          ))}
        </div>
      </section>

      {/* Embudo */}
      <section className={`mt-3 p-4 ${card}`}>
        <p className="v3-head text-[16px] font-semibold text-white">De abrirla a usarla</p>
        <p className="text-[12px] text-slate-400">Cuántas siguen en cada paso</p>
        {funnel.map((f, i) => (
          <div key={f.label} className="mt-2.5 flex items-center gap-2.5">
            <div className="flex-1 h-[38px] rounded-full bg-black/[0.05] [html:not(.light)_&]:bg-white/[0.07] overflow-hidden">
              <motion.div className="h-full rounded-full flex items-center justify-between px-3 text-[12.5px] font-bold whitespace-nowrap" style={{ background: f.bg, color: f.fg }}
                initial={{ width: 0 }} animate={{ width: `${Math.max(f.p, 38)}%` }} transition={{ delay: i * 0.12, duration: 0.7 }}>
                <span className="truncate">{f.label}</span><span className="ml-2">{num(f.n)}</span>
              </motion.div>
            </div>
            <span className="w-10 text-right text-[12px] font-bold text-slate-400">{f.p} %</span>
          </div>
        ))}
      </section>

      {/* ¿Qué hacen en la app? Conteo de productos y gastos (solo cuántas veces) */}
      <section className={`mt-3 p-4 ${card}`}>
        <div className="flex items-baseline justify-between gap-2">
          <p className="v3-head text-[16px] font-semibold text-white">¿Qué hacen en la app?</p>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#C6F432]/25 text-[#3F5A00] [html:not(.light)_&]:text-[#C6F432] font-bold">Nuevo</span>
        </div>
        {uc.hasData && <p className="text-[12px] text-slate-400">{period ? `Últimos ${period} días` : 'Desde que se empezó a contar'} · sigue el botón 7 d / 30 d / Todo</p>}
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {([['Productos al mercado', ShoppingCart, '#C6F432', '#111216', uc.items, uc.itemsPerDay, uc.items7, 'rgba(17,18,22,0.25)'], ['Gastos anotados', Wallet, '#2F6BFF', '#FFFFFF', uc.gastos, uc.gastosPerDay, uc.gastos7, 'rgba(255,255,255,0.45)']] as const).map(([label, Icon, bg, fg, n, perDay, bars, barCol]) => {
            const m = Math.max(1, ...bars);
            return (
              <div key={label} className={`min-w-0 rounded-[20px] p-3 ${uc.hasData ? '' : 'opacity-55'}`} style={{ background: bg, color: fg }}>
                <p className="flex items-center gap-1.5 text-[12px] font-bold leading-tight"><span className="w-[26px] h-[26px] shrink-0 rounded-full flex items-center justify-center" style={{ background: fg === '#FFFFFF' ? 'rgba(255,255,255,0.15)' : 'rgba(17,18,22,0.08)' }}><Icon size={14} /></span>{label}</p>
                <p className="v3-head mt-1.5 text-[30px] leading-[34px] font-bold">{uc.hasData ? num(n) : '—'}</p>
                {uc.hasData && <>
                  <p className="text-[11.5px] font-semibold opacity-85">{fmtAvg(perDay)} al día</p>
                  <div className="mt-2.5 h-[46px] flex items-end gap-1" aria-label={`Últimos 7 días: ${bars.join(', ')}`}>
                    {bars.map((b, i) => <motion.span key={i} className="flex-1 rounded-[4px]" style={{ background: i === bars.length - 1 ? '#111216' : barCol }}
                      initial={{ height: 4 }} animate={{ height: Math.max(4, (b / m) * 46) }} transition={{ delay: i * 0.05, duration: 0.5 }} />)}
                  </div>
                  <div className="flex justify-between text-[10px] opacity-70 mt-0.5"><span>hace 7 días</span><span>hoy</span></div>
                </>}
              </div>
            );
          })}
        </div>
        {uc.hasData ? <>
          <div className="mt-2.5 rounded-[16px] bg-black/[0.04] [html:not(.light)_&]:bg-white/[0.06] px-3 py-2.5 flex items-center gap-2.5">
            <span className="w-8 h-8 shrink-0 rounded-full bg-[#8B6CFF] text-[#FFFFFF] flex items-center justify-center"><Users size={16} /></span>
            <p className="text-[12.5px] leading-snug text-white">Cada persona activa anota en promedio <b>{fmtAvg(uc.itemsPerActive)} {uc.itemsPerActive === 1 ? 'producto' : 'productos'}</b> y <b>{fmtAvg(uc.gastosPerActive)} {uc.gastosPerActive === 1 ? 'gasto' : 'gastos'}</b> al día.</p>
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-400"><Lock size={12} />Solo cuántas veces. Nunca qué compran ni cuánto dinero.</p>
        </> : (
          <p className="mt-2.5 rounded-[16px] bg-black/[0.04] [html:not(.light)_&]:bg-white/[0.06] px-3 py-2.5 text-[12.5px] leading-snug text-white">
            {data.today < '2026-12-15' ? <>🗓️ Los primeros conteos llegan desde el <b>14 de diciembre</b>. Cada celular manda los del día al día siguiente.</> : 'Todavía no hay conteos. Cada celular manda los del día al día siguiente.'}
          </p>
        )}
      </section>

      {/* Enlaces: ranking */}
      <section className={`mt-3 p-4 ${card}`}>
        <div className="flex items-baseline justify-between gap-2">
          <p className="v3-head text-[16px] font-semibold text-white flex items-center gap-1.5"><Link2 size={16} />¿Por qué enlace llegaron?</p>
          {refs.length > 4 && <button onClick={() => setAllRefs(x => !x)} className="text-[12px] font-bold text-[#2F6BFF] [html:not(.light)_&]:text-[#C6F432] shrink-0">{allRefs ? 'Ver menos' : `Ver los ${refs.length}`}</button>}
        </div>
        <p className="text-[11.5px] text-slate-400 mt-0.5">Tu código es <b className="text-white">{mine}</b>. "Ya la usaban" son quienes tenían la app antes de los códigos.</p>
        {refs.length === 0 ? <p className="text-sm text-slate-400 mt-3">Aún nadie ha llegado por un enlace compartido.</p> : (
          <ul className="mt-1">
            {(allRefs ? refs : refs.slice(0, 4)).map((r, i) => {
              const col = RCOL[i % RCOL.length];
              return (
                <li key={r.ref} className="mt-2.5 flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-full text-[12px] font-extrabold flex items-center justify-center shrink-0" style={{ background: col, color: col === '#C6F432' || col === '#FF8A3D' || col === '#22D3EE' ? '#111216' : '#FFFFFF' }}>{i + 1}</span>
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center justify-between gap-2 text-[13px] font-bold text-white">
                      <span className="min-w-0 truncate flex items-center gap-1.5">{refName(r.ref)}
                        {r.ref === mine && <span className="text-[10px] px-1.5 py-[1px] rounded-full bg-[#2F6BFF]/15 text-[#2F6BFF] [html:not(.light)_&]:text-[#8FB0FF]">tuyo</span>}
                        {r.ref !== mine && r.ref !== LEGACY_REF && r.ref !== '' && <button onClick={() => rename(r.ref)} aria-label="Ponerle nombre" className="text-slate-400"><Pencil size={12} /></button>}</span>
                      <span>{num(r.opens)}</span>
                    </span>
                    <span className="block mt-1 h-1.5 rounded-full bg-black/[0.06] [html:not(.light)_&]:bg-white/10 overflow-hidden"><motion.span className="block h-full rounded-full" style={{ background: col }} initial={{ width: 0 }} animate={{ width: `${(r.opens / topOpens) * 100}%` }} transition={{ delay: i * 0.06 }} /></span>
                    <span className="block text-[11px] text-slate-400 mt-0.5">{r.installs} {r.installs === 1 ? 'la instaló' : 'la instalaron'}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Plataformas: dona */}
      {v.platOpens.length > 0 && (
        <section className={`mt-3 p-4 flex items-center gap-4 ${card}`}>
          <svg width="92" height="92" viewBox="0 0 92 92" className="-rotate-90 shrink-0" aria-hidden="true">
            {(() => { const R = 36, c = 2 * Math.PI * R; let off = 0; return v.platOpens.map(q => { const len = (c * q.n) / platTotal; const el = <motion.circle key={q.label} cx="46" cy="46" r={R} fill="none" stroke={PCOL[q.label] ?? '#9CA3AF'} strokeWidth="14" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-off} initial={{ opacity: 0 }} animate={{ opacity: 1 }} />; off += len; return el; }); })()}
          </svg>
          <div className="flex-1 min-w-0">
            <p className="v3-head text-[16px] font-semibold text-white">¿Desde qué celular?</p>
            {v.platOpens.map(q => (
              <div key={q.label} className="mt-1.5 flex items-center gap-2 text-[12.5px]">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: PCOL[q.label] ?? '#9CA3AF' }} />
                <span className="flex-1 text-white">{q.label}</span><b className="text-white">{num(q.n)}</b>
                <span className="w-9 text-right text-slate-400">{Math.round((q.n / platTotal) * 100)} %</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="mt-3 rounded-[20px] bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] p-3.5 text-[11.5px] text-slate-400 leading-relaxed flex gap-2">
        <Info size={14} className="shrink-0 mt-0.5" />
        <span>Son sumas anónimas: no sabemos quién es quién. Una persona que borra los datos del navegador o cambia de celular se cuenta como nueva, y quien apaga las estadísticas en Ajustes no se cuenta.</span>
      </div>
      </>}
      <button onClick={() => { forgetAdmin(); setData(null); setKey(''); notify({ title: 'Saliste de Reportes', type: 'info', log: false }); }}
        className="mt-4 mx-auto flex items-center gap-1.5 text-xs text-slate-400 font-semibold"><LogOut size={13} /> Olvidar la clave en este celular</button>
    </div>
  );
}

/**
 * ════════════════════════════════════════════════════════════════════
 * 💬 REPORTES → OPINIONES (solo administradora)
 * ────────────────────────────────────────────────────────────────────
 * Qué muestra (Fase 5, más dinámico): promedio con caritas, "Lo que más les gusta"
 *   en burbujas, filtros de colores y el estado con un toque; las que solo
 *   dejaron estrellas se juntan en una fila. Antes: promedio de estrellas, cuántas opiniones positivas (4-5),
 *   neutrales (3) y negativas (1-2), en qué parte de la app comentan más,
 *   y la lista de comentarios con filtros. Cada comentario se puede marcar
 *   como Revisado o Resuelto. Botón para descargar todo en Excel.
 * Datos: services/feedbackService.ts (requiere la clave de administradora).
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Star, Download, Loader2, MessageSquare } from 'lucide-react';
import { listFeedback, markFeedback, areaLabel, type FeedbackItem } from '../../services/feedbackService';
import { downloadXlsx } from '../../utils/xlsx';
import { notify } from '../../services/notificationService';

type Filter = 'todas' | 'positivas' | 'neutrales' | 'negativas' | 'nuevas' | 'comentario';
const mood = (r: number) => r >= 4 ? 'positivas' : r === 3 ? 'neutrales' : 'negativas';
const PLATFORM: Record<string, string> = { android: 'Android', ios: 'iPhone', desktop: 'Computador', otro: 'Otro' };
const STATUS = { nuevo: { label: 'Nuevo', cls: 'bg-brand-lime text-brand-ink' }, revisado: { label: 'Revisado', cls: 'bg-sky-400/20 text-sky-200' }, resuelto: { label: 'Resuelto', cls: 'bg-emerald-500/20 text-emerald-300' } };

const Stars = ({ n, size = 14 }: { n: number; size?: number }) => (
  <span role="img" className="inline-flex gap-0.5" aria-label={`${n} de 5 estrellas`}>
    {[1, 2, 3, 4, 5].map(i => <Star key={i} size={size} className={i <= n ? 'text-[#F5B700]' : 'text-slate-400/40'} fill={i <= n ? 'currentColor' : 'none'} />)}
  </span>
);

export default function FeedbackReport({ adminKey }: { adminKey: string }) {
  const [items, setItems] = useState<FeedbackItem[] | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('todas');

  const load = () => { setError(''); listFeedback(adminKey).then(setItems).catch(() => setError('No se pudieron cargar las opiniones. Revisa tu conexión.')); };
  useEffect(load, [adminKey]);

  // ═══ SECCIÓN: Consolidado ═══
  const stats = useMemo(() => {
    const list = items ?? [];
    const n = list.length;
    const avg = n ? list.reduce((s, i) => s + i.rating, 0) / n : 0;
    const dist = [5, 4, 3, 2, 1].map(r => ({ r, c: list.filter(i => i.rating === r).length }));
    const pos = list.filter(i => i.rating >= 4).length, neu = list.filter(i => i.rating === 3).length, neg = list.filter(i => i.rating <= 2).length;
    const areas = new Map<string, { c: number; sum: number }>();
    list.forEach(i => { const a = areas.get(i.area) ?? { c: 0, sum: 0 }; a.c++; a.sum += i.rating; areas.set(i.area, a); });
    const likes = new Map<string, number>();
    list.forEach(i => (i.liked || '').split(/,| y /).map(x => x.replace(/^[^\p{L}\p{N}]+/u, '').trim()).filter(x => x.length > 1).forEach(x => { const k = x.charAt(0).toUpperCase() + x.slice(1); likes.set(k, (likes.get(k) ?? 0) + 1); }));
    const withText = list.filter(i => i.liked || i.improve).length;
    return { n, avg, dist, pos, neu, neg, withText, likes: [...likes].sort((a, b) => b[1] - a[1]).slice(0, 10), nuevos: list.filter(i => i.status === 'nuevo').length, areas: [...areas].sort((a, b) => b[1].c - a[1].c) };
  }, [items]);

  const shown = (items ?? []).filter(i => filter === 'todas' ? true : filter === 'nuevas' ? i.status === 'nuevo' : filter === 'comentario' ? !!(i.liked || i.improve) : mood(i.rating) === filter);
  const [showStarsOnly, setShowStarsOnly] = useState(false);

  const mark = async (i: FeedbackItem, status: FeedbackItem['status']) => {
    setItems(list => list?.map(x => x.id === i.id ? { ...x, status } : x) ?? null);
    try { await markFeedback(adminKey, i.id, status); } catch { notify({ title: 'No se pudo guardar', type: 'error', log: false }); load(); }
  };

  const exportExcel = () => {
    const list = items ?? [];
    downloadXlsx(`opiniones-mi-finanzas-${new Date().toISOString().slice(0, 10)}`, [
      {
        name: 'Resumen', title: 'Mi Finanzas · Opiniones de los usuarios',
        columns: [{ header: 'Indicador', width: 30 }, { header: 'Valor', type: 'number', width: 14 }],
        rows: [['Opiniones recibidas', stats.n], ['Promedio de estrellas', stats.avg.toFixed(1).replace('.', ',') + ' de 5'], ['Positivas (4-5)', stats.pos], ['Neutrales (3)', stats.neu], ['Negativas (1-2)', stats.neg], ['Sin revisar', stats.nuevos], [],
          ...stats.areas.map(([a, v]) => [`${areaLabel(a)} (opiniones)`, v.c])],
      },
      {
        name: 'Opiniones', title: 'Detalle de opiniones',
        columns: [{ header: 'Fecha', type: 'date', width: 12 }, { header: 'Estrellas', type: 'number', width: 9 }, { header: 'Tipo', width: 11 }, { header: 'Parte de la app', width: 16 }, { header: 'Lo que más le gusta', type: 'longtext', width: 45 }, { header: 'Qué mejoraría', type: 'longtext', width: 45 }, { header: 'Nombre (opcional)', width: 18 }, { header: 'Celular', width: 11 }, { header: 'Versión', width: 9 }, { header: 'Estado', width: 10 }],
        rows: list.map(i => [i.created_at.slice(0, 10), i.rating, mood(i.rating).replace(/s$/, ''), areaLabel(i.area), i.liked, i.improve, i.alias || 'Anónimo', PLATFORM[i.platform] ?? i.platform, i.app_version, STATUS[i.status].label]),
      },
    ]);
  };

  if (error) return <p className="text-center text-rose-300 text-sm py-8">{error}</p>;
  if (!items) return <div className="py-12 flex justify-center"><Loader2 className="animate-spin text-slate-400" /></div>;
  if (!items.length) return (
    <div className="text-center py-12">
      <span className="w-16 h-16 mx-auto rounded-3xl bg-white/[0.05] ring-1 ring-white/10 flex items-center justify-center"><MessageSquare className="text-slate-400" size={28} /></span>
      <p className="text-white font-semibold mt-3">Aún no hay opiniones</p>
      <p className="text-slate-400 text-sm mt-1 max-w-[17rem] mx-auto">La app se las pide a las personas después de unos días de uso. También pueden enviarlas desde el menú → "Danos tu opinión".</p>
    </div>
  );

  const withText = shown.filter(i => i.liked || i.improve);
  const starsOnly = shown.filter(i => !i.liked && !i.improve);
  const card = 'rounded-[24px] bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)]';
  const FACES: { k: Filter; e: string; label: string; n: number; col: string }[] = [
    { k: 'positivas', e: '😍', label: 'Les encanta (4-5)', n: stats.pos, col: '#C6F432' },
    { k: 'neutrales', e: '😐', label: 'Regular (3)', n: stats.neu, col: '#FF8A3D' },
    { k: 'negativas', e: '🙁', label: 'No les gusta (1-2)', n: stats.neg, col: '#FF5A5F' },
  ];
  const AV = ['#8B6CFF', '#2F6BFF', '#FF8A3D', '#22C55E', '#FF6FA3'];
  const maxLike = Math.max(1, ...stats.likes.map(l => l[1]));
  const Item = ({ i, n }: { i: FeedbackItem; n: number }) => (
    <motion.li initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(n, 10) * 0.03 }} className={`${card} p-3.5`}>
      <div className="flex items-center gap-2.5">
        <span className="w-[38px] h-[38px] shrink-0 rounded-full flex items-center justify-center text-[14px] font-extrabold" style={i.alias ? { background: AV[i.alias.charCodeAt(0) % AV.length], color: '#FFFFFF' } : undefined}>
          {i.alias ? i.alias.slice(0, 1).toUpperCase() : <span className="w-full h-full rounded-full bg-black/[0.06] [html:not(.light)_&]:bg-white/10 text-slate-400 flex items-center justify-center">?</span>}
        </span>
        <span className="flex-1 min-w-0"><span className="block text-white text-[14px] font-bold truncate">{i.alias || 'Anónimo'}</span>
          <span className="block text-[11px] text-slate-400 truncate">{new Date(i.created_at).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }).replace('.', '')} · {areaLabel(i.area)} · {PLATFORM[i.platform] ?? i.platform}</span></span>
        <Stars n={i.rating} size={13} />
      </div>
      {i.liked && <p className="mt-2 rounded-[14px] bg-[#ECF9C6] [html:not(.light)_&]:bg-[#C6F432]/15 px-3 py-2 text-[12.5px] text-[#3F5A00] [html:not(.light)_&]:text-[#D9FF5A]">💚 {i.liked.replace(/📅/g, '🗓️')}</p>}
      {i.improve && <p className="mt-1.5 rounded-[14px] bg-[#FFF1E6] [html:not(.light)_&]:bg-[#FF8A3D]/15 px-3 py-2 text-[12.5px] text-[#9A4A00] [html:not(.light)_&]:text-[#FFB27A]">🔧 {i.improve}</p>}
      <div className="mt-2.5 flex gap-1 p-[3px] rounded-full bg-black/[0.05] [html:not(.light)_&]:bg-white/[0.07]" role="group" aria-label="Estado de la opinión">
        {([['nuevo', 'Nuevo', '#FF8A3D', '#111216'], ['revisado', 'Revisado', '#2F6BFF', '#FFFFFF'], ['resuelto', 'Resuelto', '#C6F432', '#111216']] as const).map(([st, label, bg, fg]) => (
          <button key={st} onClick={() => i.status !== st && mark(i, st)} aria-pressed={i.status === st}
            className={`flex-1 h-7 rounded-full text-[12px] font-bold ${i.status === st ? '' : 'text-slate-400'}`} style={i.status === st ? { background: bg, color: fg } : undefined}>{label}</button>
        ))}
      </div>
    </motion.li>
  );

  return (
    <div>
      {/* Promedio con caritas */}
      <section className="theme-dark rounded-[28px] p-4 bg-[#111216] flex gap-4 items-center text-[#FFFFFF]">
        <div className="text-center shrink-0">
          <p className="v3-head text-[46px] leading-[50px] font-bold">{stats.avg.toFixed(1).replace('.', ',')}</p>
          <Stars n={Math.round(stats.avg)} size={15} />
          <p className="text-[11.5px] text-[#B8BCC8] mt-0.5">{stats.n} {stats.n === 1 ? 'opinión' : 'opiniones'}</p>
        </div>
        <div className="flex-1 space-y-2">
          {FACES.map(f => (
            <button key={f.k} onClick={() => setFilter(filter === f.k ? 'todas' : f.k)} aria-pressed={filter === f.k} className={`w-full flex items-center gap-2 text-[12px] rounded-full ${filter === f.k ? 'ring-2 ring-[#C6F432]/60' : ''}`} aria-label={`${f.label}: ${f.n}`}>
              <span className="text-[17px]" aria-hidden="true">{f.e}</span>
              <span className="flex-1 h-2 rounded-full bg-[#FFFFFF]/10 overflow-hidden"><motion.span className="block h-full rounded-full" style={{ background: f.col }} initial={{ width: 0 }} animate={{ width: `${stats.n ? (f.n / stats.n) * 100 : 0}%` }} transition={{ duration: 0.8 }} /></span>
              <b className="w-5 text-right">{f.n}</b>
            </button>
          ))}
        </div>
      </section>

      {/* Lo que más les gusta */}
      {(stats.likes.length > 0 || stats.areas.length > 0) && (
        <section className={`mt-3 p-4 ${card}`}>
          <p className="v3-head text-[16px] font-semibold text-white">Lo que más les gusta</p>
          {stats.likes.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {stats.likes.map(([l, c], k) => (
                <motion.span key={l} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: k * 0.05, type: 'spring', damping: 14 }}
                  className="rounded-full bg-[#8B6CFF]/15 text-[#4B2FC2] [html:not(.light)_&]:text-[#C9BCFF] font-bold flex items-center gap-1.5 px-3"
                  style={{ fontSize: 12 + (c / maxLike) * 4, height: 30 + (c / maxLike) * 8 }}>
                  {l}<span className="text-[10.5px] px-1.5 rounded-full bg-surface text-white">{c}</span>
                </motion.span>
              ))}
            </div>
          ) : <p className="text-[12.5px] text-slate-400 mt-1">Aún nadie escribió qué le gusta.</p>}
          {stats.areas.length > 0 && <p className="mt-2.5 text-[12px] text-slate-400">Por parte de la app: {stats.areas.map(([a, v]) => `${areaLabel(a)} ${v.c}`).join(' · ')}</p>}
        </section>
      )}

      {/* Filtros + Excel */}
      <div className="flex items-center gap-1.5 mt-3 overflow-x-auto pb-1 no-scrollbar">
        {([['todas', 'Todas', stats.n, '#C6F432', '#111216'], ['nuevas', 'Nuevas', stats.nuevos, '#FF8A3D', '#111216'], ['comentario', 'Con comentario', stats.withText, '#8B6CFF', '#FFFFFF']] as const).map(([f, l, c, bg, fg]) => (
          <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f}
            className={`shrink-0 h-[34px] pl-3 pr-2.5 rounded-full text-[12.5px] font-bold flex items-center gap-1.5 ${filter === f ? '' : 'bg-surface text-white shadow-[0_4px_14px_rgba(16,24,40,0.06)]'}`}
            style={filter === f ? { background: bg, color: fg } : undefined}>
            {l}{c > 0 && <span className="min-w-[18px] h-[18px] px-1 rounded-full text-[10.5px] flex items-center justify-center" style={filter === f ? { background: 'rgba(17,18,22,0.15)' } : { background: bg, color: fg }}>{c}</span>}
          </button>
        ))}
        <button onClick={exportExcel} className="shrink-0 h-[34px] px-3 rounded-full text-[12.5px] font-bold bg-surface text-white shadow-[0_4px_14px_rgba(16,24,40,0.06)] flex items-center gap-1.5"><Download size={14} /> Excel</button>
      </div>

      {/* Lista: primero las que tienen comentario; las de solo estrellas se juntan */}
      <ul className="mt-2.5 space-y-2">
        {withText.map((i, n) => <Item key={i.id} i={i} n={n} />)}
        {starsOnly.length > 0 && (showStarsOnly || starsOnly.length === 1 ? starsOnly.map((i, n) => <Item key={i.id} i={i} n={n} />) : (
          <li>
            <button onClick={() => setShowStarsOnly(true)} className={`w-full ${card} p-3.5 flex items-center gap-3 text-left`}>
              <span className="flex shrink-0" aria-hidden="true">{starsOnly.slice(0, 3).map((x, k) => <span key={x.id} className="w-[30px] h-[30px] rounded-full bg-black/[0.06] [html:not(.light)_&]:bg-white/10 ring-2 ring-surface text-slate-400 text-[12px] font-extrabold flex items-center justify-center" style={{ marginLeft: k ? -10 : 0 }}>?</span>)}</span>
              <span className="flex-1 min-w-0"><span className="block text-[13.5px] font-bold text-white">{starsOnly.length} personas solo dejaron estrellas</span>
                <Stars n={Math.round(starsOnly.reduce((x, i) => x + i.rating, 0) / starsOnly.length)} size={12} /></span>
              <span className="text-[12px] font-bold text-[#2F6BFF] [html:not(.light)_&]:text-[#C6F432]">Ver</span>
            </button>
          </li>
        ))}
        {showStarsOnly && starsOnly.length > 1 && <li><button onClick={() => setShowStarsOnly(false)} className="w-full text-center text-[12px] font-semibold text-slate-400 py-1">Juntar las de solo estrellas</button></li>}
        {!shown.length && <p className="text-center text-sm text-slate-400 py-6">No hay opiniones con este filtro.</p>}
      </ul>
    </div>
  );
}

/**
 * ════════════════════════════════════════════════════════════════════
 * 🔔 CAMPANA Y CENTRO DE AVISOS
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: contador de avisos sin leer y centro de avisos por pestañas
 *   (Todo · Pagos · Presupuesto · Kai · Hogar), agrupado en Hoy / Antes,
 *   con botones dentro de cada aviso: "Registrar ingreso", "Ya lo pagué"…
 *   Abajo: "¿Qué te avisamos?" para elegir qué avisos y a qué hora.
 * Dónde se ve: arriba a la derecha en cada módulo.
 * Si lo cambias: los avisos se calculan en services/alertsService.ts.
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, CheckCheck, ChevronRight, ChevronLeft, Trash2, Settings2, MessageCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAlerts, markRead, clearLog, refreshAlerts, runAlertAction, type AppAlert, type LoggedAlert, type AlertCat } from '../../services/alertsService';
import NotifSettings from './NotifSettings';
import Kai from '../assistant/Kai';

const SEEN_KEY = 'mf_activitySeenAt';
const seenAt = () => Number(localStorage.getItem(SEEN_KEY) || 0);
const TABS: { id: 'todo' | AlertCat; label: string }[] = [
  { id: 'todo', label: 'Todo' }, { id: 'pagos', label: 'Pagos' }, { id: 'presupuesto', label: 'Presupuesto' }, { id: 'kai', label: 'Kai' }, { id: 'hogar', label: 'Hogar' },
];
const COL: Record<string, string> = { urgente: '#FF5A5F', aviso: '#FF8A3D', info: '#2F6BFF', hogar: '#8B6CFF', kai: '#2F6BFF', ok: '#C6F432' };
const TAB_COL: Record<string, [string, string]> = { todo: ['#C6F432', '#111216'], pagos: ['#FF8A3D', '#111216'], presupuesto: ['#2F6BFF', '#FFFFFF'], kai: ['#2F6BFF', '#FFFFFF'], hogar: ['#8B6CFF', '#FFFFFF'] };
const BG: Record<string, string> = { urgente: 'bg-[#FFE4E4]', aviso: 'bg-[#FFF4CC]', info: 'bg-[#DCE6FF]', hogar: 'bg-[#ECF9C6]', kai: 'bg-[#EDE7FF]' };

const catOf = (a: AppAlert | LoggedAlert): AlertCat => {
  if ('kind' in a && a.kind === 'hogar') return 'hogar';
  if ('kind' in a && a.kind === 'kai') return 'kai';
  return a.cat ?? (a.link?.startsWith('/pagos') || a.link?.startsWith('/prestamos') ? 'pagos' : a.link === '/mercado' ? 'presupuesto' : 'otros');
};
const emojiOf = (a: AppAlert | LoggedAlert) => a.emoji ?? (catOf(a) === 'hogar' ? '🏠' : catOf(a) === 'pagos' ? '🗓️' : catOf(a) === 'presupuesto' ? '🎯' : catOf(a) === 'kai' ? '🤖' : 'ℹ️');
const dayGroup = (t: number) => {
  const d = new Date(t); const now = new Date();
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000);
  return days <= 0 ? 'Hoy' : days === 1 ? 'Ayer' : days < 7 ? 'Esta semana' : 'Antes';
};
const hour = (t: number) => new Date(t).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });

export default function NotificationBell() {
  const { alerts, log, read, unread: unreadAlerts, activeIds } = useAlerts();
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const [tab, setTab] = useState<'todo' | AlertCat>('todo');
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const navigate = useNavigate();
  useEffect(() => { if (open) refreshAlerts(); }, [open]);
  useEffect(() => { const on = () => setSettings(true); window.addEventListener('mf:open-notif-settings', on); return () => window.removeEventListener('mf:open-notif-settings', on); }, []);

  const newActivity = log.filter(l => (l.kind === 'hogar' || l.kind === 'kai') && l.at > seenAt()).length;
  const unread = unreadAlerts + newActivity;
  const markAll = () => { markRead(alerts.map(a => a.id)); localStorage.setItem(SEEN_KEY, String(Date.now())); refreshAlerts(); };
  const close = () => { markAll(); setOpen(false); };
  const go = (link: string) => { close(); navigate(link); };

  const now = alerts.filter(a => !hidden.has(a.id) && (tab === 'todo' || catOf(a) === tab));
  const past = log.filter(l => !activeIds.has(l.id) && (tab === 'todo' || catOf(l) === tab)).slice(0, 50);
  const count = (id: 'todo' | AlertCat) => alerts.filter(a => !hidden.has(a.id) && (id === 'todo' || catOf(a) === id)).length;
  const hasHogar = log.some(l => l.kind === 'hogar');

  const act = async (a: AppAlert, run: string) => {
    setBusy(a.id + run);
    try {
      const done = await runAlertAction(run, to => go(to));
      if (done) { markRead([a.id]); setHidden(h => new Set(h).add(a.id)); }
    } finally { setBusy(null); }
  };

  const Item = ({ a, when }: { a: AppAlert | LoggedAlert; when?: number }) => {
    const isNew = when ? ((('kind' in a) && (a.kind === 'hogar' || a.kind === 'kai')) && when > seenAt()) : !read.has(a.id);
    const level = 'level' in a && a.level ? a.level : 'info';
    const key = catOf(a) === 'hogar' ? 'hogar' : catOf(a) === 'kai' ? 'kai' : level;
    const bg = BG[key];
    const col = COL[key] ?? '#2F6BFF';
    const actions = !when ? (a as AppAlert).actions : undefined;
    return (
      <motion.li layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -40, height: 0 }}
        className={`relative overflow-hidden rounded-[22px] bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.05)] ${when ? 'opacity-80' : ''}`}>
        <span aria-hidden="true" className="absolute left-0 inset-y-0 w-[5px]" style={{ background: col }} />
        <button onClick={() => go(a.link)} className="w-full flex gap-3 p-3 text-left">
          <span className={`relative w-10 h-10 rounded-[13px] flex items-center justify-center text-[19px] shrink-0 ${bg}`} aria-hidden="true">
            {emojiOf(a)}{isNew && <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#2F6BFF] ring-2 ring-surface" />}
          </span>
          <span className="flex-1 min-w-0">
            <span className="flex items-start gap-2"><span className="flex-1 min-w-0 text-white text-[14px] font-bold leading-snug">{a.title}</span>{when && <span className="text-[11px] text-slate-400 shrink-0 mt-0.5">{hour(when)}</span>}</span>
            <span className="block text-slate-400 text-[12px] mt-0.5 leading-snug">{a.message}</span>
          </span>
          {!actions?.length && <ChevronRight size={16} className="text-slate-600 self-center shrink-0" />}
        </button>
        {actions?.length ? (
          <div className="flex flex-wrap gap-2 px-3 pb-3 pl-[64px] -mt-1">
            {actions.map(x => (
              <button key={x.run} disabled={!!busy} onClick={() => act(a as AppAlert, x.run)}
                className={`h-9 px-3.5 rounded-full text-[12.5px] font-semibold active:scale-95 ${x.primary ? 'bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216]' : 'bg-black/[0.05] [html:not(.light)_&]:bg-white/[0.08] text-white'} disabled:opacity-50`}>
                {busy === a.id + x.run ? '…' : x.label}
              </button>
            ))}
            <button onClick={() => { markRead([a.id]); setHidden(h => new Set(h).add(a.id)); }} className="h-9 px-3.5 rounded-full text-[12.5px] font-semibold bg-black/[0.05] [html:not(.light)_&]:bg-white/[0.08] text-white active:scale-95">Luego</button>
          </div>
        ) : null}
      </motion.li>
    );
  };

  const groups = past.reduce<Record<string, LoggedAlert[]>>((g, l) => { const k = dayGroup(l.at); (g[k] ||= []).push(l); return g; }, {});

  return (
    <>
      <button data-tour="bell" onClick={() => setOpen(true)} aria-label={unread ? `Avisos, ${unread} sin leer` : 'Avisos'}
        className="relative w-11 h-11 shrink-0 rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] flex items-center justify-center text-white active:scale-95 transition-transform">
        <motion.span animate={unread ? { rotate: [0, -14, 12, -8, 0] } : {}} transition={{ duration: 0.8, repeat: unread ? Infinity : 0, repeatDelay: 4 }} className="flex"><Bell size={19} /></motion.span>
        {unread > 0 && (
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF5A5F] text-[#FFFFFF] text-[10px] font-bold flex items-center justify-center border-2 border-appbg">
            {unread > 9 ? '9+' : unread}
          </motion.span>
        )}
      </button>

      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div className="fixed inset-0 z-[120] bg-[#111216]/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close}>
              <motion.div onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="notif-title"
                className="absolute inset-0 mx-auto max-w-md bg-appbg flex flex-col"
                initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 30, stiffness: 280 }}>
                <div className="px-5 pt-[max(18px,env(safe-area-inset-top))] pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <button onClick={close} aria-label="Volver" className="w-11 h-11 rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] flex items-center justify-center text-white active:scale-95"><ChevronLeft size={22} /></button>
                    <h2 id="notif-title" className="v3-head text-white text-[19px] font-semibold">Avisos</h2>
                    <button onClick={markAll} aria-label="Marcar todo como leído" className="w-11 h-11 rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] flex items-center justify-center text-white active:scale-95"><CheckCheck size={20} /></button>
                  </div>
                  <div className="flex gap-1.5 mt-3 overflow-x-auto -mx-5 px-5 pb-1" role="tablist" aria-label="Tipos de aviso">
                    {TABS.filter(t => t.id !== 'hogar' || hasHogar).map(t => {
                      const n = count(t.id);
                      return (
                        <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
                          className={`shrink-0 h-9 pl-3.5 pr-3 rounded-full text-[13px] font-bold flex items-center gap-1.5 ${tab === t.id ? '' : 'bg-surface text-white shadow-[0_4px_14px_rgba(16,24,40,0.06)]'}`}
                          style={tab === t.id ? { background: TAB_COL[t.id][0], color: TAB_COL[t.id][1] } : undefined}>
                          {t.label}
                          {n > 0 && <span className="min-w-[18px] h-[18px] px-1 rounded-full text-[10.5px] flex items-center justify-center" style={tab === t.id ? { background: 'rgba(17,18,22,0.15)' } : { background: TAB_COL[t.id][0], color: TAB_COL[t.id][1] }}>{n}</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="px-5 pb-5 overflow-y-auto flex-1">
                  <div className="theme-dark mt-1 rounded-[24px] bg-[#111216] p-3.5 flex items-center gap-3">
                    <Kai size={44} mood={count('todo') ? 'feliz' : 'celebra'} still />
                    <span className="flex-1 min-w-0"><span className="block v3-head text-[17px] font-semibold text-[#FFFFFF]">{count('todo') ? `${count('todo')} ${count('todo') === 1 ? 'cosa' : 'cosas'} para hoy` : 'Todo al día'}</span>
                      <span className="block text-[12px] text-[#B8BCC8] truncate">{count('todo') ? [count('pagos') && `${count('pagos')} de pagos`, count('presupuesto') && `${count('presupuesto')} de presupuesto`, count('hogar') && `${count('hogar')} del hogar`, count('kai') && `${count('kai')} de Kai`].filter(Boolean).join(' · ') : 'No hay nada pendiente'}</span></span>
                  </div>
                  <p className="text-[12px] font-bold tracking-[.06em] text-slate-400 mt-4 mb-2">AHORA</p>
                  {now.length === 0 ? (
                    <div className="flex items-center gap-3 rounded-[22px] bg-[#ECF9C6] p-3.5 [html:not(.light)_&]:bg-[#C6F432]/15">
                      <CheckCheck className="text-[#3F5A00] [html:not(.light)_&]:text-[#C6F432] shrink-0" size={22} />
                      <p className="text-[13px] text-white font-bold">Todo al día<span className="block text-[11.5px] text-slate-400 font-normal">No hay nada pendiente aquí.</span></p>
                    </div>
                  ) : <ul className="space-y-2"><AnimatePresence initial={false}>{now.map(a => <Item key={a.id} a={a} />)}</AnimatePresence></ul>}

                  {Object.entries(groups).map(([g, list]) => (
                    <div key={g}>
                      <p className="text-[12px] font-bold tracking-[.06em] text-slate-400 mt-4 mb-2">{g.toUpperCase()}</p>
                      <ul className="space-y-2">{list.map(l => <Item key={l.id + l.at} a={l} when={l.at} />)}</ul>
                    </div>
                  ))}
                  {past.length > 0 && <button onClick={clearLog} className="mt-3 mx-auto flex items-center gap-1.5 text-xs text-slate-400 font-semibold"><Trash2 size={13} /> Borrar historial</button>}

                  <button onClick={() => go('/kai')} className="mt-4 w-full flex items-center gap-3 rounded-[22px] bg-[#111216] p-3.5 text-left">
                    <span className="w-10 h-10 rounded-[13px] bg-[#C6F432] flex items-center justify-center"><MessageCircle size={19} className="text-[#111216]" /></span>
                    <span className="flex-1"><span className="block text-[#FFFFFF] text-[13.5px] font-bold">Pregúntale a Kai</span><span className="block text-[11.5px] text-[#A1A6B4]">Qué deudas tienes, qué vence, cuánto gastar hoy</span></span>
                    <ChevronRight size={16} className="text-[#A1A6B4]" />
                  </button>
                  <button onClick={() => setSettings(true)} className="mt-2 w-full flex items-center gap-3 rounded-[22px] bg-surface p-3.5 text-left">
                    <span className="w-10 h-10 rounded-[13px] bg-[#DCE6FF] flex items-center justify-center"><Settings2 size={19} className="text-[#2F6BFF]" /></span>
                    <span className="flex-1"><span className="block text-white text-[13.5px] font-bold">¿Qué te avisamos?</span><span className="block text-[11.5px] text-slate-400">Elige los avisos y a qué hora</span></span>
                    <ChevronRight size={16} className="text-slate-500" />
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
      {createPortal(<AnimatePresence>{settings && <NotifSettings onClose={() => setSettings(false)} />}</AnimatePresence>, document.body)}
    </>
  );
}

/**
 * ════════════════════════════════════════════════════════════════════
 * ☰ MENÚ DE PUNTICOS (pantalla completa, animado)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: al tocar ☰ la pantalla se abre en círculo desde el botón y
 *   muestra TODO en 3 grupos: Mi dinero, Mi casa y Yo. Cada grupo se abre
 *   con un toque y muestra 4 punticos (círculos) para entrar a cada parte.
 *   Los punticos muestran un número cuando hay algo pendiente
 *   (pagos por pagar, productos por comprar, préstamos activos).
 *   Debajo de los punticos van los atajos extra del grupo (Inicio, Análisis,
 *   Seguridad, Novedades, redes…).
 *   Abajo: buscador ("Dile a Kai qué buscas") que encuentra cualquier sección.
 * Dónde se ve: botón ☰ arriba a la izquierda en cada módulo.
 * Diseño aprobado: lienzo "Mi Finanzas · Rediseño interactivo" → Menú de punticos.
 * Si lo cambias: los módulos (nombre, ruta, ícono) salen de utils/modules.ts;
 *   la búsqueda está en components/menu/menuSearch.ts.
 *   Reportes NO aparece: es secreto (7 toques en la versión, Ajustes → Acerca de).
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  X, Lock, Download, BarChart3, Settings, ShieldCheck, Sparkles, Star, Heart, Search, Home, User, Wallet, CalendarClock,
  HandCoins, Briefcase, ShoppingCart, ScanLine, FileText, MessageCircle, Users, Share2, ChevronRight, type LucideIcon,
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { openInstall, canOfferInstall } from './pwa/InstallAppSheet';
import { openSecurityCenter } from './security/SecurityCenter';
import { InstagramIcon, openInstagram } from './social/Instagram';
import { ChannelIcon, openWhatsAppChannel } from './social/WhatsAppChannel';
import { openShareApp } from './share/ShareAppSheet';
import { openHousehold } from './household/HouseholdSheet';
import { MODULES } from '../utils/modules';
import { APP_VERSION } from '../version';
import { moduleHasNew } from '../services/newFeatures';
import Kai from './assistant/Kai';
import { openSupport, isAlly } from '../services/supportService';
import { openRating, myRating } from '../services/ratingService';
import { openFeedback } from '../services/feedbackService';
import { getHousehold } from '../services/household/householdSync';
import { loadBillStatuses } from '../services/billsService';
import { listItems } from '../services/market/marketStore';
import { listLoans, isClosed } from '../services/loansService';
import { haptic } from '../utils/haptics';
import { IS_TEST } from '../utils/env';
import { searchEntries } from './menu/menuSearch';

type GroupId = 'dinero' | 'casa' | 'yo';
type Run = { path: string } | { act: () => void };

/** Un puntico del menú (o un atajo extra). */
interface Entry {
  id: string; label: string; icon: LucideIcon; run: Run;
  words: string;      // palabras para el buscador
  newKey?: string;    // módulo para la marca de "nuevo"
}
interface Group { id: GroupId; name: string; sub: string; color: string; icon: LucideIcon; dots: Entry[]; extras: Entry[] }

const LIME = '#C6F432';

/** Números pendientes de cada puntico (se leen al abrir; todo del celular). */
function useCounts(open: boolean) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!open) return;
    let off = false;
    (async () => {
      const out: Record<string, number> = {};
      try { const st = await loadBillStatuses(); out.pagos = st.filter(s => !s.paid).length; } catch { /* sin datos */ }
      try { out.mercado = listItems().filter(i => !i.checked).length; } catch { /* sin datos */ }
      try { out.prestamos = listLoans().filter(x => !isClosed(x)).length; } catch { /* sin datos */ }
      if (!off) setCounts(out);
    })();
    return () => { off = true; };
  }, [open]);
  return counts;
}

/** Los 3 grupos. Cada uno: 4 punticos + atajos extra. */
function buildGroups(): Group[] {
  const m = MODULES;
  const mod = (k: keyof typeof MODULES, words: string, icon: LucideIcon, label?: string): Entry => ({
    id: k, label: label ?? m[k].label, icon, run: { path: m[k].path }, words: `${m[k].tagline} ${words}`, newKey: k,
  });
  const act = (id: string, label: string, icon: LucideIcon, fn: () => void, words: string): Entry => ({ id, label, icon, run: { act: fn }, words });
  return [
    {
      id: 'dinero', name: 'Mi dinero', sub: 'Gastos, pagos, préstamos y nómina', color: LIME, icon: Wallet,
      dots: [
        mod('finanzas', 'gasto ingreso plata metas alcancia ahorro movimientos reporte pdf excel', Wallet),
        mod('pagos', 'deudas arriendo servicios tarjeta credito cuota calendario recibo', CalendarClock, 'Pagos y deudas'),
        mod('prestamos', 'prestamo amigo me deben debo abono paz y salvo', HandCoins),
        mod('nomina', 'sueldo salario pago comision prima cesantias vacaciones liquidacion desprendible', Briefcase),
      ],
      extras: [
        mod('inicio', 'resumen mes principal', Home),
        { id: 'analisis', label: 'Análisis', icon: BarChart3, run: { path: '/analisis' }, words: 'tu mes en detalle graficas en que gasto' },
      ],
    },
    {
      id: 'casa', name: 'Mi casa', sub: 'Mercado, facturas y hogar', color: '#8FD4FF', icon: Home,
      dots: [
        mod('mercado', 'lista compras supermercado productos precios', ShoppingCart),
        mod('escaner', 'foto factura leer recibo camara', ScanLine),
        mod('facturas', 'historial facturas guardadas', FileText),
        act('hogar', 'Hogar', Users, openHousehold, 'hogar familia compartir sincronizar pareja deudas del hogar'),
      ],
      extras: [],
    },
    {
      id: 'yo', name: 'Yo', sub: 'Ajustes, privacidad y ayuda', color: '#FFB38A', icon: User,
      dots: [
        mod('ajustes', 'nombre tema avisos notificaciones respaldo copia borrar', Settings),
        { id: 'privacidad', label: 'Privacidad', icon: ShieldCheck, run: { path: '/confianza' }, words: 'privacidad datos solo en tu celular confianza' },
        act('apoyanos', 'Apóyanos', Heart, openSupport, 'apoyar aporte donar bre-b cafe'),
        act('opinion', 'Tu opinión', MessageCircle, openFeedback, 'opinion comentario sugerencia queja idea'),
      ],
      extras: [
        act('seguridad', 'Seguridad', Lock, openSecurityCenter, 'bloqueo pin cifrado huella'),
        act('novedades', 'Novedades', Sparkles, () => window.dispatchEvent(new Event('mf:open-whatsnew')), 'nuevo cambios version actualizacion'),
        act('califica', 'Califícanos', Star, openRating, 'estrellas calificar'),
        act('recomienda', 'Recomiéndala', Share2, openShareApp, 'compartir whatsapp qr recomendar'),
        ...(canOfferInstall() ? [act('instalar', 'Descargar la app', Download, openInstall, 'instalar descargar app celular')] : []),
      ],
    },
  ];
}

const groupOfPath = (groups: Group[], path: string): GroupId | undefined =>
  groups.find(g => [...g.dots, ...g.extras].some(e => 'path' in e.run && e.run.path === path))?.id;

const chip = 'h-9 rounded-full bg-white/[0.06] ring-1 ring-white/10 text-[12.5px] font-semibold flex items-center gap-1.5 active:scale-[0.96] transition-transform';

export default function SidebarMenu({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const reduce = useReducedMotion();
  const counts = useCounts(isOpen);
  const groups = useMemo(buildGroups, [isOpen]);
  const household = useMemo(() => (isOpen ? getHousehold() : null), [isOpen]);
  const [open, setOpen] = useState<GroupId | ''>('dinero');
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  // Al abrir: se abre el grupo donde estás (o Mi dinero) y se limpia la búsqueda.
  useEffect(() => {
    if (!isOpen) return;
    setOpen(groupOfPath(groups, pathname) ?? 'dinero');
    setSearching(false); setQ('');
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isOpen) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', esc); document.body.style.overflow = prev; };
  }, [isOpen, onClose]);

  const go = (r: Run) => {
    haptic('light');
    if ('path' in r) { navigate(r.path); onClose(); return; }
    const fn = r.act;
    onClose(); setTimeout(fn, 220);
  };
  const toggle = (id: GroupId) => { haptic('light'); setOpen(o => (o === id ? '' : id)); };
  const startSearch = () => { setSearching(true); haptic('light'); setTimeout(() => inputRef.current?.focus(), 60); };

  const all = useMemo(() => groups.flatMap(g => [...g.dots, ...g.extras].map(e => ({ ...e, color: g.color, group: g.name }))), [groups]);
  const results = searchEntries(all, q);

  const note = (e: Entry) => (e.id === 'hogar' && household ? household.name : e.id === 'califica' && myRating() ? `${myRating()} ★` : undefined);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.nav aria-label="Menú" role="dialog" aria-modal="true"
          className="theme-dark fixed inset-0 z-[111] bg-[#070B18] text-white flex flex-col"
          initial={reduce ? { opacity: 0 } : { clipPath: 'circle(0% at 36px 44px)' }}
          animate={reduce ? { opacity: 1 } : { clipPath: 'circle(150% at 36px 44px)' }}
          exit={reduce ? { opacity: 0 } : { clipPath: 'circle(0% at 36px 44px)' }}
          transition={{ duration: 0.45, ease: [0.4, 0, 0.2, 1] }}>
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_0%,rgba(76,95,214,.28),transparent_55%),radial-gradient(circle_at_100%_100%,rgba(198,244,50,.08),transparent_50%)]" />

          {/* ═══ SECCIÓN: Encabezado ═══ */}
          <div className={`relative z-10 px-5 ${IS_TEST ? 'pt-[max(40px,env(safe-area-inset-top))]' : 'pt-[max(18px,env(safe-area-inset-top))]'} flex items-center gap-3`}>
            <div className="flex-1 min-w-0">
              <motion.p initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 }} className="text-[22px] font-extrabold tracking-tight">Todo en 3 grupos</motion.p>
              <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }} className="text-[13px] text-[#9AA2C0]">Toca un grupo para abrirlo</motion.p>
            </div>
            <motion.button initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} transition={{ delay: 0.2 }} onClick={onClose} aria-label="Cerrar menú"
              className="w-11 h-11 rounded-[14px] bg-[#111831] ring-1 ring-white/10 flex items-center justify-center"><X size={20} /></motion.button>
          </div>

          {/* ═══ SECCIÓN: Grupos con punticos ═══ */}
          <div className="relative z-10 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-4">
            <motion.div className="flex flex-col gap-3" initial="h" animate="s" variants={{ s: { transition: { staggerChildren: 0.06, delayChildren: 0.12 } } }}>
              {groups.map(g => {
                const isOpenG = open === g.id;
                const GIcon = g.icon;
                return (
                  <motion.section key={g.id}
                    variants={{ h: { opacity: 0, y: 22 }, s: { opacity: 1, y: 0, transition: { type: 'spring', damping: 20, stiffness: 260 } } }}
                    className="rounded-[24px] px-4 py-3.5 ring-1 transition-colors duration-300"
                    style={{ background: isOpenG ? '#141C3D' : '#0F1530', ['--tw-ring-color' as string]: isOpenG ? `${g.color}66` : 'rgba(255,255,255,.07)' }}>
                    <button onClick={() => toggle(g.id)} aria-expanded={isOpenG} aria-controls={`grupo-${g.id}`}
                      className="w-full min-h-[56px] flex items-center gap-3 text-left">
                      <span className="w-11 h-11 shrink-0 rounded-full flex items-center justify-center" style={{ background: g.color }}>
                        <GIcon size={20} className="text-[#0B1026]" strokeWidth={2.3} aria-hidden="true" />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-[17px] font-bold">{g.name}</span>
                        <span className="block text-[13px] text-[#9AA2C0] truncate">{g.sub}</span>
                      </span>
                      <span aria-hidden="true" className="flex gap-[5px]">
                        {g.dots.map(d => <span key={d.id} className="w-[7px] h-[7px] rounded-full transition-opacity" style={{ background: g.color, opacity: isOpenG ? 0.35 : 0.9 }} />)}
                      </span>
                    </button>

                    <AnimatePresence initial={false}>
                      {isOpenG && (
                        <motion.div id={`grupo-${g.id}`} key="body"
                          initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }} animate={reduce ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
                          exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }} transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
                          className="overflow-hidden">
                          <div className="grid grid-cols-4 gap-2 pt-4">
                            {g.dots.map((d, i) => {
                              const Icon = d.icon;
                              const n = counts[d.id] ?? 0;
                              const here = 'path' in d.run && d.run.path === pathname;
                              const isNew = d.newKey ? moduleHasNew(d.newKey) : false;
                              const extra = note(d);
                              return (
                                <motion.button key={d.id} onClick={() => go(d.run)} whileTap={{ scale: 0.92 }}
                                  initial={reduce ? false : { opacity: 0, scale: 0.6, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }}
                                  transition={{ type: 'spring', damping: 16, stiffness: 300, delay: 0.04 * i }}
                                  aria-label={`${d.label}${n ? `, ${n} pendiente${n === 1 ? '' : 's'}` : ''}${isNew ? ', tiene algo nuevo' : ''}${here ? ', estás aquí' : ''}`}
                                  className="flex flex-col items-center gap-2 min-w-0">
                                  <span className="relative w-[62px] h-[62px] rounded-full flex items-center justify-center ring-1"
                                    style={{ color: g.color, background: 'radial-gradient(circle at 30% 25%,#232C5A 0%,#0E1430 100%)', ['--tw-ring-color' as string]: here ? g.color : 'rgba(255,255,255,.12)', boxShadow: here ? `0 0 18px ${g.color}55` : undefined }}>
                                    <Icon size={24} strokeWidth={2.1} aria-hidden="true" />
                                    {n > 0 && <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 min-w-[20px] h-5 px-1 rounded-full text-[11px] font-extrabold flex items-center justify-center text-[#0B1026]" style={{ background: g.color }}>{n > 99 ? '99+' : n}</span>}
                                    {!n && isNew && <span aria-hidden="true" className="absolute top-0.5 right-0.5 w-3 h-3 rounded-full bg-brand-lime shadow-[0_0_8px_#C6F432] ring-2 ring-[#141C3D]" />}
                                  </span>
                                  <span className="text-[12px] font-semibold text-center leading-tight">{d.label}</span>
                                  {extra && <span className="-mt-1.5 text-[10.5px] text-[#9AA2C0] text-center truncate max-w-full">{extra}</span>}
                                </motion.button>
                              );
                            })}
                          </div>

                          {(g.extras.length > 0 || g.id === 'yo') && (
                            <div className="flex flex-wrap gap-1.5 pt-4">
                              {g.extras.map(e => {
                                const Icon = e.icon;
                                const extra = note(e);
                                return (
                                  <button key={e.id} onClick={() => go(e.run)} className={`${chip} px-3`}>
                                    <Icon size={14} style={{ color: g.color }} aria-hidden="true" />{e.label}{extra && <span className="text-[#9AA2C0] font-normal">· {extra}</span>}
                                  </button>
                                );
                              })}
                              {g.id === 'yo' && (
                                <>
                                  <button onClick={() => go({ act: openInstagram })} className={`${chip} pl-1.5 pr-3`}><InstagramIcon size={24} />Instagram</button>
                                  <button onClick={() => go({ act: openWhatsAppChannel })} className={`${chip} pl-1.5 pr-3`}><ChannelIcon size={24} />Canal de WhatsApp</button>
                                </>
                              )}
                            </div>
                          )}
                          {g.id === 'yo' && isAlly() && <p className="pt-3 text-[11.5px] text-[#9AA2C0]">💚 Eres aliado de la app. ¡Gracias!</p>}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.section>
                );
              })}
            </motion.div>

            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} className="mt-5 mx-auto w-fit text-[11px] text-slate-400 flex items-center gap-1.5 rounded-full bg-emerald-400/[0.07] ring-1 ring-emerald-300/20 px-3 py-1.5">
              <Lock size={12} className="text-emerald-400" aria-hidden="true" /> Tus finanzas viven solo en tu celular · v{APP_VERSION}
            </motion.p>
          </div>

          {/* ═══ SECCIÓN: Buscador con Kai ═══ */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4, type: 'spring', damping: 22 }}
            className="relative z-10 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-1">
            <AnimatePresence>
              {searching && q.trim() && (
                <motion.ul initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
                  className="mb-2 rounded-[20px] bg-[#111831] ring-1 ring-white/10 overflow-hidden" aria-label="Resultados" aria-live="polite">
                  {results.length ? results.map(e => {
                    const Icon = e.icon;
                    return (
                      <li key={e.id}>
                        <button onClick={() => go(e.run)} className="w-full flex items-center gap-3 px-4 py-2.5 text-left active:bg-white/[0.05]">
                          <Icon size={18} style={{ color: e.color }} aria-hidden="true" />
                          <span className="flex-1 min-w-0"><span className="block text-[14px] font-semibold">{e.label}</span><span className="block text-[11.5px] text-[#9AA2C0]">{e.group}</span></span>
                          <ChevronRight size={16} className="text-slate-500" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  }) : <li className="px-4 py-3 text-[13px] text-[#9AA2C0]">No encontré "{q.trim()}". Prueba con otra palabra, como "deuda" o "prima".</li>}
                </motion.ul>
              )}
            </AnimatePresence>
            <div className="rounded-[20px] bg-[#111831] ring-1 ring-white/[0.08] px-4 py-3 flex items-center gap-3">
              <Kai mood="feliz" size={36} still title="Kai" />
              {searching ? (
                <label className="flex-1 min-w-0">
                  <span className="sr-only">Buscar en el menú</span>
                  <input ref={inputRef} value={q} onChange={e => setQ(e.target.value)} placeholder="¿Qué buscas? Ej: prima, arriendo" enterKeyHint="go"
                    onKeyDown={e => { if (e.key === 'Enter' && results[0]) go(results[0].run); }}
                    className="w-full bg-transparent text-[16px] text-white placeholder:text-slate-500 outline-none" />
                </label>
              ) : (
                <span className="flex-1 text-[13px] text-[#CDD2E6] leading-snug">¿No encuentras algo? Dile a Kai qué buscas.</span>
              )}
              {searching ? (
                <button onClick={() => { setSearching(false); setQ(''); }} aria-label="Cerrar búsqueda" className="w-11 h-11 shrink-0 rounded-[14px] bg-white/[0.07] flex items-center justify-center"><X size={18} /></button>
              ) : (
                <button onClick={startSearch} className="h-11 px-3.5 shrink-0 rounded-[14px] bg-brand-lime text-brand-ink text-[14px] font-bold flex items-center gap-1.5"><Search size={16} aria-hidden="true" />Buscar</button>
              )}
            </div>
          </motion.div>
        </motion.nav>
      )}
    </AnimatePresence>
  );
}

/**
 * ════════════════════════════════════════════════════════════════════
 * ☰ MENÚ (diseño V3 "Claro y fluido", panel desde la izquierda)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: al tocar ☰ entra un panel desde la izquierda. Arriba, una
 *   cabecera negra curva con tu inicial, tu nombre y el estado del hogar
 *   (y la lupa para buscar: "prima", "arriendo"…). Debajo, TODO en
 *   3 secciones: Mi dinero, Mi casa y Yo, una fila por parte de la app.
 *   La fila donde estás se ve como una píldora con borde.
 *   Marcas: número azul = pendientes (pagos, productos, préstamos),
 *   "En vivo" = hogar sincronizado, "Nuevo" = trae algo nuevo.
 *   Abajo: Apóyanos y Califícanos.
 * Dónde se ve: botón ☰ arriba a la izquierda en cada módulo.
 * Diseño aprobado: lienzo "Mi Finanzas · Rediseño" → página v2 → Menú.
 * Si lo cambias: los módulos (nombre, ruta, ícono) salen de utils/modules.ts;
 *   la búsqueda está en components/menu/menuSearch.ts.
 *   Reportes NO aparece: es secreto (7 toques en la versión, Ajustes → Acerca de).
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  X, Lock, Download, BarChart3, Settings, ShieldCheck, Sparkles, Star, Heart, Search, Home, User, Wallet, CalendarClock,
  HandCoins, Briefcase, ShoppingCart, ScanLine, FileText, MessageCircle, Users, Share2, Radio, CreditCard, AlarmClock, type LucideIcon,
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
import { openSupport, isAlly } from '../services/supportService';
import { openRating, myRating } from '../services/ratingService';
import { openFeedback } from '../services/feedbackService';
import { useHousehold } from '../services/household/householdSync';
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
        { id: 'tarjetas', label: 'Mis tarjetas', icon: CreditCard, run: { path: '/tarjetas' }, words: 'tarjeta credito cupo corte pago minimo visa mastercard' },
        { id: 'recordatorios', label: 'Recordatorios', icon: AlarmClock, run: { path: '/recordatorios' }, words: 'recordatorio alarma avisame recordar calendario' },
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
        { id: 'hogarvivo', label: 'Hogar en vivo', icon: Radio, run: { path: '/hogar-en-vivo' }, words: 'hogar en vivo tiempo real familia pareja quien compro circulos' },
      ],
      extras: [
        act('hogar', 'Invitar o unir al hogar', Users, openHousehold, 'hogar familia compartir sincronizar pareja deudas del hogar invitar unir'),
      ],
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

/** Fila del menú: ícono, nombre y marca. La fila donde estás es una píldora con borde. */
function Row({ e, here, n, isNew, live, note, onClick }: { e: Entry; here: boolean; n: number; isNew: boolean; live: boolean; note?: string; onClick: () => void }) {
  const Icon = e.icon;
  return (
    <button onClick={onClick}
      aria-label={`${e.label}${n ? `, ${n} pendiente${n === 1 ? '' : 's'}` : ''}${live ? ', en vivo' : ''}${isNew ? ', tiene algo nuevo' : ''}${here ? ', estás aquí' : ''}`}
      className={`w-full flex items-center gap-3.5 text-left transition-colors ${here ? 'h-[46px] -mx-2.5 px-2.5 w-[calc(100%+20px)] rounded-full ring-1 ring-black/[0.08] bg-[#F4F5F8] [html:not(.light)_&]:bg-white/[0.06] [html:not(.light)_&]:ring-white/10 font-semibold' : 'h-[42px] font-medium active:opacity-60'}`}>
      <Icon size={21} strokeWidth={1.8} className="shrink-0 text-white" aria-hidden="true" />
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] text-white truncate">{e.label}</span>
        {note && <span className="block text-[11px] text-slate-400 truncate -mt-0.5">{note}</span>}
      </span>
      {n > 0 && <span aria-hidden="true" className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#2F6BFF] text-[#FFFFFF] text-[11px] font-bold flex items-center justify-center">{n > 99 ? '99+' : n}</span>}
      {live && <span aria-hidden="true" className="h-[22px] px-2 rounded-full bg-[#C6F432] text-[#111216] text-[11px] font-bold flex items-center gap-1"><span className="v2-live w-1.5 h-1.5 rounded-full bg-[#111216]" />En vivo</span>}
      {!n && !live && isNew && <span aria-hidden="true" className="h-[22px] px-2 rounded-full bg-[#8B6CFF] text-[#FFFFFF] text-[11px] font-bold flex items-center">Nuevo</span>}
    </button>
  );
}

const SECTION: Record<GroupId, string> = { dinero: 'Mi dinero', casa: 'Mi casa', yo: 'Yo' };
/** Ya están en los botones de abajo (siguen saliendo en el buscador). */
const ON_BUTTONS = ['apoyanos', 'califica'];

export default function SidebarMenu({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const reduce = useReducedMotion();
  const counts = useCounts(isOpen);
  const groups = useMemo(buildGroups, [isOpen]);
  const { household, status } = useHousehold();
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const name = isOpen ? localStorage.getItem('miFinanzasUserName') : null;

  // Al abrir se limpia la búsqueda.
  useEffect(() => { if (isOpen) { setQ(''); setSearching(false); } }, [isOpen]);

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

  const all = useMemo(() => groups.flatMap(g => [...g.dots, ...g.extras].map(e => ({ ...e, color: g.color, group: g.name }))), [groups]);
  const results = searchEntries(all, q);
  const hasQuery = q.trim().length > 0;

  const synced = !!household && (status === 'ok' || status === 'syncing');
  const statusText = household ? `${household.name} · ${synced ? 'sincronizado' : status === 'offline' ? 'sin internet' : 'conectando…'}` : 'Tus finanzas viven en tu celular';
  const note = (e: Entry) => (e.id === 'hogar' && household ? household.name : e.id === 'califica' && myRating() ? `${myRating()} ★` : undefined);
  const row = (e: Entry) => (
    <Row key={e.id} e={e} onClick={() => go(e.run)}
      here={'path' in e.run && e.run.path === pathname}
      n={counts[e.id] ?? 0} isNew={e.newKey ? moduleHasNew(e.newKey) : false}
      live={e.id === 'hogarvivo' && synced} note={note(e)} />
  );
  const social = 'w-full h-[42px] flex items-center gap-3.5 text-left active:opacity-60 text-[15px] font-medium text-white';
  const initial = (name?.trim()[0] ?? 'M').toUpperCase();

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[111]" role="dialog" aria-modal="true" aria-label="Menú">
          <motion.button aria-label="Cerrar menú" onClick={onClose} className="absolute inset-0 bg-[#111216]/45 backdrop-blur-[2px]"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.nav aria-label="Menú"
            className="absolute left-0 top-0 bottom-0 w-[min(330px,86vw)] bg-surface text-white flex flex-col rounded-r-[34px] shadow-[12px_0_40px_rgba(0,0,0,0.2)] overflow-hidden"
            initial={reduce ? { opacity: 0 } : { x: '-100%' }} animate={reduce ? { opacity: 1 } : { x: 0 }} exit={reduce ? { opacity: 0 } : { x: '-100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}>

            {/* ═══ SECCIÓN: Cabecera negra curva ═══ */}
            <div className={`theme-dark relative shrink-0 px-5 pb-6 ${IS_TEST ? 'pt-[max(40px,env(safe-area-inset-top))]' : 'pt-[max(18px,env(safe-area-inset-top))]'} text-center bg-[#111216] [html:not(.light)_&]:bg-[#000000] rounded-b-[50%_34px]`}>
              <div className="flex items-center gap-2">
                <span className="w-[26px] h-[26px] rounded-[9px] bg-[#C6F432] text-[#111216] flex items-center justify-center"><Wallet size={15} strokeWidth={2.4} aria-hidden="true" /></span>
                <span className="v3-head text-[19px] font-semibold text-[#FFFFFF]">Mi Finanzas</span>
                <span className="flex-1" />
                <button onClick={() => { setSearching(v => !v); setQ(''); setTimeout(() => inputRef.current?.focus(), 60); }} aria-label="Buscar en el menú" aria-pressed={searching}
                  className="w-10 h-10 rounded-full flex items-center justify-center text-[#FFFFFF] active:bg-white/10"><Search size={20} /></button>
                <button onClick={onClose} aria-label="Cerrar menú" className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center text-[#FFFFFF] active:bg-white/10"><X size={22} /></button>
              </div>
              {searching ? (
                <label className="mt-4 mb-1 h-12 rounded-full bg-white/10 px-4 flex items-center gap-2.5">
                  <span className="sr-only">Buscar en el menú</span>
                  <input ref={inputRef} value={q} onChange={e => setQ(e.target.value)} placeholder="¿Qué buscas? Ej: prima, arriendo" enterKeyHint="go"
                    onKeyDown={e => { if (e.key === 'Enter' && results[0]) go(results[0].run); }}
                    className="flex-1 min-w-0 bg-transparent text-[16px] text-[#FFFFFF] placeholder:text-[#9CA3AF] outline-none" />
                </label>
              ) : (
                <>
                  <span className="mx-auto mt-3 w-[62px] h-[62px] rounded-full bg-[#C6F432] text-[#111216] text-[24px] font-bold flex items-center justify-center ring-4 ring-white/10">{initial}</span>
                  <p className="v3-head mt-2.5 text-[20px] font-semibold text-[#FFFFFF] truncate">{name || 'Hola'}</p>
                  <p className="text-[13px] text-[#B8BCC8] flex items-center justify-center gap-1.5 truncate">
                    {household && <span className={`w-[7px] h-[7px] shrink-0 rounded-full ${synced ? 'bg-[#C6F432] v2-live' : 'bg-[#FFB38A]'}`} aria-hidden="true" />}{statusText}
                  </p>
                </>
              )}
            </div>

            {/* ═══ SECCIÓN: Secciones con filas ═══ */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-6 pt-2 pb-3">
              {hasQuery ? (
                <ul aria-label="Resultados" aria-live="polite" className="pt-2">
                  {results.length ? results.map(e => <li key={e.id}>{row(e)}</li>)
                    : <li className="py-3 text-[13px] text-slate-400">No encontré "{q.trim()}". Prueba con otra palabra, como "deuda" o "prima".</li>}
                </ul>
              ) : groups.map((g, gi) => (
                <section key={g.id} aria-label={g.name} className={gi ? 'mt-2 pt-2 border-t border-black/[0.06] [html:not(.light)_&]:border-white/[0.08]' : ''}>
                  <p className="h-7 flex items-end pb-1 text-[13px] text-slate-400">{SECTION[g.id]}</p>
                  {[...g.dots, ...g.extras].filter(e => !ON_BUTTONS.includes(e.id)).map(row)}
                  {g.id === 'yo' && (
                    <>
                      <button onClick={() => go({ act: openInstagram })} className={social}><span className="w-[21px] flex justify-center"><InstagramIcon size={22} /></span>Instagram</button>
                      <button onClick={() => go({ act: openWhatsAppChannel })} className={social}><span className="w-[21px] flex justify-center"><ChannelIcon size={22} /></span>Canal de WhatsApp</button>
                    </>
                  )}
                  {g.id === 'yo' && isAlly() && <p className="pt-2 text-[11.5px] text-slate-400">💚 Eres aliado de la app. ¡Gracias!</p>}
                </section>
              ))}
              <p className="mt-4 text-[11px] text-slate-400 flex items-center gap-1.5">
                <Lock size={12} aria-hidden="true" /> Tus finanzas viven solo en tu celular · v{APP_VERSION}
              </p>
            </div>

            {/* ═══ SECCIÓN: Apóyanos y Califícanos ═══ */}
            <div className="shrink-0 px-6 pt-2 pb-[max(18px,env(safe-area-inset-bottom))] flex gap-2.5 justify-end">
              <button onClick={() => go({ act: openSupport })} className="h-[46px] px-[18px] rounded-full bg-[#C6F432] text-[#111216] text-[14px] font-semibold flex items-center gap-1.5 active:scale-95 transition-transform">Apóyanos<Heart size={16} aria-hidden="true" /></button>
              <button onClick={() => go({ act: openRating })} className="h-[46px] px-[18px] rounded-full ring-1 ring-black/10 [html:not(.light)_&]:ring-white/15 text-white text-[14px] font-semibold active:scale-95 transition-transform">Califícanos{myRating() ? ` · ${myRating()} ★` : ''}</button>
            </div>
          </motion.nav>
        </div>
      )}
    </AnimatePresence>
  );
}

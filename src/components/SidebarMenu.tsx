/**
 * ════════════════════════════════════════════════════════════════════
 * ☰ MENÚ (diseño tecnológico V2, pantalla completa)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: al tocar ☰ se abre en círculo desde el botón. Arriba, una
 *   cabecera azul curva con Kai holograma y el estado del hogar. Debajo,
 *   el buscador ("Dile a Kai qué buscas") y TODO en 3 secciones:
 *   MI DINERO, MI CASA y YO, una fila por parte de la app.
 *   La fila donde estás se ve como una píldora 3D con borde cian.
 *   Marcas: número cian = pendientes (pagos, productos, préstamos),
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
  HandCoins, Briefcase, ShoppingCart, ScanLine, FileText, MessageCircle, Users, Share2, ChevronRight, Radio, type LucideIcon,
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
import HoloKai from './v2/HoloKai';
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

/** Fila del menú: ícono en chip, nombre y marca. La fila donde estás es una píldora 3D. */
function Row({ e, here, n, isNew, live, note, onClick }: { e: Entry; here: boolean; n: number; isNew: boolean; live: boolean; note?: string; onClick: () => void }) {
  const Icon = e.icon;
  return (
    <button onClick={onClick}
      aria-label={`${e.label}${n ? `, ${n} pendiente${n === 1 ? '' : 's'}` : ''}${live ? ', en vivo' : ''}${isNew ? ', tiene algo nuevo' : ''}${here ? ', estás aquí' : ''}`}
      className={`w-full h-[46px] px-2.5 flex items-center gap-3 rounded-[16px] text-left transition-all duration-200 ${here ? 'card3d card3d-on' : 'active:bg-white/[0.06]'}`}>
      <span className={`w-8 h-8 shrink-0 rounded-[11px] flex items-center justify-center ${here ? 'bg-gradient-to-br from-[#7FE8FF] to-[#2E7BFF] text-[#071236] shadow-[0_0_14px_rgba(63,208,255,.55)]' : 'bg-white/[0.06] text-[#7FE8FF]'}`}>
        <Icon size={17} strokeWidth={2.2} aria-hidden="true" />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[14.5px] font-semibold text-[#EAF3FF] truncate">{e.label}</span>
        {note && <span className="block text-[11px] text-[#9FB4DC] truncate -mt-0.5">{note}</span>}
      </span>
      {n > 0 && <span aria-hidden="true" className="min-w-[24px] h-6 px-1.5 rounded-full bg-[#3FD0FF] text-[#071236] text-[11.5px] font-extrabold flex items-center justify-center">{n > 99 ? '99+' : n}</span>}
      {live && <span aria-hidden="true" className="h-6 px-2 rounded-full bg-[#C6F432]/15 text-[#C6F432] text-[10.5px] font-extrabold flex items-center gap-1"><span className="v2-live w-1.5 h-1.5 rounded-full bg-[#C6F432]" />En vivo</span>}
      {!n && !live && isNew && <span aria-hidden="true" className="h-6 px-2 rounded-full bg-gradient-to-r from-[#FF8AC8] to-[#A47BFF] text-white text-[10.5px] font-extrabold flex items-center">Nuevo</span>}
      {!n && !live && !isNew && <ChevronRight size={16} className="text-[#5E77AD]" aria-hidden="true" />}
    </button>
  );
}

/** Ya están en los botones de abajo (siguen saliendo en el buscador). */
const ON_BUTTONS = ['apoyanos', 'califica'];
const SECTION: Record<GroupId, string> = { dinero: 'MI DINERO', casa: 'MI CASA', yo: 'YO' };

export default function SidebarMenu({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const reduce = useReducedMotion();
  const counts = useCounts(isOpen);
  const groups = useMemo(buildGroups, [isOpen]);
  const { household, status } = useHousehold();
  const [q, setQ] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const name = isOpen ? localStorage.getItem('miFinanzasUserName') : null;

  // Al abrir se limpia la búsqueda.
  useEffect(() => { if (isOpen) setQ(''); }, [isOpen]);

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
  const searching = q.trim().length > 0;

  const synced = !!household && (status === 'ok' || status === 'syncing');
  const statusText = household ? `${household.name} · ${synced ? 'sincronizado' : status === 'offline' ? 'sin internet' : 'conectando…'}` : 'Tus finanzas viven en tu celular';
  const note = (e: Entry) => (e.id === 'hogar' && household ? household.name : e.id === 'califica' && myRating() ? `${myRating()} ★` : undefined);
  const row = (e: Entry) => (
    <Row key={e.id} e={e} onClick={() => go(e.run)}
      here={'path' in e.run && e.run.path === pathname}
      n={counts[e.id] ?? 0} isNew={e.newKey ? moduleHasNew(e.newKey) : false}
      live={e.id === 'hogarvivo' && synced} note={note(e)} />
  );
  const social = 'w-full h-[46px] px-2.5 flex items-center gap-3 rounded-[16px] text-left active:bg-white/[0.06] text-[14.5px] font-semibold text-[#EAF3FF]';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.nav aria-label="Menú" role="dialog" aria-modal="true"
          className="theme-dark fixed inset-0 z-[111] bg-[#040915] text-white flex flex-col"
          initial={reduce ? { opacity: 0 } : { clipPath: 'circle(0% at 36px 44px)' }}
          animate={reduce ? { opacity: 1 } : { clipPath: 'circle(150% at 36px 44px)' }}
          exit={reduce ? { opacity: 0 } : { clipPath: 'circle(0% at 36px 44px)' }}
          transition={{ duration: 0.45, ease: [0.4, 0, 0.2, 1] }}>

          {/* ═══ SECCIÓN: Cabecera azul curva con Kai ═══ */}
          <div className={`relative shrink-0 px-5 pb-6 ${IS_TEST ? 'pt-[max(40px,env(safe-area-inset-top))]' : 'pt-[max(18px,env(safe-area-inset-top))]'} rounded-b-[50%_44px] bg-gradient-to-b from-[#2E6BFF] via-[#163C9E] to-[#0A1E5C] shadow-[0_14px_40px_rgba(46,107,255,.35)]`}>
            <div className="flex items-center gap-3">
              <span className="text-[20px] font-extrabold tracking-tight font-['Space_Grotesk',Inter,sans-serif]">Mi Finanzas</span>
              <span className="ml-auto" />
              <motion.button initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} transition={{ delay: 0.2 }} onClick={onClose} aria-label="Cerrar menú"
                className="w-11 h-11 rounded-[14px] bg-white/[0.12] ring-1 ring-white/25 flex items-center justify-center"><X size={20} /></motion.button>
            </div>
            <div className="flex items-center gap-3 mt-2">
              <HoloKai size={58} />
              <div className="min-w-0">
                <p className="text-[18px] font-bold leading-tight truncate">{name ? `Hola, ${name}` : 'Hola'}</p>
                <p className="text-[12.5px] text-[#CFE0FF] flex items-center gap-1.5 truncate">
                  {household && <span className={`w-2 h-2 shrink-0 rounded-full ${synced ? 'bg-[#C6F432] v2-live' : 'bg-[#FFB38A]'}`} aria-hidden="true" />}{statusText}
                </p>
              </div>
            </div>
          </div>

          {/* ═══ SECCIÓN: Buscador con Kai ═══ */}
          <div className="relative z-10 px-4 -mt-5">
            <label className="card3d theme-dark rounded-full h-12 px-4 flex items-center gap-2.5">
              <Search size={17} className="text-[#7FE8FF] shrink-0" aria-hidden="true" />
              <span className="sr-only">Buscar en el menú</span>
              <input ref={inputRef} value={q} onChange={e => setQ(e.target.value)} placeholder="Dile a Kai qué buscas: prima, arriendo…" enterKeyHint="go"
                onKeyDown={e => { if (e.key === 'Enter' && results[0]) go(results[0].run); }}
                className="flex-1 min-w-0 bg-transparent text-[15px] text-white placeholder:text-[#7F93BF] outline-none" />
              {searching && <button onClick={() => { setQ(''); inputRef.current?.focus(); }} aria-label="Borrar búsqueda" className="w-8 h-8 -mr-2 rounded-full bg-white/[0.08] flex items-center justify-center"><X size={15} /></button>}
            </label>
          </div>

          {/* ═══ SECCIÓN: Secciones con filas ═══ */}
          <div className="relative z-10 flex-1 overflow-y-auto overscroll-contain px-3 pt-3 pb-3">
            {searching ? (
              <ul aria-label="Resultados" aria-live="polite" className="space-y-0.5">
                {results.length ? results.map(e => <li key={e.id}>{row(e)}</li>)
                  : <li className="px-3 py-3 text-[13px] text-[#9FB4DC]">No encontré "{q.trim()}". Prueba con otra palabra, como "deuda" o "prima".</li>}
              </ul>
            ) : (
              <motion.div initial="h" animate="s" variants={{ s: { transition: { staggerChildren: 0.05, delayChildren: 0.1 } } }}>
                {groups.map(g => (
                  <motion.section key={g.id} aria-label={g.name} className="mb-2"
                    variants={{ h: { opacity: 0, y: 16 }, s: { opacity: 1, y: 0, transition: { type: 'spring', damping: 22, stiffness: 260 } } }}>
                    <p className="px-3 pt-2 pb-1 text-[11px] font-extrabold tracking-[.14em] text-[#7F93BF]">{SECTION[g.id]}</p>
                    <div className="space-y-0.5">
                      {[...g.dots, ...g.extras].filter(e => !ON_BUTTONS.includes(e.id)).map(row)}
                      {g.id === 'yo' && (
                        <>
                          <button onClick={() => go({ act: openInstagram })} className={social}><span className="w-8 h-8 shrink-0 flex items-center justify-center"><InstagramIcon size={26} /></span>Instagram</button>
                          <button onClick={() => go({ act: openWhatsAppChannel })} className={social}><span className="w-8 h-8 shrink-0 flex items-center justify-center"><ChannelIcon size={26} /></span>Canal de WhatsApp</button>
                        </>
                      )}
                    </div>
                    {g.id === 'yo' && isAlly() && <p className="px-3 pt-2 text-[11.5px] text-[#9FB4DC]">💚 Eres aliado de la app. ¡Gracias!</p>}
                  </motion.section>
                ))}
              </motion.div>
            )}
            <p className="mt-3 mx-auto w-fit text-[11px] text-[#9FB4DC] flex items-center gap-1.5 rounded-full bg-white/[0.05] ring-1 ring-white/10 px-3 py-1.5">
              <Lock size={12} className="text-[#C6F432]" aria-hidden="true" /> Tus finanzas viven solo en tu celular · v{APP_VERSION}
            </p>
          </div>

          {/* ═══ SECCIÓN: Apóyanos y Califícanos ═══ */}
          <div className="relative z-10 shrink-0 px-4 pt-2 pb-[max(16px,env(safe-area-inset-bottom))] flex gap-2.5">
            <button onClick={() => go({ act: openSupport })} className="flex-1 h-12 rounded-full bg-gradient-to-b from-[#E4FF8A] to-[#9BD12A] text-[#071236] text-[14.5px] font-extrabold flex items-center justify-center gap-1.5 shadow-[inset_0_2px_0_rgba(255,255,255,.55),0_5px_0_#4E7A0E] active:translate-y-1 active:shadow-none transition-all"><Heart size={16} aria-hidden="true" />Apóyanos</button>
            <button onClick={() => go({ act: openRating })} className="flex-1 h-12 rounded-full ring-1 ring-[#7FE8FF]/50 text-[#EAF3FF] text-[14.5px] font-bold flex items-center justify-center gap-1.5 active:bg-white/[0.06]"><Star size={16} className="text-[#7FE8FF]" aria-hidden="true" />Califícanos{myRating() ? ` · ${myRating()} ★` : ''}</button>
          </div>
        </motion.nav>
      )}
    </AnimatePresence>
  );
}

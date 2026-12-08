/**
 * 🛡️ Guardián de datos (v1.23.1): copia automática, almacenamiento permanente
 * y recuperación si la app aparece vacía. Lógica en services/dataGuard.ts.
 */
import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { motion } from 'framer-motion';
import { notify } from '../../services/notificationService';
import { isStandalone } from '../../services/statsService';
import { countOf, dailySnapshot, findRecoverable, requestPersistence, restoreSnapshot, snapshotNow, watchDbBlocked, readSnapshot } from '../../services/dataGuard';
import type { DataDump } from '../../services/backupService';

export default function DataGuard() {
  const [rec, setRec] = useState<DataDump | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    watchDbBlocked(() => notify({ title: 'Terminando la actualización', message: 'Cierra las otras ventanas de Mi Finanzas. Tus datos están a salvo.', type: 'info', duration: 8000 }));
    const t = window.setTimeout(async () => {
      await requestPersistence();
      const found = await findRecoverable();
      if (!alive) return;
      if (found) { setRec(found); return; }
      await dailySnapshot();
      // iPhone desde Safari: los datos de páginas no instaladas se borran tras 7 días sin abrirlas.
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      const last = Number(localStorage.getItem('mf_ios_warn') || 0);
      if (ios && !isStandalone() && Date.now() - last > 7 * 864e5 && countOf(await readSnapshot()) > 0) {
        localStorage.setItem('mf_ios_warn', String(Date.now()));
        notify({ title: 'Protege tus datos', message: 'En iPhone, Safari borra los datos de las páginas que no abres en 7 días. Agrega Mi Finanzas a tu pantalla de inicio (Compartir → Agregar a inicio).', type: 'warning', duration: 12000 });
      }
    }, 1800);
    const before = () => { snapshotNow(); };
    window.addEventListener('mf:before-update', before);
    const onHide = () => { if (document.visibilityState === 'hidden') dailySnapshot(); };
    document.addEventListener('visibilitychange', onHide);
    return () => { alive = false; window.clearTimeout(t); window.removeEventListener('mf:before-update', before); document.removeEventListener('visibilitychange', onHide); };
  }, []);

  if (!rec) return null;
  const when = new Date(rec.createdAt);
  const n = countOf(rec);
  const recover = async () => {
    setBusy(true);
    try { await restoreSnapshot(rec); notify({ title: '¡Tus datos volvieron!', message: 'La app se recargará.', type: 'success' }); window.setTimeout(() => window.location.reload(), 1200); }
    catch { notify({ title: 'No se pudo recuperar', message: 'Intenta de nuevo o restaura un respaldo desde Ajustes.', type: 'error' }); setBusy(false); }
  };
  return (
    // Va por encima de todo (guías, avisos, novedades): recuperar los datos es lo primero.
    <div role="dialog" aria-modal="true" aria-labelledby="dg-title" className="theme-dark fixed inset-0 z-[500] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
      <motion.div initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', damping: 24, stiffness: 260 }}
        className="w-full max-w-md rounded-[28px] bg-[#0E1430] ring-1 ring-white/10 p-6 text-white">
        <div className="w-14 h-14 rounded-2xl bg-brand-lime/15 text-brand-lime flex items-center justify-center"><ShieldCheck size={28} /></div>
        <h2 id="dg-title" className="text-[22px] font-extrabold mt-4">Encontré tus datos</h2>
        <p className="text-[14.5px] text-slate-200 leading-snug mt-2">
          La app está vacía, pero tengo una copia guardada en este celular del <b>{when.toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })}</b> a las {when.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })} con <b>{n} registros</b> (movimientos, pagos, mercado, préstamos y más).
        </p>
        <button disabled={busy} onClick={recover} className="mt-5 w-full h-14 rounded-2xl bg-brand-lime text-brand-ink font-extrabold disabled:opacity-50">{busy ? 'Recuperando…' : 'Recuperar mis datos'}</button>
        <button disabled={busy} onClick={() => setRec(null)} className="mt-2 w-full h-12 rounded-2xl text-slate-300 font-semibold">Empezar de cero</button>
      </motion.div>
    </div>
  );
}

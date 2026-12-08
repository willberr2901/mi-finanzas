/**
 * 🛡️ Guardián de datos (v1.23.1): copia automática, almacenamiento permanente
 * y recuperación si la app aparece vacía. Lógica en services/dataGuard.ts.
 */
import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import BottomSheet from '../ui/BottomSheet';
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
    <BottomSheet open onClose={() => setRec(null)} title="Encontré tus datos" subtitle="Copia guardada en este celular" icon={<ShieldCheck size={20} />} labelId="dg-recover">
      <p className="text-[14.5px] text-slate-200 leading-snug">
        La app está vacía, pero tengo una copia del <b>{when.toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })}</b> a las {when.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })} con <b>{n} registros</b> (movimientos, pagos, mercado, préstamos y más).
      </p>
      <button disabled={busy} onClick={recover} className="mt-5 w-full h-14 rounded-2xl bg-brand-lime text-brand-ink font-extrabold disabled:opacity-50">{busy ? 'Recuperando…' : 'Recuperar mis datos'}</button>
      <button disabled={busy} onClick={() => setRec(null)} className="mt-2 w-full h-12 rounded-2xl text-slate-300 font-semibold">Empezar de cero</button>
    </BottomSheet>
  );
}

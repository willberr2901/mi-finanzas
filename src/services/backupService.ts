/**
 * ════════════════════════════════════════════════════════════════════
 * 💾 RESPALDO CIFRADO
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: Crea y restaura el archivo .mfbackup protegido con contraseña.
 * Dónde se ve: Ajustes → Tus datos.
 * Si lo cambias: Si cambias el formato, los respaldos viejos podrían no abrir.
 * ════════════════════════════════════════════════════════════════════
 */
import { db } from '../utils/database';
import { encryptWithPassword, decryptWithPassword } from '../utils/crypto';

// Respaldo completo y cifrado (AES-256-GCM) que la persona guarda donde quiera.
// Sin la contraseña, el archivo no se puede leer.

export const TABLES = ['transactions', 'goals', 'settings', 'bills', 'billPayments', 'statements'] as const;
export const KEEP_KEYS = (k: string) => k.startsWith('miFinanzas') || (k.startsWith('mf_') && !['mf_pin', 'mf_pin_attempts', 'mf_bio_cred'].includes(k));

export interface DataDump { createdAt: string; tables: Record<string, unknown[]>; storage: Record<string, string> }

/** Reúne todos los datos de la app (base + preferencias de este celular). */
export const collectData = async (): Promise<DataDump> => {
  const tables: Record<string, unknown[]> = {};
  for (const t of TABLES) tables[t] = await (db as any)[t].toArray();
  const storage: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (KEEP_KEYS(k)) storage[k] = localStorage.getItem(k)!;
  }
  return { createdAt: new Date().toISOString(), tables, storage };
};

/** Escribe un respaldo en la app (reemplaza las tablas que trae). */
export const applyData = async (data: DataDump) => {
  await db.transaction('rw', TABLES.map(t => (db as any)[t]), async () => {
    for (const t of TABLES) {
      if (!Array.isArray(data.tables?.[t])) continue;
      await (db as any)[t].clear();
      if (data.tables[t].length) await (db as any)[t].bulkAdd(data.tables[t]);
    }
  });
  for (const [k, v] of Object.entries<string>(data.storage || {})) if (KEEP_KEYS(k)) localStorage.setItem(k, v);
};

export const exportBackup = async (password: string) => {
  const payload = await encryptWithPassword(JSON.stringify(await collectData()), password);
  const blob = new Blob([payload], { type: 'application/octet-stream' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `mi-finanzas-respaldo-${new Date().toISOString().slice(0, 10)}.mfbackup`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  try { localStorage.setItem('mf_last_backup', String(Date.now())); } catch { /* sin almacenamiento */ }
};
/** Días desde el último respaldo (null = nunca). */
export const daysSinceBackup = () => { try { const t = Number(localStorage.getItem('mf_last_backup')); return t ? Math.floor((Date.now() - t) / 86400000) : null; } catch { return null; } };
export const snoozeBackupReminder = () => { try { localStorage.setItem('mf_backup_snooze', String(Date.now())); } catch { /* */ } };
export const backupSnoozed = () => { try { return Date.now() - Number(localStorage.getItem('mf_backup_snooze') || 0) < 14 * 86400000; } catch { return false; } };

export const importBackup = async (file: File, password: string) => {
  // 🛡️ Un respaldo real pesa pocos MB: si es enorme, no es nuestro (evita que un archivo malicioso bloquee la app).
  if (file.size > 25 * 1024 * 1024) throw new Error('El archivo es demasiado grande para ser un respaldo de Mi Finanzas');
  const text = await file.text();
  let data: any;
  try { data = JSON.parse(await decryptWithPassword(text, password)); }
  catch { throw new Error('Contraseña incorrecta o archivo dañado'); }
  await applyData(data);
  return data.createdAt as string;
};

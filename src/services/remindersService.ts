/**
 * ════════════════════════════════════════════════════════════════════
 * ⏰ RECORDATORIOS PROPIOS (V3 ronda 2)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: guarda recordatorios que tú creas ("pagar el agua el 22 a las
 *   7 p. m.", "revisar la lista del mercado los viernes") con repetición
 *   (una vez, diario, semanal o mensual) y te dice cuáles tocan cada día.
 *   Los de hoy salen en Avisos (alertsService) y se pueden poner en el
 *   calendario del celular (archivo .ics o Google Calendar).
 * Se guardan solo en este celular (clave mf_reminders_v1). Es un dato NUEVO:
 * no cambia ni borra nada de lo que ya tenías.
 * Dónde se ve: Menú → Recordatorios (/recordatorios).
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useState } from 'react';

export type Repeat = 'una' | 'diario' | 'semanal' | 'mensual';
export interface Reminder { id: string; title: string; date: string; time: string; repeat: Repeat; on: boolean; emoji: string; createdAt: number }

const KEY = 'mf_reminders_v1';
const EVENT = 'mf:reminders-changed';
const load = (): Reminder[] => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const save = (l: Reminder[]) => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* sin espacio */ } window.dispatchEvent(new Event(EVENT)); };

export const listReminders = () => load().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
export const addReminder = (r: Omit<Reminder, 'id' | 'createdAt' | 'on'>) => {
  const it: Reminder = { ...r, id: crypto.randomUUID(), createdAt: Date.now(), on: true };
  save([...load(), it]); return it;
};
export const updateReminder = (id: string, patch: Partial<Reminder>) => save(load().map(r => (r.id === id ? { ...r, ...patch } : r)));
export const removeReminder = (id: string) => save(load().filter(r => r.id !== id));

export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

/** ¿Este recordatorio toca el día `day`? */
export function occursOn(r: Reminder, day: Date): boolean {
  const start = parse(r.date);
  const d0 = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  if (d0 < start) return false;
  if (r.repeat === 'una') return isoDay(d0) === r.date;
  if (r.repeat === 'diario') return true;
  if (r.repeat === 'semanal') return d0.getDay() === start.getDay();
  const last = new Date(d0.getFullYear(), d0.getMonth() + 1, 0).getDate();
  return d0.getDate() === Math.min(start.getDate(), last);
}

export const remindersOn = (day: Date, list = load()) => list.filter(r => r.on && occursOn(r, day)).sort((a, b) => a.time.localeCompare(b.time));

export const REPEAT_LABEL: Record<Repeat, string> = { una: 'Una vez', diario: 'Todos los días', semanal: 'Cada semana', mensual: 'Cada mes' };

export const timeLabel = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  const ap = h < 12 ? 'a. m.' : 'p. m.';
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${ap}`;
};

const pad = (n: number) => String(n).padStart(2, '0');
const stamp = (x: Date) => `${x.getFullYear()}${pad(x.getMonth() + 1)}${pad(x.getDate())}T${pad(x.getHours())}${pad(x.getMinutes())}00`;
const RRULE: Record<Repeat, string | null> = { una: null, diario: 'FREQ=DAILY', semanal: 'FREQ=WEEKLY', mensual: 'FREQ=MONTHLY' };
const startOf = (r: Reminder) => { const d = parse(r.date); const [h, m] = r.time.split(':').map(Number); d.setHours(h, m, 0, 0); return d; };

/** Archivo .ics para ponerlo en el calendario del celular (suena aunque no abras la app). */
export function reminderICS(r: Reminder): string {
  const d = startOf(r); const end = new Date(d.getTime() + 10 * 60000);
  const now = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const rule = RRULE[r.repeat];
  const safe = r.title.replace(/[\r\n,;]/g, ' ');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mi Finanzas//ES', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', `UID:${r.id}@mi-finanzas`, `DTSTAMP:${now}`, `DTSTART:${stamp(d)}`, `DTEND:${stamp(end)}`,
    ...(rule ? [`RRULE:${rule}`] : []),
    `SUMMARY:${safe} · Mi Finanzas`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${safe}`, 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}
export function downloadReminderICS(r: Reminder) {
  const blob = new Blob([reminderICS(r)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'recordatorio-mi-finanzas.ics';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function useReminders() {
  const [list, setList] = useState<Reminder[]>(listReminders);
  useEffect(() => {
    const on = () => setList(listReminders());
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return list;
}

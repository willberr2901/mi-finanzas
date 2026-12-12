/**
 * ════════════════════════════════════════════════════════════════════
 * ⏰ RECORDATORIOS (diseño V3 ronda 2, pantalla K del lienzo)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: una semana arriba (con punto rojo donde hay algo) y, para el
 *   día elegido, todo lo que te toca: pagos que vencen, préstamos con
 *   fecha, tu recordatorio diario de gastos y los recordatorios que creas
 *   tú. Los tuyos se prenden/apagan, se borran y se ponen en el calendario
 *   del celular. Kai sugiere uno según tus pagos.
 * No borra nada: los pagos y préstamos se leen de donde ya estaban.
 * Datos propios: services/remindersService.ts
 * ════════════════════════════════════════════════════════════════════
 */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, CalendarPlus, Trash2 } from 'lucide-react';
import ModuleHeader from '../components/ui/ModuleHeader';
import BottomSheet from '../components/ui/BottomSheet';
import Kai from '../components/assistant/Kai';
import { useMonthData } from '../services/useMonthData';
import { useLoans, leftOf } from '../services/loansService';
import { addReminder, updateReminder, removeReminder, downloadReminderICS, occursOn, isoDay, timeLabel, REPEAT_LABEL, useReminders, type Repeat, type Reminder } from '../services/remindersService';
import { formatCOP } from '../utils/format';
import { haptic } from '../utils/haptics';
import { notify } from '../services/notificationService';

const WD = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const EMOJIS = ['⏰', '💡', '💧', '🧾', '🛒', '💳', '🏠', '💊', '🎁', '🚌'];

interface Row { key: string; emoji: string; bg: string; col: string; tag: string; title: string; sub: string; to?: string; rem?: Reminder }

export default function RemindersPage() {
  const navigate = useNavigate();
  const d = useMonthData();
  const loans = useLoans();
  const mine = useReminders();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 7 }, (_, i) => { const x = new Date(today); x.setDate(x.getDate() + i); return x; });
  const [sel, setSel] = useState(0);
  const [sheet, setSheet] = useState(false);
  const [form, setForm] = useState({ title: '', date: isoDay(today), time: '19:00', repeat: 'una' as Repeat, emoji: '⏰' });

  const rowsFor = (day: Date): Row[] => {
    const iso = isoDay(day);
    const out: Row[] = [];
    for (const b of d.bills) {
      if (!b.paid && isoDay(b.dueDate) === iso) out.push({ key: 'b' + b.bill.id, emoji: b.bill.kind === 'tarjeta' ? '💳' : b.bill.kind === 'deuda' ? '🏦' : '🧾', bg: '#FFE4D2', col: '#FF5A5F', tag: 'VENCE', title: `Vence ${b.bill.name}`, sub: `${formatCOP(b.bill.amount)} · en Pagos`, to: '/pagos' });
    }
    for (const l of loans) {
      if (l.due === iso && leftOf(l) > 0) out.push({ key: 'l' + l.id, emoji: '🤝', bg: '#EDE7FF', col: '#FF8A3D', tag: 'PRÉSTAMO', title: l.dir === 'meDeben' ? `${l.person} quedó en pagarte` : `Quedaste en pagarle a ${l.person}`, sub: `${formatCOP(leftOf(l))} · en Préstamos`, to: '/prestamos' });
    }
    if (d.prefs.reminder?.enabled) out.push({ key: 'daily', emoji: '📝', bg: '#FFF4CC', col: '#2F6BFF', tag: 'DIARIO', title: 'Anotar los gastos del día', sub: `Todos los días · ${timeLabel(d.prefs.reminder.time)}`, to: '/ajustes' });
    for (const r of mine) if (occursOn(r, day)) out.push({ key: 'r' + r.id, emoji: r.emoji, bg: '#DCE6FF', col: '#8B6CFF', tag: REPEAT_LABEL[r.repeat].toUpperCase(), title: r.title, sub: `${REPEAT_LABEL[r.repeat]} · ${timeLabel(r.time)}`, rem: r });
    return out;
  };
  const busy = days.map(x => rowsFor(x).some(r => !r.rem || r.rem.on));
  const rows = rowsFor(days[sel]);
  const weekCount = days.reduce((n, x) => n + rowsFor(x).filter(r => !r.rem || r.rem.on).length, 0);
  const openNew = () => { setForm(f => ({ ...f, date: isoDay(days[sel]) })); setSheet(true); };

  // Kai sugiere: el próximo pago fijo sin recordatorio propio
  const suggestion = useMemo(() => {
    const next = d.upcoming.find(b => !b.paid && b.daysLeft >= 1 && !mine.some(r => r.title.toLowerCase().includes(b.bill.name.toLowerCase())));
    if (!next) return null;
    const day = new Date(next.dueDate); day.setDate(day.getDate() - 1);
    if (day < today) return null;
    return { title: `Pagar ${next.bill.name}`, date: isoDay(day), when: `${day.getDate()} de ${MONTHS[day.getMonth()]}` };
  }, [d.upcoming, mine]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = () => {
    if (!form.title.trim()) return;
    addReminder({ ...form, title: form.title.trim() });
    haptic('success'); setSheet(false);
    notify({ title: 'Recordatorio creado', message: `${form.title.trim()} · ${timeLabel(form.time)}`, type: 'success', log: false });
    setForm(f => ({ ...f, title: '' }));
  };
  const dateLabel = (x: Date) => sel === 0 && isoDay(x) === isoDay(today) ? `HOY, ${WD[x.getDay()].toUpperCase()} ${x.getDate()}` : `${WD[x.getDay()].toUpperCase()} ${x.getDate()} DE ${MONTHS[x.getMonth()].toUpperCase()}`;

  return (
    <div className="pb-32">
      <ModuleHeader module="recordatorios" />
      <section className="theme-dark rounded-[28px] bg-[#000] border border-[#262A35] p-3.5">
        <div className="flex items-center justify-between px-1">
          <b className="v3-head text-[17px] font-semibold text-[#FFFFFF] capitalize">{MONTHS[days[sel].getMonth()]}</b>
          <span className="text-[11.5px] text-slate-300">Esta semana: {weekCount} {weekCount === 1 ? 'cosa' : 'cosas'}</span>
        </div>
        <div className="flex justify-between gap-1 mt-2.5">
          {days.map((x, i) => (
            <button key={i} onClick={() => { setSel(i); haptic('light'); }} aria-pressed={sel === i} aria-label={`${WD[x.getDay()]} ${x.getDate()}`}
              className={`flex-1 max-w-[46px] h-[64px] rounded-[20px] flex flex-col items-center justify-center gap-0.5 ${sel === i ? 'bg-[#C6F432] text-[#111216]' : 'bg-white/[0.07] text-[#FFFFFF]'}`}>
              <span className="text-[10.5px] opacity-70">{WD[x.getDay()]}</span>
              <span className="text-[16px] font-bold">{x.getDate()}</span>
              <span className={`w-1.5 h-1.5 rounded-full ${busy[i] ? (sel === i ? 'bg-[#111216]' : 'bg-[#FF5A5F]') : 'bg-transparent'}`} />
            </button>
          ))}
        </div>
      </section>

      <p className="mt-4 v3-head text-[16px] font-semibold text-white capitalize">{dateLabel(days[sel]).toLowerCase()}</p>
      <ul className="mt-2 flex flex-col gap-2.5">
        {rows.length === 0 && (
          <li className="h-[72px] rounded-[22px] bg-surface px-3.5 flex items-center gap-3">
            <span className="w-[42px] h-[42px] rounded-[14px] bg-black/[0.04] [html:not(.light)_&]:bg-white/[0.06] flex items-center justify-center text-[19px]" aria-hidden="true">🌤️</span>
            <span><span className="block text-[14px] font-bold text-white">Nada para este día</span><span className="block text-[12px] text-slate-400">Toca + para agregar uno</span></span>
          </li>
        )}
        {rows.map(r => (
          <li key={r.key} className={`min-h-[72px] rounded-[22px] bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] pl-0 pr-3 py-2 flex items-center gap-3 overflow-hidden ${r.rem && !r.rem.on ? 'opacity-60' : ''}`}>
            <span className="self-stretch w-1.5 rounded-r-full shrink-0" style={{ background: r.col }} aria-hidden="true" />
            <span className="w-[42px] h-[42px] rounded-[14px] flex items-center justify-center text-[19px] shrink-0" style={{ background: r.bg }} aria-hidden="true">{r.emoji}</span>
            <button className="flex-1 min-w-0 text-left" onClick={() => r.to && navigate(r.to)} disabled={!r.to}>
              <span className="flex items-center gap-1.5 min-w-0"><span className="text-[14px] font-bold text-white truncate">{r.title}</span><span className="shrink-0 text-[9.5px] font-bold px-1.5 py-[2px] rounded-full" style={{ background: r.col + '22', color: r.col }}>{r.tag}</span></span>
              <span className="block text-[12px] text-slate-400 truncate">{r.sub}</span>
            </button>
            {r.rem && (
              <>
                <button onClick={() => downloadReminderICS(r.rem!)} aria-label={`Poner ${r.rem.title} en el calendario`} className="w-9 h-9 rounded-full bg-black/[0.05] [html:not(.light)_&]:bg-white/[0.08] text-white flex items-center justify-center"><CalendarPlus size={16} /></button>
                <button onClick={() => { removeReminder(r.rem!.id); haptic('light'); }} aria-label={`Borrar ${r.rem.title}`} className="w-9 h-9 rounded-full bg-black/[0.05] [html:not(.light)_&]:bg-white/[0.08] text-white flex items-center justify-center"><Trash2 size={15} /></button>
                <button role="switch" aria-checked={r.rem.on} aria-label={`${r.rem.on ? 'Apagar' : 'Encender'} ${r.rem.title}`} onClick={() => updateReminder(r.rem!.id, { on: !r.rem!.on })}
                  className={`w-[46px] h-7 rounded-full p-[3px] flex shrink-0 ${r.rem.on ? 'bg-[#111216] justify-end' : 'bg-black/[0.15] [html:not(.light)_&]:bg-white/20 justify-start'}`}>
                  <span className={`w-[22px] h-[22px] rounded-full ${r.rem.on ? 'bg-[#C6F432]' : 'bg-[#FFFFFF]'}`} />
                </button>
              </>
            )}
          </li>
        ))}
      </ul>

      {suggestion && (
        <div className="theme-dark mt-4 rounded-[24px] bg-[#111216] p-3.5">
          <div className="flex items-center gap-2.5"><Kai size={44} mood="feliz" still /><p className="text-[13.5px] leading-[19px] text-[#FFFFFF]">Kai sugiere: <b>"{suggestion.title}"</b> el {suggestion.when}, un día antes de que venza.</p></div>
          <div className="flex gap-2 mt-3">
            <button onClick={() => { addReminder({ title: suggestion.title, date: suggestion.date, time: '09:00', repeat: 'una', emoji: '💳' }); haptic('success'); }} className="flex-1 h-[42px] rounded-full bg-[#C6F432] text-[#111216] text-[13px] font-bold">Sí, agrégalo</button>
            <button onClick={() => { setForm(f => ({ ...f, title: suggestion.title, date: suggestion.date })); setSheet(true); }} className="h-[42px] px-4 rounded-full bg-[#FFFFFF]/10 text-[#FFFFFF] text-[13px] font-semibold">Cambiar</button>
          </div>
        </div>
      )}
      <p className="mt-4 rounded-[18px] bg-[#ECF9C6] [html:not(.light)_&]:bg-[#C6F432]/10 px-3.5 py-3 text-[12.5px] leading-[17px] text-[#3F5A00] [html:not(.light)_&]:text-[#C6F432]">
        ✓ Tus pagos, préstamos y el recordatorio diario siguen donde estaban. Los de hoy salen en Avisos, y con 🗓️ los pones en el calendario del celular para que suenen aunque no abras la app.
      </p>

      <div className="fixed left-4 right-4 bottom-[calc(env(safe-area-inset-bottom,0px)_+_18px)] max-w-md mx-auto z-30">
        <button onClick={openNew} className="w-full h-14 rounded-full bg-[#C6F432] text-[#111216] text-[15px] font-bold flex items-center justify-center gap-2 shadow-[0_12px_26px_rgba(198,244,50,0.3)] active:scale-[0.98]"><Plus size={19} strokeWidth={2.6} />Nuevo recordatorio</button>
      </div>

      <BottomSheet open={sheet} onClose={() => setSheet(false)} title="Nuevo recordatorio" subtitle="Te aviso el día y la hora que elijas" icon={<Plus size={20} />} labelId="rec-new">
        <label className="block text-[13px] text-slate-400 mb-1.5" htmlFor="rec-title">¿Qué te recuerdo?</label>
        <input id="rec-title" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} maxLength={60} placeholder="Ej: Pagar el agua"
          className="w-full h-14 px-4 rounded-2xl bg-surface border border-black/[0.06] [html:not(.light)_&]:border-white/10 text-white text-base outline-none focus:border-[#2F6BFF]" />
        <div className="flex gap-1.5 mt-2.5 overflow-x-auto pb-1">
          {EMOJIS.map(e => <button key={e} onClick={() => setForm(f => ({ ...f, emoji: e }))} aria-pressed={form.emoji === e} className={`w-10 h-10 shrink-0 rounded-full text-[18px] ${form.emoji === e ? 'bg-[#111216]' : 'bg-surface'}`}>{e}</button>)}
        </div>
        <div className="grid grid-cols-2 gap-2 mt-3">
          <label className="text-[13px] text-slate-400">Día<input type="date" value={form.date} min={isoDay(today)} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} className="mt-1 w-full h-12 px-3 rounded-2xl bg-surface border border-black/[0.06] [html:not(.light)_&]:border-white/10 text-white" /></label>
          <label className="text-[13px] text-slate-400">Hora<input type="time" value={form.time} onChange={e => setForm(f => ({ ...f, time: e.target.value }))} className="mt-1 w-full h-12 px-3 rounded-2xl bg-surface border border-black/[0.06] [html:not(.light)_&]:border-white/10 text-white" /></label>
        </div>
        <p className="text-[13px] text-slate-400 mt-3 mb-1.5">Se repite</p>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(REPEAT_LABEL) as Repeat[]).map(k => (
            <button key={k} onClick={() => setForm(f => ({ ...f, repeat: k }))} aria-pressed={form.repeat === k}
              className={`h-9 px-3.5 rounded-full text-[13px] font-semibold ${form.repeat === k ? 'bg-[#111216] text-[#FFFFFF]' : 'bg-surface text-white'}`}>{REPEAT_LABEL[k]}</button>
          ))}
        </div>
        <button onClick={save} disabled={!form.title.trim()} className="mt-5 w-full h-14 rounded-full bg-[#111216] text-[#FFFFFF] font-semibold disabled:opacity-40">Guardar recordatorio</button>
      </BottomSheet>
    </div>
  );
}

/**
 * ════════════════════════════════════════════════════════════════════
 * 💬 KAI CHAT (diseño V3 ronda 2, pantalla I del lienzo)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: conversas con Kai Gotita. Le escribes, le hablas (micrófono)
 *   o tocas una pregunta rápida, y responde con TUS datos: deudas, gastos
 *   de hoy, pagos de la semana, mercado, nómina, préstamos y metas.
 *   Cada respuesta trae una lista y botones para actuar (Ver pagos,
 *   Anotar un gasto…). El botón de bocina lee la respuesta en voz alta.
 * Todo pasa en el celular. El "cerebro" está en services/kaiBrain.ts.
 * Dónde se ve: Inicio → franja de Kai, Ajustes → Kai, o /kai.
 * ════════════════════════════════════════════════════════════════════
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, Mic, Send, Volume2, VolumeX } from 'lucide-react';
import KaiGotita from '../components/assistant/KaiGotita';
import { canSpeak, speak, stopSpeaking } from '../services/voice/kaiVoice';
import { isVoiceSupported, listen } from '../services/voice/speech';
import { useMonthData } from '../services/useMonthData';
import { useLoans, leftOf } from '../services/loansService';
import { useMarket, estimateList, lastPrice, getBudget } from '../services/market/marketStore';
import { getProfile, getMonth, ymOf } from '../services/payroll/payrollStore';
import { answer, matchIntent, QUICK_ASKS, type BrainData, type Intent, type KaiAnswer } from '../services/kaiBrain';
import { haptic } from '../utils/haptics';

interface Msg { id: number; me?: string; kai?: KaiAnswer }

const nextPay = (payDay: number, now = new Date()) => {
  const mk = (y: number, m: number) => new Date(y, m, Math.min(payDay, new Date(y, m + 1, 0).getDate()));
  let d = mk(now.getFullYear(), now.getMonth());
  if (d < new Date(now.getFullYear(), now.getMonth(), now.getDate())) d = mk(now.getFullYear(), now.getMonth() + 1);
  return d;
};

export default function KaiPage() {
  const navigate = useNavigate();
  const d = useMonthData();
  const loans = useLoans();
  const market = useMarket();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [speaking, setSpeaking] = useState<number | null>(null);
  const [listening, setListening] = useState(false);
  const stopListen = useRef<() => void>(() => {});
  const endRef = useRef<HTMLDivElement>(null);
  const voice = canSpeak();
  const mic = isVoiceSupported();
  const name = localStorage.getItem('miFinanzasUserName');

  const data: BrainData = useMemo(() => {
    const profile = getProfile();
    const payDate = profile ? nextPay(profile.payDay) : null;
    const pending = market.items.filter(i => !i.checked);
    const est = estimateList(pending);
    return {
      name, base: d.base, perDayAllowed: d.perDayAllowed, left: d.left, daysLeft: d.daysLeft, expense: d.s.expense,
      bills: d.bills.filter(b => b.bill.active).map(b => ({
        name: b.bill.name, kind: b.bill.kind, amount: b.bill.amount, daysLeft: b.daysLeft, paid: b.paid,
        minimum: b.statement?.minimum, total: b.statement ? Math.max(0, b.statement.total - b.statement.paid) : undefined,
        installments: b.bill.totalInstallments ? [Math.min(b.bill.totalInstallments, (b.bill.paidInstallments ?? 0) + 1), b.bill.totalInstallments] as [number, number] : undefined,
      })),
      loans: loans.map(l => ({ person: l.person, dir: l.dir, left: leftOf(l), due: l.due })),
      market: { pending: pending.map(i => ({ name: i.name, qty: i.qty, price: lastPrice(i.name) })), estimate: est.total, unknown: est.unknown, budget: getBudget() },
      goals: d.goals.map(g => ({ name: g.name, current: g.currentAmount, target: g.targetAmount })),
      payroll: profile && payDate ? { payDate, net: getMonth(ymOf(payDate)).estimatedNet } : null,
    };
  }, [d, loans, market.items, name]);

  // Saludo al entrar (cuando ya cargaron los datos)
  useEffect(() => {
    if (!d.loaded || msgs.length) return;
    setMsgs([{ id: 1, kai: answer('hola', data) }]);
  }, [d.loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [msgs.length]);
  useEffect(() => () => { stopSpeaking(); stopListen.current(); }, []);

  const ask = (q: string, intent?: Intent) => {
    const t = q.trim(); if (!t) return;
    haptic('light'); stopSpeaking(); setSpeaking(null);
    const a = answer(intent ?? matchIntent(t), data);
    const id = Date.now();
    setMsgs(m => [...m, { id, me: t }, { id: id + 1, kai: a }]);
    setText('');
  };
  const say = (m: Msg) => {
    if (!m.kai) return;
    if (speaking === m.id) { stopSpeaking(); setSpeaking(null); return; }
    const words = [m.kai.text, ...(m.kai.rows ?? []).map(r => `${r.name}, ${r.amount}`), m.kai.tip ?? ''].join('. ');
    setSpeaking(m.id); speak(words, () => setSpeaking(null));
  };
  const act = (a: NonNullable<KaiAnswer['actions']>[number]) => {
    haptic('light'); stopSpeaking();
    if (a.event) { navigate('/'); setTimeout(() => window.dispatchEvent(new CustomEvent('mf:quick-add', { detail: a.event === 'gasto' ? 'expense' : a.event === 'ingreso' ? 'income' : 'voice' })), 250); return; }
    if (a.to) navigate(a.to);
  };
  const toggleMic = () => {
    if (listening) { stopListen.current(); setListening(false); return; }
    haptic('light'); stopSpeaking(); setListening(true);
    let last = '';
    stopListen.current = listen({
      onText: (t) => { last = t; setText(t); },
      onEnd: () => { setListening(false); if (last.trim()) ask(last); },
    });
  };
  const goBack = () => { stopSpeaking(); stopListen.current(); if (((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0) navigate(-1); else navigate('/'); };
  const lastKaiMsg = [...msgs].reverse().find(m => m.kai);
  const lastKai = lastKaiMsg?.kai;
  const mood = listening ? 'pensando' : speaking ? 'hablando' : lastKai?.mood ?? 'feliz';
  const dark = 'bg-[#111216] text-[#FFFFFF] [html:not(.light)_&]:bg-[#C6F432] [html:not(.light)_&]:text-[#111216]';

  return (
    <div className="fixed inset-0 z-[60] bg-appbg flex flex-col">
      <div className="max-w-md w-full mx-auto px-4 pt-[max(12px,env(safe-area-inset-top))] flex items-center gap-2.5 min-h-[68px]">
        <button onClick={goBack} aria-label="Volver" className="w-11 h-11 shrink-0 rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] flex items-center justify-center text-white active:scale-95"><ChevronLeft size={22} /></button>
        <KaiGotita size={46} mood={mood} title="Kai" />
        <div className="flex-1 min-w-0">
          <p className="v3-head text-[18px] font-semibold text-white leading-6">Kai</p>
          <p className="text-[12px] text-slate-400 flex items-center gap-1.5"><span className="w-[7px] h-[7px] rounded-full bg-[#22C55E]" />{listening ? 'Te escucho…' : speaking ? 'Hablando…' : 'Responde con tus datos'}</p>
        </div>
        {voice && lastKaiMsg && (
          <button onClick={() => say(lastKaiMsg)} aria-label={speaking ? 'Callar a Kai' : 'Leer en voz alta'} className="w-11 h-11 shrink-0 rounded-full bg-surface shadow-[0_4px_14px_rgba(16,24,40,0.06)] flex items-center justify-center text-white active:scale-95">{speaking ? <VolumeX size={19} /> : <Volume2 size={19} />}</button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="max-w-md mx-auto px-4 pb-4 pt-2 flex flex-col gap-2.5" aria-live="polite">
          <AnimatePresence initial={false}>
            {msgs.map(m => m.me ? (
              <motion.div key={m.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                className={`self-end max-w-[80%] rounded-[20px] rounded-br-md px-3.5 py-2.5 text-[14px] ${dark}`}>{m.me}</motion.div>
            ) : m.kai ? (
              <motion.div key={m.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
                className="self-start w-[88%] rounded-[20px] rounded-bl-md bg-surface p-3 shadow-[0_4px_14px_rgba(16,24,40,0.05)]">
                <div className="flex items-start gap-2">
                  <p className="flex-1 text-[14px] leading-5 text-white">{m.kai.text}</p>
                  {voice && <button onClick={() => say(m)} aria-label={speaking === m.id ? 'Callar a Kai' : 'Escuchar respuesta'} className="w-8 h-8 shrink-0 rounded-full bg-[#C6F432] text-[#111216] flex items-center justify-center">{speaking === m.id ? <VolumeX size={15} /> : <Volume2 size={15} />}</button>}
                </div>
                {!!m.kai.rows?.length && (
                  <ul className="mt-2.5 flex flex-col gap-1.5">
                    {m.kai.rows.map((r, k) => (
                      <li key={k} className="h-[50px] rounded-[14px] bg-black/[0.04] [html:not(.light)_&]:bg-white/[0.05] px-2.5 flex items-center gap-2.5">
                        <span className="w-[34px] h-[34px] rounded-[11px] bg-surface flex items-center justify-center text-[16px]" aria-hidden="true">{r.emoji}</span>
                        <span className="flex-1 min-w-0"><span className="block text-[13.5px] font-bold text-white truncate">{r.name}</span><span className={`block text-[11.5px] truncate ${r.tone === 'bad' ? 'text-[#FF5A5F] font-semibold' : 'text-slate-400'}`}>{r.sub}</span></span>
                        <span className="text-[13.5px] font-bold text-white tabular-nums">{r.amount}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {m.kai.tip && <p className="mt-2.5 text-[13px] leading-[18px] text-slate-400">💡 {m.kai.tip}</p>}
                {!!m.kai.actions?.length && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {m.kai.actions.map((a, k) => (
                      <button key={a.label} onClick={() => act(a)}
                        className={`h-[34px] px-3 rounded-full text-[12.5px] font-semibold active:scale-95 ${k === 0 ? dark : 'bg-black/[0.05] [html:not(.light)_&]:bg-white/[0.08] text-white'}`}>{a.label}</button>
                    ))}
                  </div>
                )}
              </motion.div>
            ) : null)}
          </AnimatePresence>
          <div ref={endRef} />
        </div>
      </div>

      <div className="max-w-md w-full mx-auto pb-[max(14px,env(safe-area-inset-bottom))]">
        <div className="flex gap-1.5 overflow-x-auto px-4 pb-2.5 [scrollbar-width:none]">
          {QUICK_ASKS.map(q => (
            <button key={q.label} onClick={() => ask(q.label, q.intent)} className="shrink-0 h-9 px-3.5 rounded-full bg-surface text-white text-[12.5px] font-semibold whitespace-nowrap active:scale-95">{q.label}</button>
          ))}
        </div>
        <form className="mx-4 h-[52px] rounded-full bg-surface shadow-[0_10px_26px_rgba(16,24,40,0.10)] flex items-center gap-2 pl-4 pr-1.5" onSubmit={e => { e.preventDefault(); ask(text); }}>
          <input value={text} onChange={e => setText(e.target.value)} placeholder={listening ? 'Te escucho…' : 'Pregúntale a Kai…'} aria-label="Escríbele a Kai"
            className="flex-1 min-w-0 bg-transparent outline-none text-[15px] text-white placeholder-slate-400" />
          {text.trim()
            ? <button type="submit" aria-label="Enviar" className="w-10 h-10 rounded-full bg-[#C6F432] text-[#111216] flex items-center justify-center"><Send size={17} /></button>
            : mic && <button type="button" onClick={toggleMic} aria-pressed={listening} aria-label={listening ? 'Dejar de escuchar' : 'Hablarle a Kai'}
                className={`w-10 h-10 rounded-full flex items-center justify-center ${listening ? 'bg-[#FF5A5F] text-[#FFFFFF] animate-pulse' : 'bg-[#C6F432] text-[#111216]'}`}><Mic size={17} /></button>}
        </form>
      </div>
    </div>
  );
}

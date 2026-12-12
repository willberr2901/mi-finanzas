/**
 * 🎬 MINI "VIDEOS" DE LA VERSIÓN 3 (ronda 2)
 * Pantallitas animadas con una mano que toca, para que las novedades se VEAN
 * en vez de leerse (pedido de Gato, 11-dic-2026). Se repiten solas.
 * Se usan en services/releaseStories.ts a través de DEMOS (FeatureDemos.tsx).
 */
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft, Plus, Mic } from 'lucide-react';
import Kai from '../assistant/Kai';

const loop = { repeat: Infinity, repeatDelay: 0.6 };
const D = 4.2; // duración de cada "video" en segundos

/** Celular claro con marco oscuro, como la app V3. */
const PhoneV3 = ({ children }: { children: React.ReactNode }) => (
  <div className="relative w-[190px] h-[300px] rounded-[30px] bg-[#EEF0F5] ring-[6px] ring-[#22252E] shadow-2xl shadow-black/50 overflow-hidden mx-auto text-[#111216]">{children}</div>
);

/** Mano que llega y toca en (x, y) a los `at` segundos del video, con onda azul. */
function Finger({ x, y, at }: { x: number; y: number; at: number }) {
  const t = at / D;
  return (
    <>
      <motion.span aria-hidden="true" className="absolute w-9 h-9 -ml-[18px] -mt-[18px] rounded-full border-[3px] border-[#2F6BFF]" style={{ left: x, top: y }}
        animate={{ scale: [0.4, 0.4, 1.6, 1.6], opacity: [0, 0, 0.9, 0] }} transition={{ duration: D, times: [0, t, t + 0.08, t + 0.2], ...loop }} />
      <motion.span aria-hidden="true" className="absolute text-[30px] leading-none" style={{ left: x - 6, top: y - 4 }}
        animate={{ x: [60, 0, 0, 0, 60], y: [80, 0, 4, 0, 80], opacity: [0, 1, 1, 1, 0] }} transition={{ duration: D, times: [0, t - 0.06, t, t + 0.1, 1], ...loop }}>👆</motion.span>
    </>
  );
}

/** ➕ Toca el + y escribe el valor con el teclado grande. */
export function DemoV3Plus() {
  const [n, setN] = useState('');
  useEffect(() => {
    const seq = ['', '', '2', '24', '245', '2450', '24500', '24500'];
    let k = 0;
    const id = window.setInterval(() => { k = (k + 1) % seq.length; setN(seq[k]); }, D * 1000 / seq.length);
    return () => window.clearInterval(id);
  }, []);
  return (
    <PhoneV3>
      <div className="px-3 pt-4 text-center">
        <p className="text-[9px] text-[#6B7280]">Gasto · Mercado</p>
        <p className="v3-head text-[24px] font-semibold">${n ? Number(n).toLocaleString('es-CO') : '0'}</p>
        <span className="inline-flex mt-1 h-5 px-2 rounded-full bg-[#2F6BFF] text-[#FFFFFF] text-[8px] font-bold items-center">Kai: Mercado</span>
      </div>
      <div className="grid grid-cols-3 gap-1.5 px-3 mt-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', '⌫'].map(k => <span key={k} className="h-8 rounded-xl bg-[#FFFFFF] text-[12px] font-semibold flex items-center justify-center">{k}</span>)}
      </div>
      <div className="absolute left-3 right-3 bottom-3 h-9 rounded-full bg-[#111216] text-[#FFFFFF] text-[10px] font-semibold flex items-center justify-center">Guardar gasto</div>
      <Finger x={95} y={134} at={1.2} />
    </PhoneV3>
  );
}

/** 💬 Le preguntas a Kai y te responde con tus datos. */
export function DemoV3KaiChat() {
  return (
    <PhoneV3>
      <div className="flex items-center gap-1.5 px-3 pt-3"><Kai size={30} mood="hablando" still /><span className="text-[11px] font-semibold">Kai</span><span className="ml-auto w-1.5 h-1.5 rounded-full bg-[#22C55E]" /></div>
      <div className="px-3 mt-2 flex flex-col gap-1.5">
        <motion.span className="self-end max-w-[130px] rounded-2xl rounded-br-md bg-[#111216] text-[#FFFFFF] text-[9.5px] px-2.5 py-1.5"
          animate={{ opacity: [0, 1, 1, 0], y: [8, 0, 0, 0] }} transition={{ duration: D, times: [0, 0.12, 0.92, 1], ...loop }}>¿Qué deudas tengo?</motion.span>
        <motion.div className="self-start w-[150px] rounded-2xl rounded-bl-md bg-[#FFFFFF] p-2"
          animate={{ opacity: [0, 0, 1, 1, 0], y: [8, 8, 0, 0, 0] }} transition={{ duration: D, times: [0, 0.3, 0.42, 0.92, 1], ...loop }}>
          <p className="text-[9px]">Tienes 3. La Visa vence el 15:</p>
          {[['💳 Visa', '$1.450.000'], ['🏍️ Moto', '$6.300.000'], ['🤝 Yeimmy', '$300.000']].map(([a, b]) => (
            <p key={a} className="mt-1 flex justify-between rounded-lg bg-[#F4F5F8] px-1.5 py-1 text-[8.5px] font-semibold"><span>{a}</span><span>{b}</span></p>
          ))}
          <div className="mt-1.5 flex gap-1"><span className="h-5 px-2 rounded-full bg-[#111216] text-[#FFFFFF] text-[8px] font-semibold flex items-center">Abonar</span><span className="h-5 px-2 rounded-full bg-[#F4F5F8] text-[8px] font-semibold flex items-center">Recordarme</span></div>
        </motion.div>
      </div>
      <div className="absolute left-3 right-3 bottom-3 h-9 rounded-full bg-[#FFFFFF] px-3 flex items-center text-[9px] text-[#6B7280]">Escríbele a Kai…<span className="ml-auto w-7 h-7 -mr-2 rounded-full bg-[#111216] text-[#C6F432] flex items-center justify-center"><Mic size={12} /></span></div>
    </PhoneV3>
  );
}

/** ← Cada pantalla tiene su flecha para volver. */
export function DemoV3Back() {
  return (
    <PhoneV3>
      <div className="flex items-center gap-2 px-3 pt-3">
        <span className="w-8 h-8 rounded-full bg-[#FFFFFF] flex items-center justify-center shadow"><ChevronLeft size={16} /></span>
        <span className="v3-head text-[13px] font-semibold">Préstamos</span>
      </div>
      <div className="mx-3 mt-3 h-[70px] rounded-2xl bg-[#111216] p-2.5 text-[#FFFFFF]"><p className="text-[8px] text-[#A1A6B4]">Te deben</p><p className="v3-head text-[17px] font-semibold">$480.000</p></div>
      {[1, 2].map(k => <div key={k} className="mx-3 mt-2 h-[52px] rounded-2xl bg-[#FFFFFF]" />)}
      <motion.div className="absolute inset-0 bg-[#EEF0F5] px-3 pt-3" animate={{ x: ['100%', '100%', '0%', '0%', '100%'] }} transition={{ duration: D, times: [0, 0.4, 0.5, 0.9, 1], ...loop }}>
        <p className="v3-head text-[13px] font-semibold">Inicio</p>
        <div className="mt-2 h-[90px] rounded-2xl bg-[#111216]" />
        <div className="mt-2 grid grid-cols-2 gap-1.5"><div className="h-[70px] rounded-2xl bg-[#C6F432]" /><div className="h-[70px] rounded-2xl bg-[#2F6BFF]" /></div>
      </motion.div>
      <Finger x={28} y={28} at={1.6} />
    </PhoneV3>
  );
}

/** 💼 Mueve tu comisión y el pago cambia al instante. */
export function DemoV3Payroll() {
  const vals = ['$2.010.300', '$2.184.300', '$2.368.500', '$2.184.300'];
  const [k, setK] = useState(0);
  useEffect(() => { const id = window.setInterval(() => setK(x => (x + 1) % vals.length), D * 1000 / vals.length); return () => window.clearInterval(id); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const pos = [20, 50, 80, 50][k];
  return (
    <PhoneV3>
      <div className="mx-3 mt-4 rounded-2xl bg-[#111216] p-3 text-[#FFFFFF]">
        <p className="text-[8.5px] text-[#A1A6B4]">Te llega el 30 de diciembre</p>
        <motion.p key={k} className="v3-head text-[20px] font-semibold" initial={{ scale: 1.15, opacity: 0.4 }} animate={{ scale: 1, opacity: 1 }}>{vals[k]}</motion.p>
      </div>
      <div className="mx-3 mt-2 rounded-2xl bg-[#FFFFFF] p-3">
        <p className="text-[9.5px] font-bold">¿Cuánto vendes este mes?</p>
        <div className="relative mt-3 h-2 rounded-full bg-[#ECEDF2]">
          <motion.div className="absolute left-0 top-0 h-2 rounded-full bg-[#2F6BFF]" animate={{ width: `${pos}%` }} />
          <motion.span className="absolute -top-[6px] w-5 h-5 -ml-2.5 rounded-full bg-[#2F6BFF] border-[3px] border-[#FFFFFF] shadow" animate={{ left: `${pos}%` }} />
        </div>
      </div>
      <div className="mx-3 mt-2 rounded-2xl bg-[#FFFFFF] p-3 text-[9px]"><p className="font-bold">Tus derechos</p><p className="mt-1 text-[#6B7280]">🎁 Prima · al día</p><p className="text-[#6B7280]">👕 Dotación · revisar</p></div>
    </PhoneV3>
  );
}

/** 🛒 Al escribir, el mercado te muestra el precio anterior y el total. */
export function DemoV3Market() {
  return (
    <PhoneV3>
      <div className="mx-3 mt-4 rounded-2xl bg-[#111216] p-3 text-[#FFFFFF]"><p className="text-[8.5px] text-[#A1A6B4]">Costaría más o menos</p>
        <motion.p className="v3-head text-[19px] font-semibold" animate={{ opacity: [1, 1, 0.3, 1, 1] }} transition={{ duration: D, times: [0, 0.55, 0.6, 0.66, 1], ...loop }}>$362.600</motion.p></div>
      <div className="mx-3 mt-2 h-9 rounded-full bg-[#FFFFFF] ring-2 ring-[#2F6BFF] px-3 flex items-center text-[10px] font-semibold">aceite<motion.span className="w-[1.5px] h-3 bg-[#111216] ml-0.5" animate={{ opacity: [1, 0, 1] }} transition={{ duration: 0.8, repeat: Infinity }} /></div>
      <motion.div className="mx-3 mt-1.5 rounded-2xl bg-[#FFFFFF] p-2.5" animate={{ opacity: [0, 1, 1, 1, 0] }} transition={{ duration: D, times: [0, 0.2, 0.5, 0.92, 1], ...loop }}>
        <p className="text-[10px] font-bold">Aceite Premier 1 L</p>
        <p className="text-[8.5px] text-[#6B7280]">Última vez $12.900 en D1</p>
        <div className="mt-1.5 flex items-center gap-1"><span className="h-5 px-1.5 rounded-full bg-[#FFE4D2] text-[#C2410C] text-[8px] font-bold flex items-center">▲ 4 %</span><span className="ml-auto h-6 px-2 rounded-full bg-[#111216] text-[#FFFFFF] text-[9px] font-bold flex items-center gap-0.5"><Plus size={10} />$13.400</span></div>
      </motion.div>
      <div className="absolute left-3 right-3 bottom-3 flex items-center gap-1.5 text-[8.5px] text-[#6B7280]"><span className="w-2 h-2 rounded-full bg-[#22C55E]" />En línea con tu hogar</div>
      <Finger x={156} y={168} at={2.4} />
    </PhoneV3>
  );
}

/** 💧 Kai Gotita cambia de cara: feliz, hablando, preocupado, celebra. */
export function DemoV3Gotita() {
  const moods = ['feliz', 'hablando', 'preocupado', 'celebra'] as const;
  const says = ['¡Hola! Soy Kai, ahora soy una gotita', 'Te leo tu día en voz alta', 'Ojo: vas arriba en comida', '¡Cumpliste tu meta! 🎉'];
  const [k, setK] = useState(0);
  useEffect(() => { const id = window.setInterval(() => setK(x => (x + 1) % moods.length), 1400); return () => window.clearInterval(id); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex flex-col items-center">
      <Kai mood={moods[k]} size={150} title="Kai Gotita" />
      <motion.p key={k} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-2 rounded-2xl bg-[#FFFFFF] px-3 py-2 text-[13px] font-semibold text-[#111216]">{says[k]}</motion.p>
    </div>
  );
}

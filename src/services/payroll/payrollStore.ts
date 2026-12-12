/**
 * ════════════════════════════════════════════════════════════════════
 * 💾 MI NÓMINA · DATOS
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: Guarda tu perfil laboral y, mes a mes, lo estimado y lo que de verdad
 *           te pagaron. Todo queda en tu celular (localStorage), nada se envía.
 * Dónde se ve: Mi nómina.
 * ════════════════════════════════════════════════════════════════════
 */
import { EMPTY_INPUT, type MonthInput, type PayrollProfile } from './payrollRules';

export interface RealPay { net: number; concepts?: Record<string, number>; source: 'manual' | 'foto'; at: string }
export interface MonthRecord { ym: string; input: MonthInput; estimatedNet?: number; real?: RealPay }
interface State { profile?: PayrollProfile; months: Record<string, MonthRecord> }

const KEY = 'mf_payroll_v1';
const EVENT = 'mf:payroll';
const read = (): State => { try { return { months: {}, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { months: {} }; } };
const write = (s: State) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* sin almacenamiento */ } window.dispatchEvent(new Event(EVENT)); };

export const ymOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
export const PAYROLL_EVENT = EVENT;
export const getProfile = () => read().profile;
export const saveProfile = (p: PayrollProfile) => { const s = read(); s.profile = p; write(s); };
export const clearPayroll = () => { try { localStorage.removeItem(KEY); } catch { /* nada */ } window.dispatchEvent(new Event(EVENT)); };

/** Meses guardados, del más viejo al más nuevo. */
export const listMonths = (): MonthRecord[] => Object.values(read().months).sort((a, b) => a.ym.localeCompare(b.ym));
export const getMonth = (ym: string): MonthRecord => read().months[ym] ?? { ym, input: { ...EMPTY_INPUT } };
export const saveMonth = (rec: MonthRecord) => { const s = read(); s.months[rec.ym] = rec; write(s); };
export const removeReal = (ym: string) => { const s = read(); if (s.months[ym]) { delete s.months[ym].real; write(s); } };

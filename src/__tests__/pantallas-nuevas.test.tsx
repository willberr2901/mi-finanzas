// @vitest-environment happy-dom
/**
 * ✅ PANTALLAS NUEVAS 1.30: que cada una abra sin romperse antes de subirla a la app real.
 */
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
// happy-dom cancela animaciones nativas con un error propio del simulador: se usan las de JavaScript.
(Element.prototype as any).animate = undefined;
if (!window.matchMedia) (window as any).matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
(window as any).IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} };
(window as any).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

const day = (n: number) => new Date(Date.now() - n * 864e5).toLocaleDateString('en-CA');
vi.mock('../services/statsService', async (orig) => ({
  ...(await orig<any>()),
  adminKey: () => 'clave',
  fetchReport: async () => ({
    today: day(0), totals: { first_open: 40, install: 12, active: 9, items: 9, gastos: 4 },
    byPlatform: [{ kind: 'install', platform: 'android', n: 9 }, { kind: 'install', platform: 'ios', n: 3 }],
    byRef: [{ ref: 'original', kind: 'install', n: 7 }, { ref: 'tiktok', kind: 'install', n: 5 }],
    daily: [...[0, 1, 2, 5, 9, 20].map(n => ({ day: day(n), kind: 'active', mode: 'app', n: 3 + n % 4 })), { day: day(0), kind: 'items', mode: 'app', n: 9 }, { day: day(1), kind: 'gastos', mode: 'app', n: 4 }],
    households: 4,
  }),
}));
vi.mock('../services/feedbackService', async (orig) => ({
  ...(await orig<any>()),
  listFeedback: async () => [
    { id: 1, created_at: new Date().toISOString(), rating: 5, liked: '🗓️ El calendario, Las tarjetas', improve: 'Más colores', area: 'inicio', alias: 'Ana', platform: 'android', app_version: '1.30.3', status: 'nuevo' },
    { id: 2, created_at: new Date().toISOString(), rating: 3, liked: '', improve: '', area: 'general', alias: '', platform: 'ios', app_version: '1.30.3', status: 'revisado' },
    { id: 3, created_at: new Date().toISOString(), rating: 1, liked: '', improve: 'Se cierra', area: 'pagos', alias: 'Luis', platform: 'android', app_version: '1.30.2', status: 'resuelto' },
  ],
}));

let root: Root | null = null; let host: HTMLElement;
const show = async (el: React.ReactElement) => {
  host = document.createElement('div'); document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root!.render(<MemoryRouter>{el}</MemoryRouter>); });
  await act(async () => { await new Promise(r => setTimeout(r, 50)); });
  return document.body.textContent || '';
};
afterEach(async () => { await act(async () => root?.unmount()); root = null; document.body.innerHTML = ''; });

describe('Abren sin errores', () => {
  test('aviso tipo cápsula con contador y acción', async () => {
    const { default: ToastCard } = await import('../components/notifications/ToastCard');
    const t = await show(<ToastCard kind="success" title="2 pagos registrados" message="Internet y Gimnasio" count={2} action={{ label: 'Deshacer', onClick: () => {} }} closeToast={() => {}} />);
    expect(t).toContain('2 pagos registrados'); expect(t).toContain('Deshacer'); expect(t).not.toContain('LISTO');
  });
  test('alcancía cerdito con meta y sin meta', async () => {
    const { default: PiggyCounter } = await import('../components/goals/PiggyCounter');
    const goals = [{ id: 'g1', name: 'Viaje', targetAmount: 500000, currentAmount: 120000, deadline: day(-30), createdAt: day(10) }];
    const t = await show(<PiggyCounter open onClose={() => {}} goals={goals} onSaved={() => {}} />);
    expect(t.length).toBeGreaterThan(20);
    await act(async () => root?.unmount()); root = null; document.body.innerHTML = '';
    const t2 = await show(<PiggyCounter open onClose={() => {}} goals={[]} onSaved={() => {}} />);
    expect(t2.length).toBeGreaterThan(20);
  });
  test('campana de avisos', async () => {
    const { default: NotificationBell } = await import('../components/notifications/NotificationBell');
    await show(<NotificationBell />);
    const btn = host.querySelector('button'); expect(btn).toBeTruthy();
    await act(async () => { btn!.click(); await new Promise(r => setTimeout(r, 50)); });
    expect(document.body.textContent).toBeTruthy();
  });
  test('reportes con gráfica, embudo, enlaces y opiniones', async () => {
    const { default: ReportsPage } = await import('../pages/ReportsPage');
    const t = await show(<ReportsPage />);
    expect(t).toMatch(/En vivo/);
    expect(t).toContain('¿Qué hacen en la app?'); expect(t).toContain('Productos al mercado'); expect(t).toContain('Gastos anotados');
    expect(document.querySelectorAll('svg').length).toBeGreaterThan(2);
    for (const b of Array.from(document.querySelectorAll('button'))) {
      if (/^(7 d|30 d|Todo)$/.test((b.textContent || '').trim())) await act(async () => { b.click(); });
    }
  });
  test('opiniones: caritas, burbujas y filtros', async () => {
    const { default: FeedbackReport } = await import('../components/feedback/FeedbackReport');
    const t = await show(<FeedbackReport adminKey="clave" />);
    expect(t).toContain('calendario'); expect(t).not.toContain('📅');
    for (const b of Array.from(document.querySelectorAll('button'))) {
      if (/^(Nuevas|Con comentario|Todas)/.test((b.textContent || '').trim())) await act(async () => { b.click(); });
    }
  });
});

/**
 * ════════════════════════════════════════════════════════════════════
 * 🗄️ BASE DE DATOS DEL CELULAR (Dexie / IndexedDB)
 * ────────────────────────────────────────────────────────────────────
 * Qué hace: Tablas: transactions (movimientos), goals (metas), bills (pagos), billPayments (pagos hechos), settings.
 * Dónde se ve: Toda la app.
 * Si lo cambias: Cambiar una tabla requiere una nueva versión de la base; si no, se pueden perder datos.
 * ════════════════════════════════════════════════════════════════════
 */
import Dexie from 'dexie';

export interface Transaction {
  id: string;
  date: string;
  type: 'income' | 'expense';
  amount: number;
  category: string;
  description: string;
  createdAt: number; // ✅ Agregado para ordenamiento rápido
  /** Tarjeta con la que se pagó (id del pago tipo tarjeta), si se eligió. */
  cardId?: string;
  /** Cuotas de la compra con tarjeta (1 = de contado). */
  installments?: number;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  deadline: string;
  createdAt: string;
  /** Foto de portada (JPEG reducido, se queda en el celular). v1.22 */
  photo?: string;
}

export interface AppSettings {
  id: string;
  theme: 'dark' | 'light';
  pushEnabled: boolean;
  onboardingCompleted: boolean;
}

export type Owner = 'yo' | 'pareja' | 'compartido';

/** Pago fijo (arriendo, servicios…) o deuda con cuotas, que se repite cada mes. */
export interface Bill {
  id: string;
  name: string;
  kind: 'fijo' | 'tarjeta' | 'deuda'; // tarjeta: fecha fija, valor cambia cada mes
  category: string;      // Arriendo, Servicios, Deudas…
  amount: number;        // valor de la cuota o del pago mensual
  dueDay: number;        // día del mes en que vence (1-31)
  owner: Owner;
  totalInstallments?: number; // deudas: número de cuotas
  paidInstallments?: number;  // deudas: cuotas ya pagadas
  active: boolean;
  /** Deuda sincronizada con el hogar (services/household/debtSync.ts) y quién la compartió. */
  shared?: boolean;
  sharedBy?: string;
  // ── v1.22 · Tarjetas y créditos por fecha de corte (services/cardCycle.ts) ──
  /** Día de corte del extracto (1-31). Con esto el pago se amarra al extracto, no al mes. */
  cutDay?: number;
  /** Últimos 4 números (solo para reconocerla; opcional). */
  last4?: string;
  /** Cupo total de la tarjeta (opcional). */
  creditLimit?: number;
  /** Color y diseño que eligió la persona para reconocer la tarjeta (sin logos). */
  color?: string;
  pattern?: 'ondas' | 'lineas' | 'puntos' | 'brillo';
  createdAt: number;
}

/** 📄 Extracto de una tarjeta o crédito: lo que llegó en un corte y lo que se pagó de él. */
export interface Statement {
  id: string;
  billId: string;
  cutDate: string;   // 'yyyy-mm-dd' del corte
  dueDate: string;   // 'yyyy-mm-dd' límite de pago
  total: number;     // pago total del extracto
  minimum?: number;  // pago mínimo
  paid: number;      // lo que se ha pagado de este extracto
  paidAt?: number;
  createdAt: number;
  by?: string;       // quién lo registró (hogar)
}

/** Registro de que un pago se hizo en un mes ('yyyy-mm'). */
export interface BillPayment {
  id: string;
  billId: string;
  period: string;
  amount: number;
  paidAt: number;
  /** Quién pagó (para dividir los pagos compartidos del hogar). */
  paidBy?: 'yo' | 'pareja';
  /** Nombre de quien pagó desde otro celular del hogar (deudas sincronizadas). */
  paidByName?: string;
}

export const db = new Dexie('MiFinanzasDB') as Dexie & {
  transactions: Dexie.Table<Transaction, string>;
  goals: Dexie.Table<SavingsGoal, string>;
  settings: Dexie.Table<AppSettings, string>;
  bills: Dexie.Table<Bill, string>;
  billPayments: Dexie.Table<BillPayment, string>;
  statements: Dexie.Table<Statement, string>;
};

db.version(1).stores({
  transactions: '++id, date, type, category, amount, createdAt', // ✅ Índice compuesto
  goals: '++id, name, deadline',
  settings: '++id'
});

// v2: pagos fijos y deudas (los datos anteriores se conservan)
db.version(2).stores({
  bills: 'id, dueDay, kind, active',
  billPayments: 'id, billId, period, [billId+period]'
});

// v3: extractos de tarjetas y créditos por fecha de corte (v1.22)
db.version(3).stores({
  statements: 'id, billId, cutDate, [billId+cutDate]'
});

// 📊 Contador anónimo de gastos registrados (solo +1; ni monto ni categoría). Ver statsService.
db.transactions.hook('creating', (_pk, obj) => { if (obj.type === 'expense') import('../services/statsService').then(m => m.countUsage('gastos')).catch(() => {}); });

export const migrateData = async () => {
  try {
    const existing = await db.settings.get('global');
    if (existing) return;
    await db.settings.add({
      id: 'global',
      theme: 'dark',
      pushEnabled: false,
      onboardingCompleted: false
    });
  } catch {}
};
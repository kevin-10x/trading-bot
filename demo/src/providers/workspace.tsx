import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { formatPrice, type MarketType } from "@/lib/symbols";

export interface TradingSettings {
  email: string;
  telegramChatId: string;
  emailAlerts: boolean;
  telegramAlerts: boolean;
  minConfidence: number;
  riskPerTrade: number;
  maxDailyLoss: number;
  maxOpenPositions: number;
  autoCloseOnLevels: boolean;
  pollIntervalSec: number;
}

export interface WatchlistItem {
  symbol: string;
  market: MarketType;
  addedAt: string;
}

export interface PriceAlert {
  id: string;
  symbol: string;
  market: MarketType;
  operator: "above" | "below";
  targetPrice: number;
  note: string;
  status: "active" | "triggered";
  createdAt: string;
  triggeredAt?: string;
}

export type NotificationCategory =
  | "price_alert"
  | "signal"
  | "trade_event"
  | "risk_warning";

export interface NotificationEntry {
  id: string;
  category: NotificationCategory;
  title: string;
  message: string;
  link?: string;
  timestamp: string;
  read: boolean;
}

export interface SavedBacktestRun {
  id: string;
  symbol: string;
  market: MarketType;
  strategy: "ai" | "rsi" | "macd" | "ema_cross";
  timeframe: string;
  initialBalance: number;
  riskPerTrade: number;
  minConfidence: number;
  totalReturn: number;
  winRate: number;
  sharpeRatio: number;
  maxDrawdownPercent: number;
  profitFactor: number;
  totalTrades: number;
  runAt: string;
}

export interface AlertPrefill {
  symbol: string;
  market: MarketType;
  targetPrice?: number;
}

export interface SavedSignal {
  symbol: string;
  market: MarketType;
  timeframe: string;
  signal: "BUY" | "SELL" | "HOLD";
  confidence: number;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  riskReward: string;
  reasons: string[];
  timestamp: string;
}

const STORAGE_KEYS = {
  settings: "trading_bot_settings_v1",
  watchlist: "trading_bot_watchlist_v1",
  alerts: "trading_bot_alerts_v1",
  notifications: "trading_bot_notifications_v1",
  backtestHistory: "trading_bot_backtest_history_v1",
  recentSignals: "trading_bot_recent_signals_v1",
} as const;

export const DEFAULT_SETTINGS: TradingSettings = {
  email: "",
  telegramChatId: "",
  emailAlerts: false,
  telegramAlerts: false,
  minConfidence: 80,
  riskPerTrade: 2,
  maxDailyLoss: 5,
  maxOpenPositions: 5,
  autoCloseOnLevels: true,
  pollIntervalSec: 30,
};

const DEFAULT_WATCHLIST: WatchlistItem[] = [
  { symbol: "BTCUSDT", market: "crypto", addedAt: "2026-01-01T00:00:00.000Z" },
  { symbol: "ETHUSDT", market: "crypto", addedAt: "2026-01-01T00:00:01.000Z" },
  { symbol: "SOLUSDT", market: "crypto", addedAt: "2026-01-01T00:00:02.000Z" },
  { symbol: "EURUSD", market: "forex", addedAt: "2026-01-01T00:00:03.000Z" },
  { symbol: "AAPL", market: "stocks", addedAt: "2026-01-01T00:00:04.000Z" },
];

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

interface WorkspaceContextValue {
  settings: TradingSettings;
  updateSettings: (patch: Partial<TradingSettings>) => void;
  resetSettings: () => void;

  watchlist: WatchlistItem[];
  isWatched: (symbol: string) => boolean;
  toggleWatchlist: (symbol: string, market: MarketType) => void;
  removeFromWatchlist: (symbol: string) => void;

  alerts: PriceAlert[];
  addAlert: (input: {
    symbol: string;
    market: MarketType;
    operator: "above" | "below";
    targetPrice: number;
    note?: string;
  }) => void;
  removeAlert: (id: string) => void;
  toggleAlertStatus: (id: string) => void;
  clearTriggeredAlerts: () => void;

  notifications: NotificationEntry[];
  unreadCount: number;
  addNotification: (input: {
    category: NotificationCategory;
    title: string;
    message: string;
    link?: string;
  }) => void;
  markAllRead: () => void;
  markRead: (id: string) => void;
  clearNotifications: () => void;

  backtestHistory: SavedBacktestRun[];
  saveBacktestRun: (run: Omit<SavedBacktestRun, "id" | "runAt">) => void;
  removeBacktestRun: (id: string) => void;
  clearBacktestHistory: () => void;

  recentSignals: SavedSignal[];
  recordSignals: (signals: SavedSignal[]) => void;
  clearRecentSignals: () => void;

  alertDrawerOpen: boolean;
  alertDrawerTab: "alerts" | "activity";
  alertPrefill: AlertPrefill | null;
  openAlertDrawer: (opts?: {
    tab?: "alerts" | "activity";
    prefill?: AlertPrefill;
  }) => void;
  closeAlertDrawer: () => void;
  clearAlertPrefill: () => void;
  setAlertDrawerTab: (tab: "alerts" | "activity") => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const utils = trpc.useUtils();

  const [settings, setSettings] = useState<TradingSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...readStorage<Partial<TradingSettings>>(STORAGE_KEYS.settings, {}),
  }));
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>(() =>
    readStorage<WatchlistItem[]>(STORAGE_KEYS.watchlist, DEFAULT_WATCHLIST)
  );
  const [alerts, setAlerts] = useState<PriceAlert[]>(() =>
    readStorage<PriceAlert[]>(STORAGE_KEYS.alerts, [])
  );
  const [notifications, setNotifications] = useState<NotificationEntry[]>(() =>
    readStorage<NotificationEntry[]>(STORAGE_KEYS.notifications, [])
  );
  const [backtestHistory, setBacktestHistory] = useState<SavedBacktestRun[]>(
    () => readStorage<SavedBacktestRun[]>(STORAGE_KEYS.backtestHistory, [])
  );
  const [recentSignals, setRecentSignals] = useState<SavedSignal[]>(() =>
    readStorage<SavedSignal[]>(STORAGE_KEYS.recentSignals, [])
  );

  const [alertDrawerOpen, setAlertDrawerOpen] = useState(false);
  const [alertDrawerTab, setAlertDrawerTab] = useState<"alerts" | "activity">(
    "activity"
  );
  const [alertPrefill, setAlertPrefill] = useState<AlertPrefill | null>(null);

  useEffect(() => writeStorage(STORAGE_KEYS.settings, settings), [settings]);
  useEffect(() => writeStorage(STORAGE_KEYS.watchlist, watchlist), [watchlist]);
  useEffect(() => writeStorage(STORAGE_KEYS.alerts, alerts), [alerts]);
  useEffect(
    () => writeStorage(STORAGE_KEYS.notifications, notifications),
    [notifications]
  );
  useEffect(
    () => writeStorage(STORAGE_KEYS.backtestHistory, backtestHistory),
    [backtestHistory]
  );
  useEffect(
    () => writeStorage(STORAGE_KEYS.recentSignals, recentSignals),
    [recentSignals]
  );

  const addNotification = useCallback(
    (input: {
      category: NotificationCategory;
      title: string;
      message: string;
      link?: string;
    }) => {
      const entry: NotificationEntry = {
        id: makeId("ntf"),
        category: input.category,
        title: input.title,
        message: input.message,
        link: input.link,
        timestamp: new Date().toISOString(),
        read: false,
      };
      setNotifications((prev) => [entry, ...prev].slice(0, 100));
    },
    []
  );

  const updateSettings = useCallback((patch: Partial<TradingSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const isWatched = useCallback(
    (symbol: string) =>
      watchlist.some((item) => item.symbol === symbol.toUpperCase()),
    [watchlist]
  );

  const toggleWatchlist = useCallback(
    (symbol: string, market: MarketType) => {
      const upper = symbol.toUpperCase();
      setWatchlist((prev) => {
        const exists = prev.some((item) => item.symbol === upper);
        if (exists) {
          toast.info(`Removed ${upper} from watchlist`);
          return prev.filter((item) => item.symbol !== upper);
        }
        toast.success(`Pinned ${upper} to watchlist`);
        return [
          { symbol: upper, market, addedAt: new Date().toISOString() },
          ...prev,
        ];
      });
    },
    []
  );

  const removeFromWatchlist = useCallback((symbol: string) => {
    const upper = symbol.toUpperCase();
    setWatchlist((prev) => prev.filter((item) => item.symbol !== upper));
  }, []);

  const addAlert = useCallback(
    (input: {
      symbol: string;
      market: MarketType;
      operator: "above" | "below";
      targetPrice: number;
      note?: string;
    }) => {
      const upper = input.symbol.toUpperCase();
      const alert: PriceAlert = {
        id: makeId("alrt"),
        symbol: upper,
        market: input.market,
        operator: input.operator,
        targetPrice: input.targetPrice,
        note: input.note?.trim() ?? "",
        status: "active",
        createdAt: new Date().toISOString(),
      };
      setAlerts((prev) => [alert, ...prev]);
      toast.success(
        `Alert set: ${upper} ${input.operator} $${formatPrice(
          input.targetPrice,
          input.market
        )}`
      );
    },
    []
  );

  const removeAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const toggleAlertStatus = useCallback((id: string) => {
    setAlerts((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              status: a.status === "active" ? "triggered" : "active",
              triggeredAt:
                a.status === "active" ? new Date().toISOString() : undefined,
            }
          : a
      )
    );
  }, []);

  const clearTriggeredAlerts = useCallback(() => {
    setAlerts((prev) => prev.filter((a) => a.status === "active"));
  }, []);

  const markAllRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const markRead = useCallback((id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  }, []);

  const clearNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  const saveBacktestRun = useCallback(
    (run: Omit<SavedBacktestRun, "id" | "runAt">) => {
      const saved: SavedBacktestRun = {
        ...run,
        id: makeId("bt"),
        runAt: new Date().toISOString(),
      };
      setBacktestHistory((prev) => [saved, ...prev].slice(0, 20));
    },
    []
  );

  const removeBacktestRun = useCallback((id: string) => {
    setBacktestHistory((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const clearBacktestHistory = useCallback(() => {
    setBacktestHistory([]);
  }, []);

  const recordSignals = useCallback((incoming: SavedSignal[]) => {
    if (incoming.length === 0) return;
    setRecentSignals((prev) => {
      const seen = new Set(
        incoming.map((s) => `${s.symbol}:${s.timeframe}:${s.signal}`)
      );
      const filtered = prev.filter(
        (s) => !seen.has(`${s.symbol}:${s.timeframe}:${s.signal}`)
      );
      return [...incoming, ...filtered].slice(0, 40);
    });
  }, []);

  const clearRecentSignals = useCallback(() => {
    setRecentSignals([]);
  }, []);

  const openAlertDrawer = useCallback(
    (opts?: { tab?: "alerts" | "activity"; prefill?: AlertPrefill }) => {
      if (opts?.tab) setAlertDrawerTab(opts.tab);
      if (opts?.prefill) {
        setAlertPrefill(opts.prefill);
        if (!opts?.tab) setAlertDrawerTab("alerts");
      }
      setAlertDrawerOpen(true);
    },
    []
  );

  const closeAlertDrawer = useCallback(() => {
    setAlertDrawerOpen(false);
  }, []);

  const clearAlertPrefill = useCallback(() => {
    setAlertPrefill(null);
  }, []);

  // Keep latest alerts ref for interval evaluator without restarting timers on every notification
  const alertsRef = useRef<PriceAlert[]>(alerts);
  alertsRef.current = alerts;

  useEffect(() => {
    const activeCount = alerts.filter((a) => a.status === "active").length;
    if (activeCount === 0) return;

    const evaluateAlerts = async () => {
      const active = alertsRef.current.filter((a) => a.status === "active");
      if (active.length === 0) return;

      const uniquePairs = new Map<
        string,
        { symbol: string; market: MarketType }
      >();
      for (const a of active) {
        uniquePairs.set(`${a.market}:${a.symbol}`, {
          symbol: a.symbol,
          market: a.market,
        });
      }

      const prices = new Map<string, number>();
      await Promise.all(
        Array.from(uniquePairs.entries()).map(async ([key, pair]) => {
          try {
            const res = await utils.market.price.fetch(pair);
            prices.set(key, res.price);
          } catch {
            // Skip failed symbol lookup until next interval
          }
        })
      );

      const triggeredIds: string[] = [];
      const triggeredMessages: Array<{
        symbol: string;
        market: MarketType;
        operator: "above" | "below";
        targetPrice: number;
        currentPrice: number;
        note: string;
      }> = [];

      for (const alert of active) {
        const current = prices.get(`${alert.market}:${alert.symbol}`);
        if (current === undefined) continue;
        const crossed =
          (alert.operator === "above" && current >= alert.targetPrice) ||
          (alert.operator === "below" && current <= alert.targetPrice);
        if (crossed) {
          triggeredIds.push(alert.id);
          triggeredMessages.push({
            symbol: alert.symbol,
            market: alert.market,
            operator: alert.operator,
            targetPrice: alert.targetPrice,
            currentPrice: current,
            note: alert.note,
          });
        }
      }

      if (triggeredIds.length > 0) {
        const nowIso = new Date().toISOString();
        setAlerts((prev) =>
          prev.map((a) =>
            triggeredIds.includes(a.id)
              ? { ...a, status: "triggered", triggeredAt: nowIso }
              : a
          )
        );
        for (const msg of triggeredMessages) {
          const title = `${msg.symbol} crossed $${formatPrice(
            msg.targetPrice,
            msg.market
          )}`;
          const detail = `Price is $${formatPrice(
            msg.currentPrice,
            msg.market
          )} (${msg.operator} target)${msg.note ? ` · ${msg.note}` : ""}`;
          toast.warning(title, { description: detail });
          addNotification({
            category: "price_alert",
            title,
            message: detail,
            link: `/?symbol=${encodeURIComponent(msg.symbol)}&market=${msg.market}`,
          });
        }
      }
    };

    const intervalMs = Math.max(10, settings.pollIntervalSec) * 1000;
    void evaluateAlerts();
    const timer = window.setInterval(() => {
      void evaluateAlerts();
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [alerts.length, settings.pollIntervalSec, utils, addNotification]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      settings,
      updateSettings,
      resetSettings,
      watchlist,
      isWatched,
      toggleWatchlist,
      removeFromWatchlist,
      alerts,
      addAlert,
      removeAlert,
      toggleAlertStatus,
      clearTriggeredAlerts,
      notifications,
      unreadCount,
      addNotification,
      markAllRead,
      markRead,
      clearNotifications,
      backtestHistory,
      saveBacktestRun,
      removeBacktestRun,
      clearBacktestHistory,
      recentSignals,
      recordSignals,
      clearRecentSignals,
      alertDrawerOpen,
      alertDrawerTab,
      alertPrefill,
      openAlertDrawer,
      closeAlertDrawer,
      clearAlertPrefill,
      setAlertDrawerTab,
    }),
    [
      settings,
      updateSettings,
      resetSettings,
      watchlist,
      isWatched,
      toggleWatchlist,
      removeFromWatchlist,
      alerts,
      addAlert,
      removeAlert,
      toggleAlertStatus,
      clearTriggeredAlerts,
      notifications,
      unreadCount,
      addNotification,
      markAllRead,
      markRead,
      clearNotifications,
      backtestHistory,
      saveBacktestRun,
      removeBacktestRun,
      clearBacktestHistory,
      recentSignals,
      recordSignals,
      clearRecentSignals,
      alertDrawerOpen,
      alertDrawerTab,
      alertPrefill,
      openAlertDrawer,
      closeAlertDrawer,
      clearAlertPrefill,
    ]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider");
  }
  return ctx;
}

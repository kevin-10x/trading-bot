import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import {
  DEFAULT_SETTINGS,
  useWorkspace,
  type TradingSettings,
} from "@/providers/workspace";
import { Button } from "@/components/ui/button";
import { datedFilename, exportCsv, exportJson } from "@/lib/export";
import {
  Settings,
  Mail,
  MessageSquare,
  Bell,
  Shield,
  Download,
  Save,
  RotateCcw,
  FileSpreadsheet,
  Wallet,
  CheckCircle2,
  AlertCircle,
  Server,
} from "lucide-react";

type TestFeedback = { ok: boolean; message: string } | null;

export default function SettingsPage() {
  const { settings, updateSettings, resetSettings, watchlist, alerts } =
    useWorkspace();

  const [draft, setDraft] = useState<TradingSettings>(settings);
  const [emailFeedback, setEmailFeedback] = useState<TestFeedback>(null);
  const [telegramFeedback, setTelegramFeedback] = useState<TestFeedback>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  // Top-level queries (fixes Rules of Hooks bug on export button)
  const portfolioQuery = trpc.trades.portfolio.useQuery({
    userId: "default",
    autoCloseOnLevels: settings.autoCloseOnLevels,
  });
  const historyQuery = trpc.trades.history.useQuery({ userId: "default" });
  const integrationStatusQuery = trpc.market.integrationStatus.useQuery();

  const testEmail = trpc.notifications.testEmail.useQuery(
    { email: draft.email },
    { enabled: false, retry: false }
  );
  const testTelegram = trpc.notifications.testTelegram.useQuery(
    { chatId: draft.telegramChatId },
    { enabled: false, retry: false }
  );

  const isDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(settings),
    [draft, settings]
  );

  const handleSave = () => {
    updateSettings(draft);
    toast.success("Settings saved to browser storage");
  };

  const handleResetDefaults = () => {
    resetSettings();
    setDraft(DEFAULT_SETTINGS);
    toast.info("Settings reset to defaults");
  };

  const handleTestEmail = async () => {
    if (!draft.email.trim()) {
      setEmailFeedback({ ok: false, message: "Enter an email address first." });
      return;
    }
    setEmailFeedback(null);
    const res = await testEmail.refetch();
    if (res.error) {
      setEmailFeedback({ ok: false, message: res.error.message });
    } else if (res.data) {
      const ok = Boolean((res.data as any).success ?? true);
      const msg =
        (res.data as any).message ||
        (ok
          ? `Test email request sent to ${draft.email}.`
          : "Email service is not configured on the server.");
      setEmailFeedback({ ok, message: msg });
    }
  };

  const handleTestTelegram = async () => {
    if (!draft.telegramChatId.trim()) {
      setTelegramFeedback({
        ok: false,
        message: "Enter a Telegram Chat ID first.",
      });
      return;
    }
    setTelegramFeedback(null);
    const res = await testTelegram.refetch();
    if (res.error) {
      setTelegramFeedback({ ok: false, message: res.error.message });
    } else if (res.data) {
      const ok = Boolean((res.data as any).success ?? true);
      const msg =
        (res.data as any).message ||
        (ok
          ? `Test Telegram message sent to ${draft.telegramChatId}.`
          : "Telegram bot token is not configured on the server.");
      setTelegramFeedback({ ok, message: msg });
    }
  };

  const handleExportSettings = () => {
    exportJson(
      {
        exportedAt: new Date().toISOString(),
        settings: draft,
        watchlist,
        alerts,
      },
      datedFilename("trading-settings", "json")
    );
    toast.success("Exported settings snapshot");
  };

  const handleExportPortfolioJson = () => {
    exportJson(
      {
        exportedAt: new Date().toISOString(),
        portfolio: portfolioQuery.data ?? null,
        history: historyQuery.data ?? [],
      },
      datedFilename("portfolio", "json")
    );
    toast.success("Exported portfolio JSON");
  };

  const handleExportTradesCsv = () => {
    const history = historyQuery.data ?? [];
    if (history.length === 0) {
      toast.info("No closed trades to export");
      return;
    }
    exportCsv(
      [
        "Symbol",
        "Market",
        "Side",
        "Quantity",
        "EntryPrice",
        "ExitPrice",
        "ProfitUSD",
        "ReturnPct",
        "CloseReason",
        "ClosedAt",
      ],
      history.map((t) => [
        t.symbol,
        t.market || "crypto",
        t.type,
        t.quantity,
        t.entryPrice,
        t.currentPrice,
        t.profit.toFixed(2),
        t.profitPercent.toFixed(2),
        t.closeReason || "manual",
        t.closedAt ? new Date(t.closedAt).toISOString() : "",
      ]),
      datedFilename("trade-history", "csv")
    );
    toast.success(`Exported ${history.length} trades to CSV`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <Settings className="w-7 h-7 text-blue-400" />
            Settings
          </h1>
          <p className="text-gray-400 text-sm mt-1">
            Configure risk guardrails, polling cadence, and alert preferences (persisted locally)
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isDirty && (
            <span className="text-xs text-amber-400 mr-1">
              Unsaved changes
            </span>
          )}
          <Button
            variant="outline"
            onClick={handleResetDefaults}
            className="border-gray-700 text-gray-300 hover:bg-gray-800 whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4 mr-2" />
            Reset Defaults
          </Button>
          <Button
            onClick={handleSave}
            disabled={!isDirty}
            className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="w-4 h-4 mr-2" />
            Save Settings
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Notification Settings */}
        <div className="bg-[#111827] rounded-xl border border-gray-800 p-6">
          <h3 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
            <Bell className="w-4 h-4 text-blue-400" />
            Notification Channels
          </h3>

          <div className="space-y-4">
            {/* Email */}
            <div className="p-4 bg-gray-900/60 rounded-lg border border-gray-800 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-blue-400" />
                  <span className="text-sm text-white font-medium">
                    Email Alerts
                  </span>
                </div>
                <ToggleSwitch
                  checked={draft.emailAlerts}
                  onChange={(checked) =>
                    setDraft((p) => ({ ...p, emailAlerts: checked }))
                  }
                />
              </div>
              <input
                type="email"
                placeholder="your@email.com"
                value={draft.email}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, email: e.target.value }))
                }
                className="w-full bg-gray-950 border border-gray-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-blue-500"
              />
              <button
                type="button"
                onClick={handleTestEmail}
                disabled={testEmail.isFetching}
                className="text-xs text-blue-400 hover:text-blue-300 disabled:opacity-50"
              >
                {testEmail.isFetching ? "Sending..." : "Send test email"}
              </button>
              {emailFeedback && <FeedbackLine feedback={emailFeedback} />}
            </div>

            {/* Telegram */}
            <div className="p-4 bg-gray-900/60 rounded-lg border border-gray-800 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-blue-400" />
                  <span className="text-sm text-white font-medium">
                    Telegram Alerts
                  </span>
                </div>
                <ToggleSwitch
                  checked={draft.telegramAlerts}
                  onChange={(checked) =>
                    setDraft((p) => ({ ...p, telegramAlerts: checked }))
                  }
                />
              </div>
              <input
                type="text"
                placeholder="Telegram Chat ID"
                value={draft.telegramChatId}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, telegramChatId: e.target.value }))
                }
                className="w-full bg-gray-950 border border-gray-700 rounded-lg px-3 py-2 text-white text-sm font-mono focus:outline-none focus:border-blue-500"
              />
              <p className="text-xs text-gray-500">
                Start a chat with @BotFather to create a bot and obtain your Chat ID.
              </p>
              <button
                type="button"
                onClick={handleTestTelegram}
                disabled={testTelegram.isFetching}
                className="text-xs text-blue-400 hover:text-blue-300 disabled:opacity-50"
              >
                {testTelegram.isFetching ? "Sending..." : "Send test message"}
              </button>
              {telegramFeedback && <FeedbackLine feedback={telegramFeedback} />}
            </div>

            {/* Poll interval */}
            <div className="p-4 bg-gray-900/60 rounded-lg border border-gray-800">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-white font-medium">
                  Alert Polling Interval
                </span>
                <span className="text-sm font-mono tabular-nums text-blue-400">
                  {draft.pollIntervalSec}s
                </span>
              </div>
              <input
                type="range"
                min="10"
                max="120"
                step="5"
                value={draft.pollIntervalSec}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    pollIntervalSec: parseInt(e.target.value, 10),
                  }))
                }
                className="w-full accent-blue-500"
              />
              <div className="flex justify-between text-xs text-gray-500 font-mono">
                <span>10s</span>
                <span>120s</span>
              </div>
            </div>
          </div>
        </div>

        {/* Trading & Risk Guardrails */}
        <div className="bg-[#111827] rounded-xl border border-gray-800 p-6">
          <h3 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
            <Shield className="w-4 h-4 text-blue-400" />
            Trading &amp; Risk Guardrails
          </h3>

          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between text-sm mb-2">
                <label className="text-gray-300">Minimum Confidence</label>
                <span className="font-mono tabular-nums text-white">
                  {draft.minConfidence}%
                </span>
              </div>
              <input
                type="range"
                min="50"
                max="95"
                value={draft.minConfidence}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    minConfidence: parseInt(e.target.value, 10),
                  }))
                }
                className="w-full accent-blue-500"
              />
              <div className="flex justify-between text-xs text-gray-500 font-mono">
                <span>50%</span>
                <span>95%</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-sm mb-2">
                <label className="text-gray-300">Default Risk Per Trade</label>
                <span className="font-mono tabular-nums text-white">
                  {draft.riskPerTrade}%
                </span>
              </div>
              <input
                type="range"
                min="0.5"
                max="10"
                step="0.5"
                value={draft.riskPerTrade}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    riskPerTrade: parseFloat(e.target.value),
                  }))
                }
                className="w-full accent-blue-500"
              />
              <div className="flex justify-between text-xs text-gray-500 font-mono">
                <span>0.5%</span>
                <span>10%</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-sm mb-2">
                <label className="text-gray-300">Max Daily Loss Limit</label>
                <span className="font-mono tabular-nums text-white">
                  {draft.maxDailyLoss}%
                </span>
              </div>
              <input
                type="range"
                min="1"
                max="20"
                value={draft.maxDailyLoss}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    maxDailyLoss: parseInt(e.target.value, 10),
                  }))
                }
                className="w-full accent-blue-500"
              />
              <div className="flex justify-between text-xs text-gray-500 font-mono">
                <span>1%</span>
                <span>20%</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-sm mb-2">
                <label className="text-gray-300">Max Open Positions</label>
                <span className="font-mono tabular-nums text-white">
                  {draft.maxOpenPositions}
                </span>
              </div>
              <input
                type="range"
                min="1"
                max="20"
                value={draft.maxOpenPositions}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    maxOpenPositions: parseInt(e.target.value, 10),
                  }))
                }
                className="w-full accent-blue-500"
              />
              <div className="flex justify-between text-xs text-gray-500 font-mono">
                <span>1</span>
                <span>20</span>
              </div>
            </div>

            <div className="pt-3 border-t border-gray-800 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm text-white font-medium">
                  Auto-Close on SL / TP
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  Automatically realize P&amp;L when live prices cross Stop Loss or Take Profit.
                </p>
              </div>
              <ToggleSwitch
                checked={draft.autoCloseOnLevels}
                onChange={(checked) =>
                  setDraft((p) => ({ ...p, autoCloseOnLevels: checked }))
                }
              />
            </div>
          </div>
        </div>
      </div>

      {/* Server Integrations Readiness (read-only) */}
      <div className="bg-[#111827] rounded-xl border border-gray-800 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Server className="w-4 h-4 text-blue-400" />
              Server Integrations Readiness
            </h3>
            <p className="text-xs text-gray-500 mt-1">
              Read-only status of live feeds, alerts, MT5 webhooks, and database persistence. Configure missing credentials in your server environment.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(integrationStatusQuery.data || []).map((item) => (
            <div
              key={item.id}
              className="flex items-start justify-between gap-3 p-3 rounded-lg bg-gray-900/60 border border-gray-800"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-white truncate">
                  {item.label}
                </p>
                <p className="text-xs text-gray-500 mt-0.5 truncate">
                  {item.provider} ·{" "}
                  <span className="font-mono">{item.envHint}</span>
                </p>
              </div>
              <span
                className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                  item.mode === "live"
                    ? "text-emerald-400"
                    : item.mode === "fallback"
                    ? "text-amber-400"
                    : "text-red-400"
                }`}
              >
                {item.mode === "live"
                  ? "Live"
                  : item.mode === "fallback"
                  ? "Fallback"
                  : "Not set"}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Data Export */}
      <div className="bg-[#111827] rounded-xl border border-gray-800 p-6">
        <h3 className="text-base font-semibold text-white mb-2 flex items-center gap-2">
          <Download className="w-4 h-4 text-blue-400" />
          Data Export
        </h3>
        <p className="text-sm text-gray-400 mb-4">
          Download your local workspace preferences, live paper portfolio, or closed trade log.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button
            onClick={handleExportSettings}
            variant="outline"
            className="border-gray-700 text-gray-200 hover:bg-gray-800"
          >
            <Download className="w-4 h-4 mr-2" />
            Export Settings (JSON)
          </Button>
          <Button
            onClick={handleExportPortfolioJson}
            variant="outline"
            className="border-gray-700 text-gray-200 hover:bg-gray-800"
          >
            <Wallet className="w-4 h-4 mr-2" />
            Export Portfolio (JSON)
          </Button>
          <Button
            onClick={handleExportTradesCsv}
            variant="outline"
            className="border-gray-700 text-gray-200 hover:bg-gray-800"
          >
            <FileSpreadsheet className="w-4 h-4 mr-2" />
            Export Trades (CSV)
          </Button>
        </div>
      </div>
    </div>
  );
}

function ToggleSwitch({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="relative inline-flex items-center cursor-pointer shrink-0">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only peer"
      />
      <div className="w-10 h-5 bg-gray-700 rounded-full peer peer-checked:bg-blue-600 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-5" />
    </label>
  );
}

function FeedbackLine({
  feedback,
}: {
  feedback: { ok: boolean; message: string };
}) {
  return (
    <p
      className={`text-xs flex items-center gap-1.5 ${
        feedback.ok ? "text-emerald-400" : "text-red-400"
      }`}
    >
      {feedback.ok ? (
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
      ) : (
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
      )}
      <span>{feedback.message}</span>
    </p>
  );
}

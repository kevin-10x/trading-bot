import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Bell, Download, Search, Star, Zap } from "lucide-react";
import { toast } from "sonner";
import { ALL_SYMBOLS, type SymbolEntry } from "@/lib/symbols";
import { datedFilename, exportJson } from "@/lib/export";
import { useWorkspace } from "@/providers/workspace";
import { trpc } from "@/providers/trpc";

export default function Header() {
  const navigate = useNavigate();
  const {
    settings,
    watchlist,
    alerts,
    notifications,
    backtestHistory,
    unreadCount,
    isWatched,
    toggleWatchlist,
    openAlertDrawer,
  } = useWorkspace();

  const [searchQuery, setSearchQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const portfolioQuery = trpc.trades.portfolio.useQuery({
    userId: "default",
    autoCloseOnLevels: settings.autoCloseOnLevels,
  });

  const filteredSymbols = useMemo<SymbolEntry[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return ALL_SYMBOLS.slice(0, 8);
    return ALL_SYMBOLS.filter(
      (item) =>
        item.symbol.toLowerCase().includes(q) ||
        item.market.toLowerCase().includes(q)
    ).slice(0, 10);
  }, [searchQuery]);

  useEffect(() => {
    setActiveIndex(0);
  }, [searchQuery]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        setDropdownOpen(true);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    window.addEventListener("keydown", onGlobalKey);
    window.addEventListener("mousedown", onClickOutside);
    return () => {
      window.removeEventListener("keydown", onGlobalKey);
      window.removeEventListener("mousedown", onClickOutside);
    };
  }, []);

  const selectSymbol = (entry: SymbolEntry) => {
    navigate(`/?symbol=${encodeURIComponent(entry.symbol)}&market=${entry.market}`);
    setSearchQuery("");
    setDropdownOpen(false);
    inputRef.current?.blur();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!dropdownOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setDropdownOpen(true);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) =>
        filteredSymbols.length === 0 ? 0 : (prev + 1) % filteredSymbols.length
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        filteredSymbols.length === 0
          ? 0
          : (prev - 1 + filteredSymbols.length) % filteredSymbols.length
      );
    } else if (e.key === "Enter" && filteredSymbols[activeIndex]) {
      e.preventDefault();
      selectSymbol(filteredSymbols[activeIndex]);
    } else if (e.key === "Escape") {
      setDropdownOpen(false);
      inputRef.current?.blur();
    }
  };

  const handleSnapshotExport = () => {
    exportJson(
      {
        exportedAt: new Date().toISOString(),
        settings,
        watchlist,
        alerts,
        notifications,
        backtestHistory,
        portfolio: portfolioQuery.data ?? null,
      },
      datedFilename("trading-workspace", "json")
    );
    toast.success("Workspace snapshot exported");
  };

  const activeAlertsCount = alerts.filter((a) => a.status === "active").length;

  return (
    <header className="h-16 bg-[#111827] border-b border-gray-800 flex items-center justify-between gap-2 sm:gap-6 px-2 sm:px-6 shrink-0">
      {/* Global Search */}
      <div className="flex-1 max-w-xl relative" ref={containerRef}>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search symbols (e.g., BTCUSDT, AAPL, EURUSD)...  Ctrl+K"
            value={searchQuery}
            onFocus={() => setDropdownOpen(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setDropdownOpen(true);
            }}
            onKeyDown={handleKeyDown}
            className="w-full bg-gray-900 border border-gray-700 rounded-lg pl-10 pr-4 py-2 text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
          />
        </div>

        {dropdownOpen && (
          <div className="absolute left-0 right-0 mt-1.5 bg-[#111827] border border-gray-700 rounded-lg shadow-xl z-40 overflow-hidden">
            {filteredSymbols.length === 0 ? (
              <p className="px-4 py-3 text-xs text-gray-500">
                No symbols match "{searchQuery}"
              </p>
            ) : (
              <ul className="divide-y divide-gray-800/80 max-h-72 overflow-y-auto">
                {filteredSymbols.map((entry, idx) => {
                  const watched = isWatched(entry.symbol);
                  const isHighlighted = idx === activeIndex;
                  return (
                    <li
                      key={`${entry.market}:${entry.symbol}`}
                      onMouseEnter={() => setActiveIndex(idx)}
                      className={`flex items-center justify-between px-3 py-2.5 text-sm transition-colors ${
                        isHighlighted ? "bg-gray-800" : "hover:bg-gray-800/60"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => selectSymbol(entry)}
                        className="flex-1 flex items-center gap-3 text-left min-w-0"
                      >
                        <span className="font-mono font-semibold text-white">
                          {entry.symbol}
                        </span>
                        <span className="text-gray-500">·</span>
                        <span className="text-xs text-gray-400 capitalize">
                          {entry.market}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleWatchlist(entry.symbol, entry.market);
                        }}
                        title={
                          watched ? "Remove from watchlist" : "Pin to watchlist"
                        }
                        className={`p-1 rounded transition-colors ${
                          watched
                            ? "text-amber-400 hover:text-amber-300"
                            : "text-gray-500 hover:text-gray-200"
                        }`}
                      >
                        <Star
                          className="w-4 h-4"
                          fill={watched ? "currentColor" : "none"}
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 shrink-0">
        {activeAlertsCount > 0 && (
          <button
            onClick={() => openAlertDrawer({ tab: "alerts" })}
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono tabular-nums text-amber-400 hover:bg-gray-800 rounded-md transition-colors whitespace-nowrap"
            title="Active price alerts"
          >
            {activeAlertsCount} alert{activeAlertsCount === 1 ? "" : "s"}
          </button>
        )}

        <button
          onClick={() => navigate("/signals")}
          title="Open Signals Scanner"
          aria-label="Open Signals Scanner"
          className="p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors"
        >
          <Zap className="w-5 h-5" />
        </button>

        <button
          onClick={() => openAlertDrawer({ tab: "activity" })}
          title="Alerts & Activity"
          aria-label="Alerts & Activity"
          className="relative p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors"
        >
          <Bell className="w-5 h-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-blue-600 text-white text-[10px] font-mono font-bold rounded-full flex items-center justify-center">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>

        <button
          onClick={handleSnapshotExport}
          title="Export workspace snapshot (JSON)"
          aria-label="Export workspace snapshot"
          className="p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors"
        >
          <Download className="w-5 h-5" />
        </button>
      </div>
    </header>
  );
}

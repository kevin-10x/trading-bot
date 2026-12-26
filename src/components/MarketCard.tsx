import { BellPlus, Star } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { formatPrice, type MarketType } from "@/lib/symbols";

interface MarketCardProps {
  symbol: string;
  market: MarketType;
  isActive: boolean;
  onClick: () => void;
  watched?: boolean;
  onToggleWatch?: () => void;
  onAddAlert?: (currentPrice?: number) => void;
}

export default function MarketCard({
  symbol,
  market,
  isActive,
  onClick,
  watched,
  onToggleWatch,
  onAddAlert,
}: MarketCardProps) {
  const priceQuery = trpc.market.price.useQuery(
    { symbol, market },
    { refetchInterval: 30000 }
  );
  const price = priceQuery.data;

  return (
    <div
      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg transition-colors border ${
        isActive
          ? "bg-blue-600/15 border-blue-500/40"
          : "bg-transparent border-transparent hover:bg-gray-800/60"
      }`}
    >
      <button
        type="button"
        onClick={onClick}
        className="flex-1 flex items-center justify-between gap-2 text-left min-w-0"
      >
        <div className="min-w-0">
          <p className="text-sm font-mono font-semibold text-white truncate">
            {symbol}
          </p>
          <p className="text-[11px] text-gray-500 capitalize">{market}</p>
        </div>

        <div className="text-right shrink-0">
          <p className="text-sm font-mono tabular-nums font-medium text-white">
            {price ? `$${formatPrice(price.price, market)}` : "..."}
          </p>
          {price && (
            <p
              className={`text-[11px] font-mono tabular-nums ${
                price.change24h >= 0 ? "text-green-400" : "text-red-400"
              }`}
            >
              {price.change24h >= 0 ? "+" : ""}
              {price.change24h.toFixed(2)}%
            </p>
          )}
        </div>
      </button>

      {(onToggleWatch || onAddAlert) && (
        <div className="flex items-center gap-0.5 shrink-0 pl-1 border-l border-gray-800">
          {onAddAlert && (
            <button
              type="button"
              onClick={() => onAddAlert(price?.price)}
              title={`Set alert for ${symbol}`}
              className="p-1 text-gray-500 hover:text-blue-400 rounded transition-colors"
            >
              <BellPlus className="w-3.5 h-3.5" />
            </button>
          )}
          {onToggleWatch && (
            <button
              type="button"
              onClick={onToggleWatch}
              title={watched ? "Remove from watchlist" : "Pin to watchlist"}
              className={`p-1 rounded transition-colors ${
                watched
                  ? "text-amber-400 hover:text-amber-300"
                  : "text-gray-500 hover:text-gray-200"
              }`}
            >
              <Star
                className="w-3.5 h-3.5"
                fill={watched ? "currentColor" : "none"}
              />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

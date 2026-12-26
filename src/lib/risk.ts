import type { TradingSettings } from "@/providers/workspace";

export interface GuardrailCheckResult {
  allowed: boolean;
  warnings: string[];
  dailyLossPercent: number;
  dailyRealizedPnl: number;
  openCount: number;
}

export function evaluateRiskGuardrails(params: {
  settings: TradingSettings;
  openPositionsCount: number;
  closedTrades: Array<{ profit: number; closedAt?: Date | string }>;
  balance: number;
  riskPercent: number;
  signalConfidence?: number;
}): GuardrailCheckResult {
  const {
    settings,
    openPositionsCount,
    closedTrades,
    balance,
    riskPercent,
    signalConfidence,
  } = params;

  const warnings: string[] = [];
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const dailyRealizedPnl = closedTrades.reduce((sum, trade) => {
    if (!trade.closedAt) return sum;
    const closedDate = new Date(trade.closedAt);
    return closedDate >= todayStart ? sum + (trade.profit || 0) : sum;
  }, 0);

  const baseBalance = balance > 0 ? balance : 10000;
  const dailyLossPercent =
    dailyRealizedPnl < 0 ? (Math.abs(dailyRealizedPnl) / baseBalance) * 100 : 0;

  if (openPositionsCount >= settings.maxOpenPositions) {
    warnings.push(
      `Open positions limit reached (${openPositionsCount}/${settings.maxOpenPositions}).`
    );
  }

  if (dailyLossPercent >= settings.maxDailyLoss) {
    warnings.push(
      `Max daily loss limit reached (${dailyLossPercent.toFixed(2)}% / ${settings.maxDailyLoss}%).`
    );
  }

  if (riskPercent > settings.riskPerTrade * 2) {
    warnings.push(
      `Trade risk (${riskPercent}%) is more than 2x your default (${settings.riskPerTrade}%).`
    );
  }

  if (
    signalConfidence !== undefined &&
    signalConfidence < settings.minConfidence
  ) {
    warnings.push(
      `Signal confidence (${signalConfidence.toFixed(1)}%) is below your threshold (${settings.minConfidence}%).`
    );
  }

  return {
    allowed: warnings.length === 0,
    warnings,
    dailyLossPercent,
    dailyRealizedPnl,
    openCount: openPositionsCount,
  };
}

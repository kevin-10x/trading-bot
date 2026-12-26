import { getCurrentPrice } from "./market-data";

export type MarketType = "crypto" | "forex" | "stocks" | "commodities";
export type CloseReason = "manual" | "stop_loss" | "take_profit";

export interface PaperPosition {
  id: string;
  symbol: string;
  market: MarketType;
  type: "LONG" | "SHORT";
  entryPrice: number;
  currentPrice: number;
  quantity: number;
  profit: number;
  profitPercent: number;
  stopLoss: number;
  takeProfit: number;
  status: "open" | "closed" | "stopped";
  closeReason?: CloseReason;
  openedAt: Date;
  closedAt?: Date;
}

export interface Portfolio {
  balance: number;
  equity: number;
  totalProfit: number;
  totalProfitPercent: number;
  openPositions: PaperPosition[];
  closedPositions: PaperPosition[];
  winRate: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
}

// In-memory portfolio storage (use database in production)
const portfolios: Map<string, Portfolio> = new Map();

function getPortfolio(userId: string): Portfolio {
  if (!portfolios.has(userId)) {
    portfolios.set(userId, {
      balance: 10000,
      equity: 10000,
      totalProfit: 0,
      totalProfitPercent: 0,
      openPositions: [],
      closedPositions: [],
      winRate: 0,
      totalTrades: 0,
      winningTrades: 0,
      losingTrades: 0,
    });
  }
  return portfolios.get(userId)!;
}

function savePortfolio(userId: string, portfolio: Portfolio): void {
  portfolios.set(userId, portfolio);
}

// Open a paper trade
export function openPaperTrade(
  userId: string,
  symbol: string,
  signal: "BUY" | "SELL",
  entryPrice: number,
  stopLoss: number,
  takeProfit: number,
  riskPercent: number = 2,
  market: MarketType = "crypto"
): PaperPosition | null {
  const portfolio = getPortfolio(userId);

  // Calculate position size based on risk
  const riskAmount = portfolio.balance * (riskPercent / 100);
  const stopDistance = Math.abs(entryPrice - stopLoss);

  if (stopDistance === 0 || entryPrice <= 0) return null;

  const quantity = riskAmount / stopDistance;
  const positionValue = quantity * entryPrice;

  // Check if we have enough balance
  if (positionValue > portfolio.equity * 0.9) {
    // Cap position value to 90% of equity so trades still open gracefully on tight stops
    const maxQty = (portfolio.equity * 0.9) / entryPrice;
    if (maxQty <= 0) return null;
    const position: PaperPosition = {
      id: `pos_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`,
      symbol: symbol.toUpperCase(),
      market,
      type: signal === "BUY" ? "LONG" : "SHORT",
      entryPrice,
      currentPrice: entryPrice,
      quantity: maxQty,
      profit: 0,
      profitPercent: 0,
      stopLoss,
      takeProfit,
      status: "open",
      openedAt: new Date(),
    };
    portfolio.openPositions.push(position);
    portfolio.totalTrades++;
    savePortfolio(userId, portfolio);
    return position;
  }

  const position: PaperPosition = {
    id: `pos_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`,
    symbol: symbol.toUpperCase(),
    market,
    type: signal === "BUY" ? "LONG" : "SHORT",
    entryPrice,
    currentPrice: entryPrice,
    quantity,
    profit: 0,
    profitPercent: 0,
    stopLoss,
    takeProfit,
    status: "open",
    openedAt: new Date(),
  };

  portfolio.openPositions.push(position);
  portfolio.totalTrades++;

  savePortfolio(userId, portfolio);
  return position;
}

// Update SL / TP levels on an open position
export function updatePositionLevels(
  userId: string,
  positionId: string,
  stopLoss: number,
  takeProfit: number
): { position?: PaperPosition; error?: string } {
  const portfolio = getPortfolio(userId);
  const position = portfolio.openPositions.find((p) => p.id === positionId);

  if (!position) {
    return { error: "Position not found" };
  }
  if (!Number.isFinite(stopLoss) || !Number.isFinite(takeProfit) || stopLoss <= 0 || takeProfit <= 0) {
    return { error: "Stop Loss and Take Profit must be positive numbers" };
  }

  if (position.type === "LONG") {
    if (stopLoss >= position.entryPrice) {
      return { error: "Long Stop Loss must be below entry price" };
    }
    if (takeProfit <= position.entryPrice) {
      return { error: "Long Take Profit must be above entry price" };
    }
  } else {
    if (stopLoss <= position.entryPrice) {
      return { error: "Short Stop Loss must be above entry price" };
    }
    if (takeProfit >= position.entryPrice) {
      return { error: "Short Take Profit must be below entry price" };
    }
  }

  position.stopLoss = stopLoss;
  position.takeProfit = takeProfit;
  savePortfolio(userId, portfolio);
  return { position };
}

// Close a paper trade
export function closePaperTrade(
  userId: string,
  positionId: string,
  exitPrice: number,
  closeReason: CloseReason = "manual"
): PaperPosition | null {
  const portfolio = getPortfolio(userId);
  const positionIndex = portfolio.openPositions.findIndex(
    (p) => p.id === positionId
  );

  if (positionIndex === -1) return null;

  const position = portfolio.openPositions[positionIndex];

  // Calculate profit
  if (position.type === "LONG") {
    position.profit = (exitPrice - position.entryPrice) * position.quantity;
  } else {
    position.profit = (position.entryPrice - exitPrice) * position.quantity;
  }

  const notional = position.entryPrice * position.quantity;
  position.profitPercent = notional > 0 ? (position.profit / notional) * 100 : 0;
  position.currentPrice = exitPrice;
  position.status = "closed";
  position.closeReason = closeReason;
  position.closedAt = new Date();

  // Update portfolio
  portfolio.balance += position.profit;
  portfolio.totalProfit += position.profit;
  portfolio.totalProfitPercent = (portfolio.totalProfit / 10000) * 100; // Based on initial $10k

  if (position.profit > 0) {
    portfolio.winningTrades++;
  } else {
    portfolio.losingTrades++;
  }

  const closedCount = portfolio.winningTrades + portfolio.losingTrades;
  portfolio.winRate =
    closedCount > 0 ? (portfolio.winningTrades / closedCount) * 100 : 0;

  // Move to closed positions
  portfolio.closedPositions.push(position);
  portfolio.openPositions.splice(positionIndex, 1);

  // Update equity
  portfolio.equity = portfolio.balance + getOpenPositionsValue(portfolio);

  savePortfolio(userId, portfolio);
  return position;
}

// Update open positions with current prices
export async function updatePositions(
  userId: string,
  autoCloseOnLevels: boolean = true
): Promise<Portfolio> {
  const portfolio = getPortfolio(userId);
  const toClose: Array<{ id: string; price: number; reason: CloseReason }> = [];

  for (const position of portfolio.openPositions) {
    if (position.status !== "open") continue;

    try {
      const priceInfo = await getCurrentPrice(position.symbol, position.market || "crypto");
      const currentPrice = priceInfo.price;
      position.currentPrice = currentPrice;

      // Calculate unrealized P&L
      if (position.type === "LONG") {
        position.profit = (currentPrice - position.entryPrice) * position.quantity;
      } else {
        position.profit = (position.entryPrice - currentPrice) * position.quantity;
      }

      const notional = position.entryPrice * position.quantity;
      position.profitPercent = notional > 0 ? (position.profit / notional) * 100 : 0;

      // Check stop loss and take profit
      if (position.type === "LONG") {
        if (currentPrice <= position.stopLoss) {
          if (autoCloseOnLevels) {
            toClose.push({ id: position.id, price: position.stopLoss, reason: "stop_loss" });
          } else {
            position.status = "stopped";
          }
        } else if (currentPrice >= position.takeProfit) {
          if (autoCloseOnLevels) {
            toClose.push({ id: position.id, price: position.takeProfit, reason: "take_profit" });
          } else {
            position.status = "stopped";
          }
        }
      } else {
        if (currentPrice >= position.stopLoss) {
          if (autoCloseOnLevels) {
            toClose.push({ id: position.id, price: position.stopLoss, reason: "stop_loss" });
          } else {
            position.status = "stopped";
          }
        } else if (currentPrice <= position.takeProfit) {
          if (autoCloseOnLevels) {
            toClose.push({ id: position.id, price: position.takeProfit, reason: "take_profit" });
          } else {
            position.status = "stopped";
          }
        }
      }
    } catch (error) {
      console.error(`Error updating position ${position.id}:`, error);
    }
  }

  for (const item of toClose) {
    closePaperTrade(userId, item.id, item.price, item.reason);
  }

  // Update equity
  portfolio.equity = portfolio.balance + getOpenPositionsValue(portfolio);

  savePortfolio(userId, portfolio);
  return portfolio;
}

function getOpenPositionsValue(portfolio: Portfolio): number {
  return portfolio.openPositions.reduce((sum, pos) => {
    if (pos.type === "LONG") {
      return sum + (pos.currentPrice - pos.entryPrice) * pos.quantity;
    } else {
      return sum + (pos.entryPrice - pos.currentPrice) * pos.quantity;
    }
  }, 0);
}

// Get portfolio summary
export async function getPortfolioSummary(
  userId: string,
  autoCloseOnLevels: boolean = true
): Promise<Portfolio> {
  return updatePositions(userId, autoCloseOnLevels);
}

// Reset portfolio
export function resetPortfolio(userId: string): void {
  portfolios.delete(userId);
}

// Get trade history
export function getTradeHistory(userId: string): PaperPosition[] {
  const portfolio = getPortfolio(userId);
  return [...portfolio.closedPositions].sort(
    (a, b) =>
      (b.closedAt ? new Date(b.closedAt).getTime() : 0) -
      (a.closedAt ? new Date(a.closedAt).getTime() : 0)
  );
}

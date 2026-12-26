import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import {
  openPaperTrade,
  closePaperTrade,
  updatePositionLevels,
  getPortfolioSummary,
  getTradeHistory,
  resetPortfolio,
  updatePositions,
} from "../services/paper-trading";

const marketSchema = z.enum(["crypto", "forex", "stocks", "commodities"]);

export const tradesRouter = createRouter({
  // Get portfolio summary
  portfolio: publicQuery
    .input(
      z.object({
        userId: z.string().default("default"),
        autoCloseOnLevels: z.boolean().default(true),
      })
    )
    .query(async ({ input }) => {
      const portfolio = await getPortfolioSummary(
        input.userId,
        input.autoCloseOnLevels
      );
      return portfolio;
    }),

  // Open a paper trade
  open: publicQuery
    .input(
      z.object({
        userId: z.string().default("default"),
        symbol: z.string(),
        market: marketSchema.default("crypto"),
        signal: z.enum(["BUY", "SELL"]),
        entryPrice: z.number(),
        stopLoss: z.number(),
        takeProfit: z.number(),
        riskPercent: z.number().default(2),
      })
    )
    .mutation(({ input }) => {
      const position = openPaperTrade(
        input.userId,
        input.symbol,
        input.signal,
        input.entryPrice,
        input.stopLoss,
        input.takeProfit,
        input.riskPercent,
        input.market
      );
      return position;
    }),

  // Update SL/TP levels on an open trade
  updateLevels: publicQuery
    .input(
      z.object({
        userId: z.string().default("default"),
        positionId: z.string(),
        stopLoss: z.number(),
        takeProfit: z.number(),
      })
    )
    .mutation(({ input }) => {
      return updatePositionLevels(
        input.userId,
        input.positionId,
        input.stopLoss,
        input.takeProfit
      );
    }),

  // Close a paper trade
  close: publicQuery
    .input(
      z.object({
        userId: z.string().default("default"),
        positionId: z.string(),
        exitPrice: z.number(),
      })
    )
    .mutation(({ input }) => {
      const position = closePaperTrade(
        input.userId,
        input.positionId,
        input.exitPrice,
        "manual"
      );
      return position;
    }),

  // Get trade history
  history: publicQuery
    .input(z.object({ userId: z.string().default("default") }))
    .query(({ input }) => {
      return getTradeHistory(input.userId);
    }),

  // Update positions
  update: publicQuery
    .input(
      z.object({
        userId: z.string().default("default"),
        autoCloseOnLevels: z.boolean().default(true),
      })
    )
    .query(async ({ input }) => {
      return updatePositions(input.userId, input.autoCloseOnLevels);
    }),

  // Reset portfolio
  reset: publicQuery
    .input(z.object({ userId: z.string().default("default") }))
    .mutation(({ input }) => {
      resetPortfolio(input.userId);
      return { status: "reset" };
    }),
});

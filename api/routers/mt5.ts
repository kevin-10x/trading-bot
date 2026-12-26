import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Hono } from "hono";
import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import {
  receiveMT5Signal,
  simulateMT5Signal,
  getMT5Signals,
  clearMT5Signals,
  isMT5SecretConfigured,
  type MT5Signal,
} from "../services/mt5";
import { getCurrentPrice } from "../services/market-data";

const mt5PayloadSchema = z.object({
  symbol: z.string().trim().min(1).max(20),
  action: z.enum(["BUY", "SELL", "CLOSE", "MODIFY"]),
  price: z.number().finite().positive(),
  stopLoss: z.number().finite().min(0),
  takeProfit: z.number().finite().min(0),
  volume: z.number().finite().positive(),
  magic: z.number().int(),
  comment: z.string().max(200).optional(),
  timestamp: z.string().min(1).max(64),
  accountId: z.string().max(64).optional(),
});

// tRPC router for MT5-related queries/mutations
export const mt5Router = createRouter({
  // Get received MT5 signals (newest first)
  signals: publicQuery.query(() => getMT5Signals()),

  // Clear signal history
  clear: publicQuery.mutation(() => {
    clearMT5Signals();
    return { ok: true };
  }),

  // Send a local test signal to verify the dashboard & paper-trade pipeline
  simulate: publicQuery
    .input(
      z.object({
        symbol: z.string().trim().min(1).max(20).default("EURUSD"),
        market: z
          .enum(["crypto", "forex", "stocks", "commodities"])
          .default("forex"),
        action: z.enum(["BUY", "SELL"]).default("BUY"),
        volume: z.number().finite().positive().default(0.1),
      })
    )
    .mutation(async ({ input }) => {
      const symbol = input.symbol.toUpperCase();
      const quote = await getCurrentPrice(symbol, input.market);
      const price = quote.price;
      const riskPct = input.market === "forex" ? 0.004 : 0.015;
      const stopLoss =
        input.action === "BUY"
          ? price * (1 - riskPct)
          : price * (1 + riskPct);
      const takeProfit =
        input.action === "BUY"
          ? price * (1 + riskPct * 2)
          : price * (1 - riskPct * 2);

      return simulateMT5Signal({
        symbol,
        action: input.action,
        price: Number(price.toFixed(input.market === "forex" ? 5 : 2)),
        stopLoss: Number(stopLoss.toFixed(input.market === "forex" ? 5 : 2)),
        takeProfit: Number(takeProfit.toFixed(input.market === "forex" ? 5 : 2)),
        volume: input.volume,
        magic: 12345,
        comment: `${input.action} demo EA signal`,
        timestamp: new Date().toISOString(),
        accountId: "demo-test",
      });
    }),

  // Get webhook setup info
  info: publicQuery.query(() => ({
    webhookUrl: "/api/mt5/webhook",
    eaDownloadUrl: "/api/mt5/ea-template",
    method: "POST",
    secretConfigured: isMT5SecretConfigured(),
    headers: {
      "Content-Type": "application/json",
      "X-MT5-Secret": "<your MT5_WEBHOOK_SECRET>",
    },
    note: isMT5SecretConfigured()
      ? "MT5_WEBHOOK_SECRET is configured on the server."
      : "Set MT5_WEBHOOK_SECRET on the server to accept authenticated MetaTrader 5 webhooks.",
  })),
});

// Register the raw Hono webhook & EA download endpoints (outside tRPC)
export function registerMT5Webhook(app: Hono<any>): void {
  app.get("/api/mt5/ea-template", async (c) => {
    try {
      const filePath = path.resolve(process.cwd(), "MT5_EA.mq5");
      const content = await readFile(filePath, "utf8");
      return new Response(content, {
        status: 200,
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "content-disposition": 'attachment; filename="MT5_EA.mq5"',
        },
      });
    } catch {
      return c.json({ error: "MT5_EA.mq5 template not found" }, 404);
    }
  });

  app.post("/api/mt5/webhook", async (c) => {
    try {
      const secret = c.req.header("X-MT5-Secret") ?? "";

      let rawBody: unknown;
      try {
        rawBody = await c.req.json();
      } catch {
        return c.json({ error: "Invalid JSON body" }, 400);
      }

      const parsed = mt5PayloadSchema.safeParse(rawBody);
      if (!parsed.success) {
        return c.json(
          { error: "Invalid webhook payload", details: parsed.error.flatten() },
          400
        );
      }

      const body: MT5Signal = parsed.data;
      const result = await receiveMT5Signal(body, secret);

      if (result.status === "rejected") {
        return c.json({ error: result.reason ?? "Rejected" }, 401);
      }

      return c.json(result, 200);
    } catch (err) {
      console.error("MT5 webhook error:", err);
      return c.json({ error: "Internal server error" }, 500);
    }
  });
}

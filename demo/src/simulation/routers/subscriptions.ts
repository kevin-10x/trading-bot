import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";

export type PlanId = "free" | "starter" | "professional" | "enterprise";

export interface SubscriptionPlan {
  id: PlanId;
  name: string;
  price: number;
  interval: "monthly" | "yearly";
  features: string[];
  limits: {
    signalsPerDay: number;
    markets: number;
    backtestsPerDay: number;
    telegramAlerts: boolean;
    emailAlerts: boolean;
    portfolioTracking: boolean;
    advancedIndicators: boolean;
    mt5Webhook: boolean;
  };
}

interface SubscriptionRecord {
  plan: PlanId;
  status: "trial" | "active" | "cancelled";
  trialEndsAt: string;
  updatedAt: string;
}

const PLANS: Record<PlanId, SubscriptionPlan> = {
  free: {
    id: "free",
    name: "Free",
    price: 0,
    interval: "monthly",
    features: [
      "5 signals per day",
      "Crypto market only",
      "Core technical indicators",
      "In-app price alerts",
      "Local watchlist persistence",
    ],
    limits: {
      signalsPerDay: 5,
      markets: 1,
      backtestsPerDay: 1,
      telegramAlerts: false,
      emailAlerts: true,
      portfolioTracking: false,
      advancedIndicators: false,
      mt5Webhook: false,
    },
  },
  starter: {
    id: "starter",
    name: "Starter",
    price: 19,
    interval: "monthly",
    features: [
      "50 signals per day",
      "Crypto + Forex markets",
      "All technical indicators",
      "Email + Telegram alert hooks",
      "Backtesting & trade log CSV",
      "Paper trading portfolio",
    ],
    limits: {
      signalsPerDay: 50,
      markets: 2,
      backtestsPerDay: 10,
      telegramAlerts: true,
      emailAlerts: true,
      portfolioTracking: true,
      advancedIndicators: false,
      mt5Webhook: false,
    },
  },
  professional: {
    id: "professional",
    name: "Professional",
    price: 49,
    interval: "monthly",
    features: [
      "Unlimited signal scans",
      "All markets (Crypto, Forex, Stocks, Commodities)",
      "ML + Technical Ensemble scoring",
      "Auto-scanner & risk guardrails",
      "Email + Telegram alert hooks",
      "Full backtest charts & history",
      "MetaTrader 5 webhook bridge",
    ],
    limits: {
      signalsPerDay: 999999,
      markets: 4,
      backtestsPerDay: 100,
      telegramAlerts: true,
      emailAlerts: true,
      portfolioTracking: true,
      advancedIndicators: true,
      mt5Webhook: true,
    },
  },
  enterprise: {
    id: "enterprise",
    name: "Enterprise",
    price: 149,
    interval: "monthly",
    features: [
      "Everything in Professional",
      "Custom API & webhook integration",
      "Multi-strategy tuning",
      "White-label branding",
      "Dedicated support",
      "Team accounts (up to 10)",
    ],
    limits: {
      signalsPerDay: 999999,
      markets: 4,
      backtestsPerDay: 999999,
      telegramAlerts: true,
      emailAlerts: true,
      portfolioTracking: true,
      advancedIndicators: true,
      mt5Webhook: true,
    },
  },
};

const TRIAL_DAYS = 30;
const subscriptionsByUser = new Map<string, SubscriptionRecord>();

function getOrCreateRecord(userId: string): SubscriptionRecord {
  const existing = subscriptionsByUser.get(userId);
  if (existing) return existing;

  const trialEndDate = new Date();
  trialEndDate.setDate(trialEndDate.getDate() + TRIAL_DAYS);
  const record: SubscriptionRecord = {
    plan: "professional",
    status: "trial",
    trialEndsAt: trialEndDate.toISOString(),
    updatedAt: new Date().toISOString(),
  };
  subscriptionsByUser.set(userId, record);
  return record;
}

export const subscriptionsRouter = createRouter({
  plans: publicQuery.query(() => {
    return Object.values(PLANS);
  }),

  current: publicQuery
    .input(z.object({ userId: z.string().default("default") }))
    .query(({ input }) => {
      const record = getOrCreateRecord(input.userId);
      const plan = PLANS[record.plan];
      const msRemaining = new Date(record.trialEndsAt).getTime() - Date.now();
      const daysRemaining = Math.max(
        0,
        Math.ceil(msRemaining / (1000 * 60 * 60 * 24))
      );

      return {
        plan: record.plan,
        status: record.status,
        trialEndsAt: record.trialEndsAt,
        daysRemaining,
        features: plan.features,
        limits: plan.limits,
        isTrial: record.status === "trial",
        billingMode: "preview" as const,
        canUpgrade: record.plan !== "enterprise",
        updatedAt: record.updatedAt,
      };
    }),

  checkLimit: publicQuery
    .input(
      z.object({
        userId: z.string().default("default"),
        action: z.enum([
          "signal",
          "backtest",
          "telegram_alert",
          "advanced_indicator",
          "mt5_webhook",
        ]),
      })
    )
    .query(({ input }) => {
      const record = getOrCreateRecord(input.userId);
      const plan = PLANS[record.plan];
      const isTrial = record.status === "trial";

      if (isTrial) {
        return {
          allowed: true,
          remaining: 999999,
          limit: 999999,
          isTrial: true,
        };
      }

      if (input.action === "telegram_alert") {
        return {
          allowed: plan.limits.telegramAlerts,
          remaining: plan.limits.telegramAlerts ? 1 : 0,
          limit: plan.limits.telegramAlerts ? 1 : 0,
          isTrial: false,
        };
      }
      if (input.action === "advanced_indicator") {
        return {
          allowed: plan.limits.advancedIndicators,
          remaining: plan.limits.advancedIndicators ? 1 : 0,
          limit: plan.limits.advancedIndicators ? 1 : 0,
          isTrial: false,
        };
      }
      if (input.action === "mt5_webhook") {
        return {
          allowed: plan.limits.mt5Webhook,
          remaining: plan.limits.mt5Webhook ? 1 : 0,
          limit: plan.limits.mt5Webhook ? 1 : 0,
          isTrial: false,
        };
      }

      const limit =
        input.action === "signal"
          ? plan.limits.signalsPerDay
          : plan.limits.backtestsPerDay;
      return {
        allowed: true,
        remaining: limit,
        limit,
        isTrial: false,
      };
    }),

  subscribe: publicQuery
    .input(
      z.object({
        userId: z.string().default("default"),
        planId: z.enum(["free", "starter", "professional", "enterprise"]),
      })
    )
    .mutation(({ input }) => {
      const plan = PLANS[input.planId];
      if (!plan) {
        throw new Error("Invalid plan");
      }

      const existing = getOrCreateRecord(input.userId);
      const updated: SubscriptionRecord = {
        plan: input.planId,
        status: "active",
        trialEndsAt: existing.trialEndsAt,
        updatedAt: new Date().toISOString(),
      };
      subscriptionsByUser.set(input.userId, updated);

      return {
        success: true,
        plan: input.planId,
        status: "active" as const,
        billingMode: "preview" as const,
        features: plan.features,
        limits: plan.limits,
        message: `Switched preview session to ${plan.name} plan (no payment was charged).`,
      };
    }),

  cancel: publicQuery
    .input(z.object({ userId: z.string().default("default") }))
    .mutation(({ input }) => {
      const existing = getOrCreateRecord(input.userId);
      const updated: SubscriptionRecord = {
        ...existing,
        status: "cancelled",
        updatedAt: new Date().toISOString(),
      };
      subscriptionsByUser.set(input.userId, updated);

      return {
        success: true,
        status: "cancelled" as const,
        message: "Preview subscription marked as cancelled.",
      };
    }),
});

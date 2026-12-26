import { toast } from "sonner";
import { Check, Info, Sparkles, XCircle } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button } from "@/components/ui/button";

export default function Subscription() {
  const utils = trpc.useUtils();
  const plansQuery = trpc.subscriptions.plans.useQuery();
  const currentQuery = trpc.subscriptions.current.useQuery({
    userId: "default",
  });

  const cancelMutation = trpc.subscriptions.cancel.useMutation({
    onSuccess: (res) => {
      utils.subscriptions.current.invalidate();
      toast.info(res.message);
    },
    onError: (err) => {
      toast.error(`Failed to cancel: ${err.message}`);
    },
  });

  const plans = plansQuery.data || [];
  const current = currentQuery.data;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="text-center max-w-2xl mx-auto">
        <h1 className="text-3xl font-bold text-white">Plans &amp; Packaging</h1>
        <p className="text-gray-400 text-sm mt-2">
          Tiered SaaS plans configured for crypto, forex, stocks, commodities, alerts, and MetaTrader 5 webhooks.
        </p>
        {current && (
          <p className="mt-3 inline-flex items-center gap-2 text-xs text-blue-300 font-mono tabular-nums">
            <Sparkles className="w-3.5 h-3.5" />
            Current: {current.plan.toUpperCase()} · {current.status.toUpperCase()}
            {current.isTrial ? ` (${current.daysRemaining}d trial remaining)` : ""}
          </p>
        )}
      </div>

      {/* Honest billing preview notice */}
      <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 flex items-start gap-3 text-sm text-amber-200/90">
        <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <p className="text-xs leading-relaxed">
          <span className="font-semibold text-amber-300">
            Preview Billing Mode:
          </span>{" "}
          Switching plans updates your active session limits locally on the server—no payment gateway (Stripe / PayPal / M-Pesa) is connected yet and no card is charged.
        </p>
      </div>

      {/* Plans Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {plans.map((plan) => (
          <PlanCard
            key={plan.id}
            plan={plan}
            isCurrent={current?.plan === plan.id && current?.status !== "cancelled"}
            isTrial={current?.isTrial}
          />
        ))}
      </div>

      {/* Cancel current active plan */}
      {current && current.status !== "cancelled" && current.plan !== "free" && (
        <div className="flex justify-end">
          <button
            type="button"
            disabled={cancelMutation.isPending}
            onClick={() => cancelMutation.mutate({ userId: "default" })}
            className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-red-400 transition-colors"
          >
            <XCircle className="w-3.5 h-3.5" />
            Cancel current preview plan
          </button>
        </div>
      )}

      {/* SaaS Launch Checklist */}
      <div className="bg-[#111827] rounded-xl border border-gray-800 p-6">
        <h3 className="text-base font-semibold text-white mb-4">
          Checklist to Accept Real Payments
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <ChecklistItem
            title="1. Persistent database & user accounts"
            description="Configure DATABASE_URL (MySQL) or migrate user/subscription storage to a hosted database so plans survive restarts."
          />
          <ChecklistItem
            title="2. Payment checkout & webhooks"
            description="Connect Stripe, PayPal, or M-Pesa checkout and update subscription status only after verified webhook confirmation."
          />
          <ChecklistItem
            title="3. Live data & alert delivery"
            description="Set ALPHA_VANTAGE_API_KEY for forex quotes, plus SMTP_USER/SMTP_PASS and TELEGRAM_BOT_TOKEN for outbound alerts."
          />
          <ChecklistItem
            title="4. Legal & risk disclaimers"
            description="Publish terms of service and clarify that signals and backtests are informational tools, not guaranteed financial advice."
          />
        </div>
      </div>
    </div>
  );
}

function PlanCard({
  plan,
  isCurrent,
  isTrial,
}: {
  plan: {
    id: "free" | "starter" | "professional" | "enterprise";
    name: string;
    price: number;
    features: string[];
  };
  isCurrent: boolean;
  isTrial?: boolean;
}) {
  const utils = trpc.useUtils();
  const subscribe = trpc.subscriptions.subscribe.useMutation({
    onSuccess: (res) => {
      utils.subscriptions.current.invalidate();
      toast.success(res.message);
    },
    onError: (err) => {
      toast.error(`Plan update failed: ${err.message}`);
    },
  });

  const isPopular = plan.id === "professional";
  const isFree = plan.price === 0;

  return (
    <div
      className={`bg-[#111827] rounded-xl border p-5 flex flex-col ${
        isCurrent
          ? "border-blue-500"
          : isPopular
          ? "border-blue-500/40"
          : "border-gray-800"
      }`}
    >
      <div className="mb-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-semibold text-white">{plan.name}</h3>
          {isCurrent ? (
            <span className="text-[11px] font-medium text-blue-400">
              Current
            </span>
          ) : isPopular ? (
            <span className="text-[11px] font-medium text-emerald-400">
              Recommended
            </span>
          ) : null}
        </div>
        <div className="mt-2 flex items-baseline gap-1 font-mono tabular-nums">
          <span className="text-3xl font-bold text-white">${plan.price}</span>
          {!isFree && <span className="text-gray-500 text-xs">/month</span>}
        </div>
      </div>

      <ul className="space-y-2.5 flex-1 mb-6">
        {plan.features.map((feature, i) => (
          <li key={i} className="flex items-start gap-2 text-xs text-gray-300">
            <Check className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
            <span>{feature}</span>
          </li>
        ))}
      </ul>

      <Button
        onClick={() =>
          subscribe.mutate({ userId: "default", planId: plan.id })
        }
        disabled={(isCurrent && !isTrial) || subscribe.isPending}
        className={`w-full whitespace-nowrap ${
          isCurrent && !isTrial
            ? "bg-gray-800 text-gray-400 cursor-default"
            : isPopular
            ? "bg-blue-600 hover:bg-blue-500 text-white"
            : "bg-gray-800 hover:bg-gray-700 text-white"
        }`}
      >
        {isCurrent && !isTrial
          ? "Active Plan"
          : isCurrent && isTrial
          ? "Activate (Preview)"
          : isFree
          ? "Switch to Free"
          : "Select (Preview)"}
      </Button>
    </div>
  );
}

function ChecklistItem({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="p-4 rounded-lg bg-gray-900/60 border border-gray-800">
      <p className="text-sm font-medium text-white">{title}</p>
      <p className="text-xs text-gray-400 mt-1 leading-relaxed">{description}</p>
    </div>
  );
}

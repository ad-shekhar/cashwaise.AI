import {
  Activity,
  BellRing,
  Bot,
  CreditCard,
  Flame,
  LineChart,
  Receipt,
  ShieldCheck,
  Wallet,
} from "lucide-react";

export const statsData = [
  {
    value: "6.4%",
    label: "Avg. Personal Inflation Tracked",
  },
  {
    value: "<1.2s",
    label: "Instant AI Receipt Capture",
  },
  {
    value: "3-Tier",
    label: "Instant Red-Zone Alerts",
  },
  {
    value: "5 Types",
    label: "Bank, Demat & Credit Ledgers",
  },
];

export const featuresData = [
  {
    icon: <Flame className="h-6 w-6 text-rose-500" />,
    badge: "Personal CPI",
    title: "Personal Inflation & Cash Drag",
    description:
      "Measure your true cost-of-living inflation from real expenses and see how much purchasing power idle bank cash loses every month.",
  },
  {
    icon: <BellRing className="h-6 w-6 text-amber-500" />,
    badge: "Instant Guardrails",
    title: "Real-Time Red-Zone Alerts",
    description:
      "Receive proactive email alerts at 80% Warning, 90% Red Zone, and 100% Cap Exhaustion—with month-end burn projections.",
  },
  {
    icon: <Bot className="h-6 w-6 text-blue-600" />,
    badge: "AI CFO Buddy",
    title: "Grounded Financial Copilot",
    description:
      "Ask anything about your cash runway, category drift, or surplus deployment—backed strictly by your live private ledger.",
  },
  {
    icon: <LineChart className="h-6 w-6 text-emerald-500" />,
    badge: "Real Yield",
    title: "Beats-Inflation Market Matrix",
    description:
      "Compare Savings, T-Bills, Arbitrage Funds, Gold, and Index Equity against your personal inflation hurdle after taxes.",
  },
  {
    icon: <Receipt className="h-6 w-6 text-indigo-500" />,
    badge: "Smart Scan",
    title: "One-Tap Receipt & Bill Capture",
    description:
      "Snap any invoice or UPI slip—smart vision extracts merchant, amount, date, and inflation category in seconds.",
  },
  {
    icon: <Wallet className="h-6 w-6 text-cyan-500" />,
    badge: "Private Ledger",
    title: "Automated Recurring Tracking",
    description:
      "Unify Current, Savings, Demat, Mutual Fund, and Credit accounts in one bank-grade private ledger with zero ads or loan spam.",
  },
];

export const howItWorksData = [
  {
    icon: <CreditCard className="h-6 w-6 text-blue-600" />,
    step: "01",
    title: "Set Up in Under 60 Seconds",
    description:
      "Connect Bank, Demat, Investment, or Credit accounts—or load a 90-day sample portfolio in one click to explore immediately.",
  },
  {
    icon: <Activity className="h-6 w-6 text-indigo-600" />,
    step: "02",
    title: "Track Burn & Personal CPI",
    description:
      "Watch live cashflow velocity, red-zone budget pacing, and your basket-weighted personal inflation update on every transaction.",
  },
  {
    icon: <ShieldCheck className="h-6 w-6 text-emerald-600" />,
    step: "03",
    title: "Protect Purchasing Power",
    description:
      "Use the AI CFO and 10-year Purchasing Power Simulator to move idle cash from 3% savings into inflation-beating assets.",
  },
];

export const testimonialsData = [
  {
    name: "Aarav Mehta",
    role: "Product Lead & Angel Investor",
    image: "https://randomuser.me/api/portraits/men/75.jpg",
    quote:
      "Seeing my personal inflation at 7.1% while my savings cash earned 3% was a wake-up call. CashWise.AI connects daily spending directly to Demat wealth decisions.",
  },
  {
    name: "Sarah Johnson",
    role: "Founder, Studio Nine",
    image: "https://randomuser.me/api/portraits/women/75.jpg",
    quote:
      "The 90% red-zone alerts catch big expenses before we blow the monthly budget, and one-tap receipt capture saves hours every week.",
  },
  {
    name: "Rohan Kulkarni",
    role: "Principal Quantitative Analyst",
    image: "https://randomuser.me/api/portraits/men/32.jpg",
    quote:
      "Finally a personal wealth platform that feels like an institutional terminal—accurate numbers, real-yield hurdles, and zero loan spam.",
  },
];

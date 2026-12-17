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
    label: "Avg. Personal CPI Tracked",
  },
  {
    value: "<1.2s",
    label: "Gemini Vision Receipt OCR",
  },
  {
    value: "3-Tier",
    label: "Red-Zone Resend Guardrails",
  },
  {
    value: "5 Types",
    label: "Bank, Demat & Credit Ledgers",
  },
];

export const featuresData = [
  {
    icon: <Flame className="h-6 w-6 text-rose-500" />,
    badge: "Inflation Engine",
    title: "Personal CPI & Cash Drag",
    description:
      "Calculate your true basket-weighted personal inflation rate from real transactions and measure purchasing power erosion on idle cash.",
  },
  {
    icon: <BellRing className="h-6 w-6 text-amber-500" />,
    badge: "Resend Architecture",
    title: "Real-Time Red-Zone Alerts",
    description:
      "Instant tiered email alerts at 80% Warning, 90% Red Zone, and 100% Exhaustion—complete with burn-pace projections and audit logs.",
  },
  {
    icon: <Bot className="h-6 w-6 text-blue-600" />,
    badge: "AI CFO Buddy",
    title: "Context-Aware AI Copilot",
    description:
      "Ask anything about your cash runway, category drift, or surplus deployment—backed by your live PostgreSQL ledger and Gemini models.",
  },
  {
    icon: <LineChart className="h-6 w-6 text-emerald-500" />,
    badge: "Market Matrix",
    title: "Real Yield vs. Inflation",
    description:
      "Benchmark Savings, T-Bills, AAA Bonds, Gold, and Index Equity against your personal inflation hurdle to spot real wealth compounding.",
  },
  {
    icon: <Receipt className="h-6 w-6 text-indigo-500" />,
    badge: "Multi-Model OCR",
    title: "Fault-Tolerant Receipt Scanner",
    description:
      "Snap any invoice or UPI slip. Gemini Vision extracts merchant, amount, date, and category with automatic model fallback and validation.",
  },
  {
    icon: <Wallet className="h-6 w-6 text-cyan-500" />,
    badge: "Unified Ledgers",
    title: "Bank, Demat & Credit Sync",
    description:
      "Manage Current, Savings, Demat, Investment, and Credit accounts in one atomic ledger with recurring automation via Inngest.",
  },
];

export const howItWorksData = [
  {
    icon: <CreditCard className="h-6 w-6 text-blue-600" />,
    step: "01",
    title: "Connect Your Accounts",
    description:
      "Set up Bank, Demat, Investment, or Credit ledgers with one-click demo seeding or instant manual/OCR entry.",
  },
  {
    icon: <Activity className="h-6 w-6 text-indigo-600" />,
    step: "02",
    title: "Monitor Burn & Inflation",
    description:
      "Watch real-time cashflow, red-zone budget pacing, and category-weighted personal CPI update on every transaction.",
  },
  {
    icon: <ShieldCheck className="h-6 w-6 text-emerald-600" />,
    step: "03",
    title: "Outpace Inflation with AI",
    description:
      "Use the AI Finance Buddy and 10-year Purchasing Power Simulator to redeploy idle cash into inflation-beating assets.",
  },
];

export const testimonialsData = [
  {
    name: "Aarav Mehta",
    role: "Product Lead & Angel Investor",
    image: "https://randomuser.me/api/portraits/men/75.jpg",
    quote:
      "Seeing my personal CPI at 7.1% while my checking cash earned 3% was a wake-up call. CashWise.AI bridges daily expense tracking and Demat allocation.",
  },
  {
    name: "Sarah Johnson",
    role: "Founder, Studio Nine",
    image: "https://randomuser.me/api/portraits/women/75.jpg",
    quote:
      "The 90% red-zone email alerts fire the second a big vendor charge pushes us near cap, and the AI receipt scanner saves hours every week.",
  },
  {
    name: "Rohan Kulkarni",
    role: "Principal Quantitative Analyst",
    image: "https://randomuser.me/api/portraits/men/32.jpg",
    quote:
      "Finally a personal finance tool that feels like an institutional terminal—tabular numbers, real-yield benchmarks, and zero fluff.",
  },
];

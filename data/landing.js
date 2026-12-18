import {
  Bell,
  CalendarClock,
  Flame,
  LineChart,
  Receipt,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from "lucide-react";

export const statsData = [
  {
    value: "6.4%",
    label: "Avg. personal inflation tracked",
  },
  {
    value: "< 2s",
    label: "Receipt capture",
  },
  {
    value: "80 / 90%",
    label: "Early spending alerts",
  },
  {
    value: "5 types",
    label: "Bank, Demat & credit accounts",
  },
];

export const featuresData = [
  {
    icon: <Flame className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />,
    title: "Personal inflation & idle cash loss",
    description:
      "Measure your real cost of living from actual spending and see how much purchasing power idle bank cash loses every month.",
  },
  {
    icon: <Bell className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />,
    title: "Proactive spending alerts",
    description:
      "Get a timely heads-up when monthly spending crosses 80%, 90%, or your full cap—before you overrun your budget.",
  },
  {
    icon: <TrendingUp className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />,
    title: "Clear answers from your numbers",
    description:
      "Ask plain questions about your cash runway, category trends, or surplus cash—grounded strictly in your own transactions.",
  },
  {
    icon: <LineChart className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />,
    title: "Real returns after inflation & tax",
    description:
      "Compare savings accounts, T-bills, arbitrage funds, gold, and index funds side by side against your personal inflation rate.",
  },
  {
    icon: <Receipt className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />,
    title: "One-tap receipt & statement import",
    description:
      "Upload bank CSVs, mutual fund statements, or receipt photos without duplicate entries or manual spreadsheet cleanup.",
  },
  {
    icon: <CalendarClock className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />,
    title: "Automated recurring tracking",
    description:
      "Keep bank, Demat, mutual fund, and credit card accounts updated automatically in one private place with zero ads.",
  },
];

export const howItWorksData = [
  {
    icon: <Wallet className="h-5 w-5 text-foreground" />,
    step: "01",
    title: "Add your accounts",
    description:
      "Create bank, Demat, investment, or credit accounts in under a minute—or load sample data to explore right away.",
  },
  {
    icon: <TrendingUp className="h-5 w-5 text-foreground" />,
    step: "02",
    title: "Track spending & personal inflation",
    description:
      "Import a statement or scan receipts to see your cash flow, budget pace, and true personal inflation update live.",
  },
  {
    icon: <ShieldCheck className="h-5 w-5 text-foreground" />,
    step: "03",
    title: "Protect your purchasing power",
    description:
      "Spot idle cash loss early and compare inflation-beating options across debt, gold, and equity.",
  },
];

export const testimonialsData = [
  {
    name: "Aarav Mehta",
    role: "Product Lead & Angel Investor",
    image: "https://randomuser.me/api/portraits/men/75.jpg",
    quote:
      "Seeing my personal inflation at 7.1% while my savings earned 3% made the tradeoff obvious. CashWise ties everyday spending to long-term wealth.",
  },
  {
    name: "Sarah Johnson",
    role: "Founder, Studio Nine",
    image: "https://randomuser.me/api/portraits/women/75.jpg",
    quote:
      "The 90% spending alert catches large charges before the month gets away from us, and statement imports take less than a minute.",
  },
  {
    name: "Rohan Kulkarni",
    role: "Quantitative Analyst",
    image: "https://randomuser.me/api/portraits/men/32.jpg",
    quote:
      "Calm, uncluttered, and accurate. Clean numbers, real after-tax comparisons, and no noisy upsells.",
  },
];

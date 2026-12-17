import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

function fmt(amount, currency = "INR") {
  const num = Number(amount || 0);
  const symbol = currency === "USD" ? "$" : "₹";
  return `${symbol}${num.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function EmailTemplate({
  userName = "there",
  type = "monthly-report",
  data = {},
}) {
  const currency = data?.currency || "INR";

  if (type === "monthly-report") {
    const net = (data?.stats?.totalIncome || 0) - (data?.stats?.totalExpenses || 0);
    return (
      <Html>
        <Head />
        <Preview>CashWise.AI Monthly Wealth & Inflation Brief — {data?.month}</Preview>
        <Body style={styles.body}>
          <Container style={styles.container}>
            <Text style={styles.brandTag}>CASHWISE.AI • WEALTH & INFLATION INTELLIGENCE</Text>
            <Heading style={styles.title}>Monthly Executive Brief</Heading>
            <Text style={styles.subtitle}>
              Prepared for {userName} • {data?.month}
            </Text>

            <Section style={styles.gridBox}>
              <div style={styles.statCard}>
                <Text style={styles.statLabel}>Total Inflow</Text>
                <Text style={{ ...styles.statValue, color: "#059669" }}>
                  {fmt(data?.stats?.totalIncome, currency)}
                </Text>
              </div>
              <div style={styles.statCard}>
                <Text style={styles.statLabel}>Total Outflow</Text>
                <Text style={{ ...styles.statValue, color: "#e11d48" }}>
                  {fmt(data?.stats?.totalExpenses, currency)}
                </Text>
              </div>
              <div style={styles.statCard}>
                <Text style={styles.statLabel}>Net Retained</Text>
                <Text
                  style={{
                    ...styles.statValue,
                    color: net >= 0 ? "#0f172a" : "#e11d48",
                  }}
                >
                  {fmt(net, currency)}
                </Text>
              </div>
            </Section>

            {data?.stats?.byCategory && Object.keys(data.stats.byCategory).length > 0 && (
              <Section style={styles.section}>
                <Heading style={styles.sectionHeading}>Category Allocation</Heading>
                {Object.entries(data.stats.byCategory)
                  .sort((a, b) => b[1] - a[1])
                  .map(([category, amount]) => (
                    <div key={category} style={styles.row}>
                      <Text style={styles.rowLabel}>{category}</Text>
                      <Text style={styles.rowValue}>{fmt(amount, currency)}</Text>
                    </div>
                  ))}
              </Section>
            )}

            {data?.insights && data.insights.length > 0 && (
              <Section style={styles.aiSection}>
                <Heading style={styles.sectionHeading}>AI CFO Insights</Heading>
                {data.insights.map((insight, index) => (
                  <Text key={index} style={styles.bulletText}>
                    • {insight}
                  </Text>
                ))}
              </Section>
            )}

            <Section style={{ textAlign: "center", marginTop: "24px" }}>
              <Button href={`${APP_URL}/insights`} style={styles.ctaButton}>
                Open Inflation & AI Copilot
              </Button>
            </Section>

            <Hr style={styles.hr} />
            <Text style={styles.footer}>
              CashWise.AI • Automated Personal Finance & Purchasing Power Protection
            </Text>
          </Container>
        </Body>
      </Html>
    );
  }

  // Budget Alert (WARNING / CRITICAL / EXHAUSTED)
  const level = data?.level || "WARNING";
  const isExhausted = level === "EXHAUSTED";
  const isRedZone = level === "CRITICAL" || isExhausted;
  const remaining = Number(data?.budgetAmount || 0) - Number(data?.totalExpenses || 0);

  const badgeStyle = isExhausted
    ? { backgroundColor: "#fee2e2", color: "#991b1b", border: "1px solid #fca5a5" }
    : isRedZone
      ? { backgroundColor: "#ffe4e6", color: "#be123c", border: "1px solid #fda4af" }
      : { backgroundColor: "#fef3c7", color: "#92400e", border: "1px solid #fcd34d" };

  const headline = isExhausted
    ? "Monthly Budget Cap Exhausted"
    : isRedZone
      ? "Red-Zone Budget Alert: Cap Nearly Exhausted"
      : "Monthly Budget Warning";

  return (
    <Html>
      <Head />
      <Preview>
        {headline} ({Number(data?.percentageUsed || 0).toFixed(1)}% used)
      </Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Text style={styles.brandTag}>CASHWISE.AI • BUDGET GUARDRAIL ALERT</Text>
          <div style={{ ...styles.badge, ...badgeStyle }}>
            {level} • {Number(data?.percentageUsed || 0).toFixed(1)}% UTILIZED
          </div>
          <Heading style={styles.title}>{headline}</Heading>
          <Text style={styles.text}>
            Hi {userName}, your spending on <strong>{data?.accountName || "Primary Account"}</strong>{" "}
            has reached <strong>{Number(data?.percentageUsed || 0).toFixed(1)}%</strong> of your monthly budget cap.
          </Text>

          <Section style={styles.gridBox}>
            <div style={styles.statCard}>
              <Text style={styles.statLabel}>Monthly Cap</Text>
              <Text style={styles.statValue}>{fmt(data?.budgetAmount, currency)}</Text>
            </div>
            <div style={styles.statCard}>
              <Text style={styles.statLabel}>Spent Month-to-Date</Text>
              <Text style={{ ...styles.statValue, color: "#e11d48" }}>
                {fmt(data?.totalExpenses, currency)}
              </Text>
            </div>
            <div style={styles.statCard}>
              <Text style={styles.statLabel}>
                {remaining >= 0 ? "Remaining Headroom" : "Overrun Amount"}
              </Text>
              <Text
                style={{
                  ...styles.statValue,
                  color: remaining >= 0 ? "#0f172a" : "#dc2626",
                }}
              >
                {fmt(Math.abs(remaining), currency)}
              </Text>
            </div>
          </Section>

          {data?.projectedSpend ? (
            <Section style={styles.section}>
              <Text style={styles.text}>
                At your current burn pace, projected month-end spend is{" "}
                <strong>{fmt(data.projectedSpend, currency)}</strong>.{" "}
                {remaining > 0 && data?.daysRemaining
                  ? `Limit daily discretionary spend to ${fmt(
                      remaining / Math.max(1, data.daysRemaining),
                      currency
                    )}/day to stay within cap.`
                  : "Consider pausing non-essential expenses for the rest of this cycle."}
              </Text>
            </Section>
          ) : null}

          <Section style={{ textAlign: "center", marginTop: "24px" }}>
            <Button href={`${APP_URL}/dashboard`} style={styles.ctaButton}>
              Review Ledger & Budget Cap
            </Button>
          </Section>

          <Hr style={styles.hr} />
          <Text style={styles.footer}>
            Sent by CashWise.AI Guardrails • Manage thresholds anytime in your Dashboard.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

const styles = {
  body: {
    backgroundColor: "#f1f5f9",
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    padding: "24px 0",
  },
  container: {
    backgroundColor: "#ffffff",
    margin: "0 auto",
    padding: "32px",
    borderRadius: "12px",
    border: "1px solid #e2e8f0",
    maxWidth: "580px",
  },
  brandTag: {
    color: "#2563eb",
    fontSize: "11px",
    fontWeight: "700",
    letterSpacing: "0.08em",
    margin: "0 0 12px",
  },
  badge: {
    display: "inline-block",
    padding: "4px 10px",
    borderRadius: "9999px",
    fontSize: "11px",
    fontWeight: "700",
    marginBottom: "12px",
  },
  title: {
    color: "#0f172a",
    fontSize: "24px",
    fontWeight: "700",
    margin: "0 0 8px",
  },
  subtitle: {
    color: "#64748b",
    fontSize: "14px",
    margin: "0 0 24px",
  },
  text: {
    color: "#334155",
    fontSize: "15px",
    lineHeight: "1.6",
    margin: "0 0 16px",
  },
  gridBox: {
    margin: "20px 0",
    padding: "16px",
    backgroundColor: "#f8fafc",
    borderRadius: "8px",
    border: "1px solid #e2e8f0",
  },
  statCard: {
    padding: "10px 12px",
    marginBottom: "8px",
    backgroundColor: "#ffffff",
    borderRadius: "6px",
    border: "1px solid #e2e8f0",
  },
  statLabel: {
    color: "#64748b",
    fontSize: "12px",
    textTransform: "uppercase",
    margin: "0 0 4px",
  },
  statValue: {
    color: "#0f172a",
    fontSize: "20px",
    fontWeight: "700",
    margin: "0",
  },
  section: {
    marginTop: "20px",
    padding: "16px",
    backgroundColor: "#f8fafc",
    borderRadius: "8px",
    border: "1px solid #e2e8f0",
  },
  aiSection: {
    marginTop: "20px",
    padding: "16px",
    backgroundColor: "#eff6ff",
    borderRadius: "8px",
    border: "1px solid #bfdbfe",
  },
  sectionHeading: {
    color: "#0f172a",
    fontSize: "15px",
    fontWeight: "700",
    margin: "0 0 12px",
  },
  row: {
    display: "flex",
    justifyContent: "space-between",
    padding: "8px 0",
    borderBottom: "1px solid #e2e8f0",
  },
  rowLabel: {
    color: "#334155",
    fontSize: "14px",
    textTransform: "capitalize",
    margin: "0",
  },
  rowValue: {
    color: "#0f172a",
    fontSize: "14px",
    fontWeight: "600",
    margin: "0",
  },
  bulletText: {
    color: "#1e3a8a",
    fontSize: "14px",
    lineHeight: "1.5",
    margin: "0 0 8px",
  },
  ctaButton: {
    backgroundColor: "#0f172a",
    color: "#ffffff",
    padding: "12px 24px",
    borderRadius: "8px",
    fontSize: "14px",
    fontWeight: "600",
    textDecoration: "none",
  },
  hr: {
    borderColor: "#e2e8f0",
    margin: "24px 0 16px",
  },
  footer: {
    color: "#94a3b8",
    fontSize: "12px",
    textAlign: "center",
    margin: "0",
  },
};

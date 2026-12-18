"use client";

import { useState } from "react";
import { Check, Copy, Download, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

function drawRoundedRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Renders and downloads a crisp 1200x630 anonymized Real CPI graphic card.
 * Never embeds rupee balances, merchant names, or account numbers.
 */
function exportRealCpiPng({
  personalCpi,
  headlineCpi,
  spread,
  categories,
  periodLabel,
}) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas export is not supported in this browser.");
  }

  // Deep matte slate backdrop
  ctx.fillStyle = "#09090B";
  ctx.fillRect(0, 0, 1200, 630);

  // Subtle architectural grid frame
  ctx.strokeStyle = "#27272A";
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 40, 40, 1120, 550, 20);
  ctx.stroke();

  // Header brand badge
  ctx.fillStyle = "#FAFAFA";
  drawRoundedRect(ctx, 84, 82, 38, 38, 8);
  ctx.fill();
  ctx.fillStyle = "#09090B";
  ctx.font = "600 17px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText("CW", 91, 107);

  ctx.fillStyle = "#FAFAFA";
  ctx.font = "600 22px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText("CashWise", 136, 104);

  ctx.fillStyle = "#A1A1AA";
  ctx.font = "500 16px ui-monospace, SFMono-Regular, monospace";
  ctx.fillText(`ANONYMIZED REAL CPI CARD · ${periodLabel.toUpperCase()}`, 136, 126);

  // Headline vs Personal metric comparison
  ctx.fillStyle = "#A1A1AA";
  ctx.font = "500 18px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText("Your Personal Inflation", 84, 210);

  ctx.fillStyle = "#FAFAFA";
  ctx.font = "600 88px ui-monospace, SFMono-Regular, monospace";
  ctx.fillText(`${personalCpi.toFixed(1)}%`, 84, 298);

  const spreadSign = spread > 0 ? "+" : "";
  const spreadColor =
    spread > 0.25 ? "#F87171" : spread < -0.25 ? "#34D399" : "#A1A1AA";
  ctx.fillStyle = spreadColor;
  ctx.font = "600 22px ui-monospace, SFMono-Regular, monospace";
  ctx.fillText(
    `${spreadSign}${spread.toFixed(1)}% vs. ${headlineCpi.toFixed(1)}% headline CPI`,
    84,
    342
  );

  // Basket drivers on the right panel
  ctx.fillStyle = "#18181B";
  drawRoundedRect(ctx, 620, 176, 496, 310, 16);
  ctx.fill();
  ctx.strokeStyle = "#27272A";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#A1A1AA";
  ctx.font = "600 14px ui-monospace, SFMono-Regular, monospace";
  ctx.fillText("TOP BASKET DRIVERS (% SHARE)", 652, 214);

  const topItems = categories.slice(0, 3);
  if (topItems.length === 0) {
    ctx.fillStyle = "#71717A";
    ctx.font = "400 16px ui-sans-serif, system-ui, sans-serif";
    ctx.fillText("No expense mix breakdown available", 652, 266);
  } else {
    topItems.forEach((item, idx) => {
      const y = 264 + idx * 72;
      ctx.fillStyle = "#FAFAFA";
      ctx.font = "500 18px ui-sans-serif, system-ui, sans-serif";
      ctx.fillText(String(item.label || item.category).slice(0, 26), 652, y);

      ctx.fillStyle = "#A1A1AA";
      ctx.font = "500 16px ui-monospace, SFMono-Regular, monospace";
      ctx.fillText(
        `${Number(item.sharePercent || 0).toFixed(1)}% weight · ${Number(item.inflationRate || 0).toFixed(1)}% CPI`,
        652,
        y + 24
      );

      ctx.fillStyle = "#27272A";
      drawRoundedRect(ctx, 652, y + 34, 432, 8, 4);
      ctx.fill();

      const fillW = Math.max(
        18,
        Math.min(432, (432 * Number(item.sharePercent || 0)) / 100)
      );
      ctx.fillStyle = idx === 0 ? "#818CF8" : "#52525B";
      drawRoundedRect(ctx, 652, y + 34, fillW, 8, 4);
      ctx.fill();
    });
  }

  // Privacy footer
  ctx.fillStyle = "#71717A";
  ctx.font = "400 15px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText(
    "Zero balances, merchants, or personal identifiers included · Check yours free at /audit",
    84,
    546
  );

  const dataUrl = canvas.toDataURL("image/png");
  const link = document.createElement("a");
  link.download = "cashwise-real-cpi.png";
  link.href = dataUrl;
  link.click();
}

export function RealCpiCard({
  personalCpi = 5.5,
  headlineCpi = 5.5,
  inflationSpread = 0,
  topCategories = [],
  periodLabel = "90-day spending basket",
}) {
  const [copied, setCopied] = useState(false);

  const safePersonal = Number.isFinite(Number(personalCpi))
    ? Number(personalCpi)
    : 5.5;
  const safeHeadline = Number.isFinite(Number(headlineCpi))
    ? Number(headlineCpi)
    : 5.5;
  const safeSpread = Number.isFinite(Number(inflationSpread))
    ? Number(inflationSpread)
    : Number((safePersonal - safeHeadline).toFixed(2));

  const spreadSign = safeSpread > 0 ? "+" : "";
  const isAbove = safeSpread > 0.25;
  const isBelow = safeSpread < -0.25;

  const drivers = Array.isArray(topCategories) ? topCategories.slice(0, 3) : [];

  const handleDownload = () => {
    try {
      exportRealCpiPng({
        personalCpi: safePersonal,
        headlineCpi: safeHeadline,
        spread: safeSpread,
        categories: drivers,
        periodLabel,
      });
      toast.success("Downloaded anonymized Real CPI card (PNG).");
    } catch (error) {
      toast.error(error?.message || "Failed to generate PNG card.");
    }
  };

  const handleCopyText = async () => {
    const topDriver = drivers[0]
      ? ` Top driver: ${drivers[0].label} (${Number(drivers[0].sharePercent).toFixed(0)}% of spend).`
      : "";
    const shareUrl =
      typeof window !== "undefined" ? `${window.location.origin}/audit` : "/audit";
    const summaryText = `My Personal Inflation rate is ${safePersonal.toFixed(1)}% vs. ${safeHeadline.toFixed(1)}% headline CPI (${spreadSign}${safeSpread.toFixed(1)}% spread).${topDriver} Run a 10-second anonymized audit: ${shareUrl}`;

    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      toast.success("Anonymized CPI summary copied to clipboard.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Clipboard permission blocked by browser.");
    }
  };

  return (
    <Card className="border bg-card overflow-hidden">
      <CardHeader className="pb-4 border-b bg-muted/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="text-base font-semibold tracking-tight flex items-center gap-2">
              Shareable Real CPI Card
              <Badge variant="outline" className="text-[11px] font-normal gap-1">
                <ShieldCheck className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                Anonymized
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs">
              Shares only your inflation percentages — never rupee balances,
              merchants, or accounts.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={handleCopyText}
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? "Copied" : "Copy summary"}
            </Button>
            <Button
              type="button"
              size="sm"
              className="gap-1.5"
              onClick={handleDownload}
            >
              <Download className="h-3.5 w-3.5" />
              Download PNG
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-5">
        <div className="rounded-xl bg-zinc-950 text-zinc-50 border border-zinc-800 p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-6 space-y-2">
            <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              {periodLabel}
            </p>
            <div className="flex items-baseline gap-3">
              <span className="text-4xl sm:text-5xl font-semibold font-mono tabular-nums tracking-tight">
                {safePersonal.toFixed(1)}%
              </span>
              <span className="text-xs font-mono text-zinc-400 tabular-nums">
                vs. {safeHeadline.toFixed(1)}% CPI
              </span>
            </div>
            <p
              className={`text-xs font-mono tabular-nums font-medium ${
                isAbove
                  ? "text-rose-400"
                  : isBelow
                    ? "text-emerald-400"
                    : "text-zinc-300"
              }`}
            >
              {spreadSign}
              {safeSpread.toFixed(1)}% {isAbove ? "above" : isBelow ? "below" : "near"}{" "}
              headline inflation
            </p>
          </div>

          <div className="md:col-span-6 space-y-3 border-t md:border-t-0 md:border-l border-zinc-800 pt-4 md:pt-0 md:pl-6">
            <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              Top Basket Drivers
            </p>
            {drivers.length === 0 ? (
              <p className="text-xs text-zinc-500">
                Upload a statement or add transactions to compute basket attribution.
              </p>
            ) : (
              <div className="space-y-2.5">
                {drivers.map((item) => (
                  <div key={item.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-200 truncate pr-2">
                        {item.label || item.category}
                      </span>
                      <span className="font-mono tabular-nums text-zinc-400 shrink-0">
                        {Number(item.sharePercent || 0).toFixed(0)}% ·{" "}
                        {Number(item.inflationRate || 0).toFixed(1)}% CPI
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-indigo-400"
                        style={{
                          width: `${Math.min(100, Math.max(6, Number(item.sharePercent || 0)))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

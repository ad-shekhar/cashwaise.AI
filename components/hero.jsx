"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  Flame,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const HeroSection = () => {
  const cardRef = useRef(null);

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;

    const handleScroll = () => {
      if (window.scrollY > 80) {
        el.classList.add("scrolled");
      } else {
        el.classList.remove("scrolled");
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <section className="relative pt-32 pb-20 px-4 overflow-hidden fintech-grid-bg">
      <div className="absolute inset-0 bg-gradient-to-b from-background/40 via-background/80 to-background pointer-events-none" />

      <div className="container mx-auto max-w-6xl relative z-10 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border bg-card/90 px-3.5 py-1.5 text-xs font-medium text-muted-foreground shadow-sm mb-6">
          <Sparkles className="h-3.5 w-3.5 text-blue-600" />
          <span>Personal Inflation Engine + Red-Zone Budget Guardrails</span>
          <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
            v2.0
          </Badge>
        </div>

        <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-foreground leading-[1.08] mb-6">
          Your Personal{" "}
          <span className="gradient-title">Wealth &amp; Inflation</span>
          <br />
          Command Center
        </h1>

        <p className="text-base sm:text-xl text-muted-foreground mb-9 max-w-2xl mx-auto leading-relaxed">
          Track multi-account &amp; Demat balances, compute your real personal
          inflation rate, catch budget overruns in real time with Resend alerts,
          and consult an AI CFO grounded in your live ledger.
        </p>

        <div className="flex flex-wrap justify-center gap-3 mb-14">
          <Link href="/dashboard">
            <Button size="lg" className="px-7 gap-2 shadow-md">
              Launch Wealth OS
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link href="/insights">
            <Button size="lg" variant="outline" className="px-7 gap-2 bg-card">
              <Sparkles className="h-4 w-4 text-blue-600" />
              Explore AI &amp; Inflation Lab
            </Button>
          </Link>
        </div>

        {/* Interactive Terminal Preview */}
        <div className="hero-image-wrapper max-w-5xl mx-auto">
          <div
            ref={cardRef}
            className="hero-image rounded-2xl border bg-card/95 backdrop-blur shadow-2xl overflow-hidden text-left"
          >
            {/* Terminal Top Bar */}
            <div className="flex items-center justify-between px-4 py-3 border-b bg-muted/40">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                <span className="ml-2 text-xs font-mono text-muted-foreground">
                  cashwise.ai / wealth-terminal
                </span>
              </div>
              <Badge
                variant="outline"
                className="font-mono text-[10px] text-emerald-600 border-emerald-500/30 bg-emerald-500/10"
              >
                LIVE TELEMETRY
              </Badge>
            </div>

            {/* Simulated Bento Preview */}
            <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="rounded-xl border bg-background p-4">
                <div className="text-xs text-muted-foreground mb-1">
                  Net Portfolio Value
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums">
                  ₹12,84,500
                </div>
                <div className="text-xs text-emerald-600 mt-1 flex items-center gap-1 font-medium">
                  <TrendingUp className="h-3.5 w-3.5" />
                  +14.2% vs last quarter
                </div>
              </div>

              <div className="rounded-xl border bg-background p-4">
                <div className="text-xs text-muted-foreground mb-1">
                  Personal Inflation (CPI)
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                  6.84%
                </div>
                <div className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                  <Flame className="h-3.5 w-3.5 text-rose-500" />
                  +1.34% above headline CPI
                </div>
              </div>

              <div className="rounded-xl border bg-background p-4">
                <div className="text-xs text-muted-foreground mb-1">
                  Monthly Cap Status
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums text-rose-600">
                  91.4%
                </div>
                <div className="text-xs text-rose-600 mt-1 flex items-center gap-1 font-medium">
                  <BellRing className="h-3.5 w-3.5" />
                  Red-Zone Resend Alert Sent
                </div>
              </div>

              <div className="rounded-xl border bg-background p-4">
                <div className="text-xs text-muted-foreground mb-1">
                  Wealth Health Score
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums text-blue-600">
                  84 / 100
                </div>
                <div className="text-xs text-emerald-600 mt-1 flex items-center gap-1 font-medium">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  7.4 mo liquid runway
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;

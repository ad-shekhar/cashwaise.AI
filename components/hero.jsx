"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

const HeroSection = () => {
  return (
    <section className="pt-28 pb-16 px-4 bg-background">
      <div className="container mx-auto max-w-5xl text-center">
        <p className="text-xs font-medium tracking-wide text-muted-foreground mb-5">
          Private beta · India
        </p>

        <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-semibold tracking-tight text-foreground leading-[1.08] mb-5 max-w-5xl mx-auto [text-wrap:balance]">
          See what your money is actually worth.
        </h1>

        <p className="text-base sm:text-lg text-muted-foreground mb-8 max-w-xl mx-auto leading-relaxed">
          Track your accounts, see how inflation eats into your savings, and get
          a heads-up before you overspend. Private and ad-free.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 mb-4">
          <Link href="/dashboard">
            <Button size="default" className="px-5 gap-2">
              Get started
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <a href="#how-it-works">
            <Button size="default" variant="outline" className="px-5 bg-card">
              See how it works
            </Button>
          </a>
        </div>

        <p className="text-xs text-muted-foreground mb-12">
          No account yet?{" "}
          <Link
            href="/audit"
            className="underline underline-offset-4 hover:text-foreground transition-colors"
          >
            Run a 10-second free statement audit →
          </Link>
        </p>

        {/* Calm High-Trust Product Preview */}
        <div className="max-w-4xl mx-auto rounded-2xl border bg-card shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_rgba(15,23,42,0.06)] text-left overflow-hidden">
          <div className="px-5 py-3.5 border-b flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium text-foreground">
              CashWise · Account summary
            </span>
            <span className="font-mono tabular-nums">December 2026</span>
          </div>

          <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-3 gap-6 divide-y md:divide-y-0 md:divide-x">
            <div className="space-y-1.5">
              <div className="text-xs text-muted-foreground">Net worth</div>
              <div className="text-2xl font-semibold font-mono tabular-nums text-foreground">
                ₹12,84,500
              </div>
              <div className="text-xs font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                +₹1,42,000 this quarter
              </div>
            </div>

            <div className="pt-4 md:pt-0 md:pl-6 space-y-1.5">
              <div className="text-xs text-muted-foreground">
                Personal inflation vs. savings rate
              </div>
              <div className="flex items-baseline gap-2.5">
                <span className="text-2xl font-semibold font-mono tabular-nums text-foreground">
                  6.8%
                </span>
                <span className="text-xs text-muted-foreground font-mono tabular-nums">
                  vs. 31.4% saved
                </span>
              </div>
              <div className="text-xs font-mono tabular-nums text-muted-foreground">
                Idle cash loss: -₹1,140 / month
              </div>
            </div>

            <div className="pt-4 md:pt-0 md:pl-6 space-y-1.5">
              <div className="text-xs text-muted-foreground">
                Monthly spending alert
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-semibold font-mono tabular-nums text-foreground">
                  ₹38,400
                </span>
                <span className="text-xs text-muted-foreground font-mono tabular-nums">
                  / ₹45,000
                </span>
              </div>
              <div className="text-xs font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                85% of monthly cap · On alert watch
              </div>
            </div>
          </div>

          {/* Minimal Cash-Flow Sparkline Strip */}
          <div className="px-5 sm:px-6 py-4 border-t bg-muted/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-xs font-medium text-muted-foreground">
                30-day cash flow
              </span>
              <span className="text-xs font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-medium">
                +₹44,200 net
              </span>
            </div>

            <svg
              viewBox="0 0 320 36"
              className="w-full sm:w-64 h-8 overflow-visible"
              aria-hidden="true"
            >
              <path
                d="M0 28 L32 25 L64 26 L96 20 L128 22 L160 15 L192 17 L224 11 L256 13 L288 7 L320 4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                className="text-indigo-600 dark:text-indigo-400"
              />
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;

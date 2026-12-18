import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import HeroSection from "@/components/hero";
import {
  featuresData,
  howItWorksData,
  statsData,
  testimonialsData,
} from "@/data/landing";

const LandingPage = () => {
  return (
    <div className="min-h-screen bg-background">
      <HeroSection />

      {/* Quiet Metrics Strip */}
      <section className="py-12 border-y bg-card">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {statsData.map((stat, index) => (
              <div key={index} className="text-center sm:text-left">
                <div className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-foreground mb-1">
                  {stat.value}
                </div>
                <div className="text-xs sm:text-sm text-muted-foreground">
                  {stat.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Capabilities */}
      <section id="features" className="py-24">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="max-w-2xl mb-14">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground mb-2">
              Capabilities
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground mb-3">
              Clarity across cash, spending, and real returns
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
              Every transaction updates your personal inflation rate, budget
              headroom, and idle cash metrics automatically.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {featuresData.map((feature, index) => (
              <div
                key={index}
                className="rounded-xl border bg-card p-6 space-y-3 hover:border-foreground/25 transition-colors"
              >
                <div className="h-10 w-10 rounded-lg border bg-muted/50 flex items-center justify-center">
                  {feature.icon}
                </div>
                <h3 className="text-base font-semibold tracking-tight text-foreground">
                  {feature.title}
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {feature.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-24 border-y bg-card/50">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="max-w-2xl mb-14">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground mb-2">
              How it works
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
              From raw statements to clear decisions in minutes
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {howItWorksData.map((item, index) => (
              <div
                key={index}
                className="rounded-xl border bg-card p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-lg border bg-muted/50 flex items-center justify-center">
                    {item.icon}
                  </div>
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    {item.step}
                  </span>
                </div>
                <h3 className="text-base font-semibold tracking-tight text-foreground">
                  {item.title}
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section id="testimonials" className="py-24">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground mb-2">
              Customers
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
              Built for people who care about real returns
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {testimonialsData.map((testimonial, index) => (
              <div
                key={index}
                className="rounded-xl border bg-card p-6 flex flex-col justify-between gap-6"
              >
                <p className="text-sm text-muted-foreground leading-relaxed">
                  &ldquo;{testimonial.quote}&rdquo;
                </p>
                <div className="flex items-center gap-3 pt-4 border-t">
                  <Image
                    src={testimonial.image}
                    alt={testimonial.name}
                    width={36}
                    height={36}
                    className="rounded-full ring-1 ring-border"
                  />
                  <div>
                    <div className="text-sm font-medium text-foreground">
                      {testimonial.name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {testimonial.role}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Restrained Closing CTA */}
      <section className="py-20">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="rounded-2xl border bg-card p-8 sm:p-12 flex flex-col md:flex-row md:items-center justify-between gap-8">
            <div className="max-w-xl space-y-2">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                Stop letting inflation quietly erode your cash.
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground">
                Connect your accounts, set monthly spending alerts, and see your
                real purchasing power in one private place.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link href="/dashboard">
                <Button size="default" className="gap-2">
                  Open dashboard
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/audit">
                <Button size="default" variant="outline">
                  Run free statement audit
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default LandingPage;

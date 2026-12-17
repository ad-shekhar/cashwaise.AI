import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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

      {/* Metrics Strip */}
      <section className="py-14 border-y bg-card/60">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {statsData.map((stat, index) => (
              <div key={index} className="text-center">
                <div className="text-3xl sm:text-4xl font-bold font-mono tabular-nums text-foreground mb-1">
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

      {/* Capabilities Matrix */}
      <section id="features" className="py-20">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <Badge variant="outline" className="mb-3">
              Enterprise Capabilities
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight mb-3">
              Built like an institutional wealth terminal
            </h2>
            <p className="text-muted-foreground">
              Every transaction feeds your inflation engine, red-zone budget
              guardrails, and AI portfolio copilot.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {featuresData.map((feature, index) => (
              <Card
                key={index}
                className="fintech-card hover:border-blue-500/40 hover:shadow-md"
              >
                <CardContent className="p-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="h-11 w-11 rounded-lg bg-muted flex items-center justify-center">
                      {feature.icon}
                    </div>
                    <Badge variant="secondary" className="text-[11px]">
                      {feature.badge}
                    </Badge>
                  </div>
                  <h3 className="text-lg font-semibold">{feature.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {feature.description}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Architecture / How It Works */}
      <section id="architecture" className="py-20 border-y bg-muted/30">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <Badge variant="outline" className="mb-3">
              Workflow
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              From raw receipts to inflation-proof wealth
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {howItWorksData.map((item, index) => (
              <div
                key={index}
                className="rounded-xl border bg-card p-6 space-y-4 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-lg bg-blue-500/10 flex items-center justify-center">
                    {item.icon}
                  </div>
                  <span className="font-mono text-xs font-bold text-muted-foreground">
                    STEP {item.step}
                  </span>
                </div>
                <h3 className="text-lg font-semibold">{item.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section id="testimonials" className="py-20">
        <div className="container mx-auto px-4 max-w-6xl">
          <h2 className="text-3xl font-bold text-center mb-12 tracking-tight">
            Trusted by operators &amp; retail investors
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {testimonialsData.map((testimonial, index) => (
              <Card key={index} className="fintech-card">
                <CardContent className="p-6 flex flex-col justify-between h-full gap-5">
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    &ldquo;{testimonial.quote}&rdquo;
                  </p>
                  <div className="flex items-center gap-3 pt-2 border-t">
                    <Image
                      src={testimonial.image}
                      alt={testimonial.name}
                      width={40}
                      height={40}
                      className="rounded-full ring-1 ring-border"
                    />
                    <div>
                      <div className="text-sm font-semibold">
                        {testimonial.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {testimonial.role}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20">
        <div className="container mx-auto px-4 max-w-5xl">
          <div className="rounded-2xl border bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white p-10 sm:p-14 text-center shadow-xl">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight mb-4">
              Stop letting inflation silently erode your cash
            </h2>
            <p className="text-slate-300 mb-8 max-w-2xl mx-auto">
              Launch your unified financial ledger, activate red-zone budget
              alerts, and get instant AI wealth intelligence in seconds.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link href="/dashboard">
                <Button
                  size="lg"
                  className="bg-white text-slate-900 hover:bg-slate-100 gap-2"
                >
                  Open Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/insights">
                <Button
                  size="lg"
                  variant="outline"
                  className="border-white/25 text-white bg-white/10 hover:bg-white/20"
                >
                  Try Inflation Lab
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

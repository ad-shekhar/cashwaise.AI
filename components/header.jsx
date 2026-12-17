import React from "react";
import Link from "next/link";
import { Show, SignInButton, UserButton } from "@clerk/nextjs";
import {
  LayoutDashboard,
  PenBox,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { ThemeToggle } from "./theme-toggle";
import { checkUser } from "@/lib/checkUser";

const Header = async ({ hasClerk = true }) => {
  if (hasClerk) {
    await checkUser();
  }

  return (
    <header className="fixed top-0 w-full bg-background/85 backdrop-blur-xl z-50 border-b border-border/80">
      <nav className="container mx-auto px-4 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-blue-600 via-indigo-600 to-emerald-500 flex items-center justify-center shadow-sm text-white font-bold text-sm">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-lg tracking-tight text-foreground">
              CashWise<span className="text-blue-600">.AI</span>
            </span>
            <Badge
              variant="secondary"
              className="hidden sm:inline-flex text-[10px] font-semibold tracking-wider uppercase px-1.5 py-0"
            >
              Wealth OS
            </Badge>
          </div>
        </Link>

        {/* Navigation Links */}
        <div className="hidden md:flex items-center gap-1">
          {hasClerk ? (
            <>
              <Show when="signed-out">
                <a
                  href="#features"
                  className="px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
                >
                  Platform
                </a>
                <a
                  href="#architecture"
                  className="px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
                >
                  How It Works
                </a>
                <a
                  href="#testimonials"
                  className="px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
                >
                  Customers
                </a>
              </Show>

              <Show when="signed-in">
                <Link
                  href="/dashboard"
                  className="px-3 py-1.5 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors flex items-center gap-1.5"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  Overview
                </Link>
                <Link
                  href="/insights"
                  className="px-3 py-1.5 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors flex items-center gap-1.5"
                >
                  <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  Inflation &amp; AI Buddy
                </Link>
              </Show>
            </>
          ) : (
            <>
              <a
                href="#features"
                className="px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                Platform
              </a>
              <a
                href="#architecture"
                className="px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                How It Works
              </a>
            </>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle />

          {hasClerk ? (
            <>
              <Show when="signed-in">
                <Link href="/dashboard" className="md:hidden">
                  <Button variant="ghost" size="icon" title="Dashboard">
                    <LayoutDashboard className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/insights" className="md:hidden">
                  <Button variant="ghost" size="icon" title="Inflation & AI Buddy">
                    <Sparkles className="h-4 w-4 text-blue-600" />
                  </Button>
                </Link>
                <Link href="/transaction/create">
                  <Button size="sm" className="gap-1.5 shadow-sm">
                    <PenBox className="h-4 w-4" />
                    <span className="hidden sm:inline">Add Transaction</span>
                  </Button>
                </Link>
                <UserButton
                  appearance={{
                    elements: {
                      avatarBox: "w-9 h-9 ring-1 ring-border",
                    },
                  }}
                />
              </Show>

              <Show when="signed-out">
                <SignInButton forceRedirectUrl="/dashboard">
                  <Button variant="outline" size="sm">
                    Sign In
                  </Button>
                </SignInButton>
                <Link href="/sign-up" className="hidden sm:inline-block">
                  <Button size="sm">Get Started</Button>
                </Link>
              </Show>
            </>
          ) : (
            <Link href="/dashboard">
              <Button size="sm">Launch Dashboard</Button>
            </Link>
          )}
        </div>
      </nav>
    </header>
  );
};

export default Header;

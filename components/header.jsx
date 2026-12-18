import React from "react";
import Link from "next/link";
import { Show, SignInButton, UserButton } from "@clerk/nextjs";
import { Plus } from "lucide-react";
import { Button } from "./ui/button";
import { ThemeToggle } from "./theme-toggle";
import { checkUser } from "@/lib/checkUser";

const Header = async ({ hasClerk = true }) => {
  if (hasClerk) {
    await checkUser();
  }

  return (
    <header className="fixed top-0 w-full bg-background/85 backdrop-blur-md z-50 border-b border-border">
      <nav className="container mx-auto max-w-6xl px-4 h-16 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="flex items-center gap-2.5 shrink-0 whitespace-nowrap"
        >
          <div className="h-7 w-7 rounded-md bg-primary text-primary-foreground flex items-center justify-center text-xs font-semibold tracking-tight">
            CW
          </div>
          <span className="font-semibold text-base tracking-tight text-foreground">
            CashWise
          </span>
        </Link>

        {/* Single-line Navigation */}
        <div className="hidden md:flex items-center gap-1 whitespace-nowrap">
          {hasClerk ? (
            <>
              <Show when="signed-out">
                <a
                  href="#features"
                  className="px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
                >
                  Features
                </a>
                <a
                  href="#how-it-works"
                  className="px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
                >
                  How it works
                </a>
                <a
                  href="#testimonials"
                  className="px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
                >
                  Customers
                </a>
                <Link
                  href="/audit"
                  className="px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
                >
                  Free audit
                </Link>
              </Show>

              <Show when="signed-in">
                <Link
                  href="/dashboard"
                  className="px-3 py-1.5 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors whitespace-nowrap"
                >
                  Overview
                </Link>
                <Link
                  href="/insights"
                  className="px-3 py-1.5 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors whitespace-nowrap"
                >
                  Insights
                </Link>
                <Link
                  href="/settings/connections"
                  className="px-3 py-1.5 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors whitespace-nowrap"
                >
                  Settings
                </Link>
              </Show>
            </>
          ) : (
            <>
              <a
                href="#features"
                className="px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
              >
                Features
              </a>
              <a
                href="#how-it-works"
                className="px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
              >
                How it works
              </a>
            </>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
          <ThemeToggle />

          {hasClerk ? (
            <>
              <Show when="signed-in">
                <Link
                  href="/dashboard"
                  className="md:hidden px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground whitespace-nowrap"
                >
                  Overview
                </Link>
                <Link
                  href="/insights"
                  className="md:hidden px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground whitespace-nowrap"
                >
                  Insights
                </Link>
                <Link href="/transaction/create">
                  <Button size="sm" className="h-8 gap-1.5 whitespace-nowrap">
                    <Plus className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Add transaction</span>
                  </Button>
                </Link>
                <UserButton
                  appearance={{
                    elements: {
                      avatarBox: "w-8 h-8 ring-1 ring-border",
                    },
                  }}
                />
              </Show>

              <Show when="signed-out">
                <SignInButton forceRedirectUrl="/dashboard">
                  <Button variant="ghost" size="sm" className="h-8 whitespace-nowrap">
                    Sign in
                  </Button>
                </SignInButton>
                <Link href="/sign-up" className="hidden sm:inline-block">
                  <Button size="sm" className="h-8 whitespace-nowrap">
                    Get started
                  </Button>
                </Link>
              </Show>
            </>
          ) : (
            <Link href="/dashboard">
              <Button size="sm" className="h-8 whitespace-nowrap">
                Open dashboard
              </Button>
            </Link>
          )}
        </div>
      </nav>
    </header>
  );
};

export default Header;

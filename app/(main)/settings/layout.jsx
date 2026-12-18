"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Link2, Lock, Users } from "lucide-react";

const SETTINGS_TABS = [
  { href: "/settings/connections", label: "Connections", icon: Link2 },
  { href: "/settings/workspaces", label: "Workspaces", icon: Users },
  { href: "/settings/privacy", label: "Privacy & Billing", icon: Lock },
];

export default function SettingsLayout({ children }) {
  const pathname = usePathname();

  return (
    <div>
      <div className="border-b bg-card/40">
        <div className="container mx-auto max-w-5xl px-4 flex items-center gap-1 overflow-x-auto">
          {SETTINGS_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`inline-flex items-center gap-1.5 px-3 py-3 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                  active
                    ? "border-foreground text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </Link>
            );
          })}
        </div>
      </div>

      {children}
    </div>
  );
}

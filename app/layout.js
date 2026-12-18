import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import Header from "@/components/header";
import { ClerkProvider } from "@clerk/nextjs";
import { Toaster } from "sonner";
import { ThemeProvider } from "@/components/theme-provider";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata = {
  title: "CashWise.AI — Personal Inflation, Wealth & Finance Intelligence",
  description:
    "Enterprise-grade personal wealth OS combining multi-account ledgers, Demat portfolio tracking, personal CPI inflation modeling, AI receipt OCR, and real-time red-zone budget alerts.",
};

export default function RootLayout({ children }) {
  const hasClerkKey = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

  const shell = (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/logo-sm.png" sizes="any" />
      </head>
      <body
        className={`${inter.variable} ${jetbrainsMono.variable} font-sans min-h-screen flex flex-col bg-background text-foreground`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          <Header hasClerk={hasClerkKey} />
          <main className="flex-1">{children}</main>
          <Toaster richColors position="top-right" />

          <footer className="border-t bg-card/50 py-10 mt-16">
            <div className="container mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground">
                  CashWise.AI
                </span>
                <span>•</span>
                <span>Personal Inflation &amp; Wealth Intelligence OS</span>
              </div>
              <div className="flex items-center gap-6 text-xs">
                <span>Bank-Grade Privacy</span>
                <span>•</span>
                <span>Zero Ads &amp; Loan Spam</span>
                <span>•</span>
                <span>Instant Red-Zone Alerts</span>
              </div>
            </div>
          </footer>
        </ThemeProvider>
      </body>
    </html>
  );

  if (!hasClerkKey) {
    return shell;
  }

  return <ClerkProvider>{shell}</ClerkProvider>;
}

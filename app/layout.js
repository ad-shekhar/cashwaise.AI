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
  title: "CashWise — See what your money is actually worth",
  description:
    "Track your accounts, see how inflation eats into your savings, and get a heads-up before you overspend. Private and ad-free.",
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

          <footer className="border-t bg-background py-10 mt-16">
            <div className="container mx-auto max-w-6xl px-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground">CashWise</span>
                <span>·</span>
                <span>Personal inflation and wealth tracking</span>
              </div>
              <div className="flex items-center gap-5">
                <span>Private by default</span>
                <span>·</span>
                <span>Zero ads or loan spam</span>
                <span>·</span>
                <span>Spending alerts</span>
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

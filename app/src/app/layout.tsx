import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = {
  title: "AI Sales Agent | Command Center",
  description: "Enterprise-grade AI-powered sales research and outreach automation",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var theme = localStorage.getItem('theme');
                  if (theme === 'light' || (!theme && window.matchMedia('(prefers-color-scheme: light)').matches)) {
                    document.documentElement.classList.add('light');
                  } else {
                    document.documentElement.classList.add('dark');
                  }
                } catch (e) {
                  document.documentElement.classList.add('dark');
                }
              })();
            `,
          }}
        />
      </head>
      <body className="antialiased">
        <ThemeProvider>
          <div className="relative min-h-screen">
            {/* Header */}
            <header className="sticky top-0 z-50 border-b border-border/40 bg-background/80 backdrop-blur-xl">
              <div className="mx-auto max-w-7xl px-6">
                <nav className="flex h-16 items-center justify-between">
                  {/* Logo */}
                  <a href="/" className="flex items-center gap-3 group">
                    {/* Logo icon */}
                    <div className="relative flex h-9 w-9 items-center justify-center">
                      <div className="absolute inset-0 rounded-lg bg-gradient-to-br from-primary/20 to-primary/5 group-hover:from-primary/30 group-hover:to-primary/10 transition-all duration-300" />
                      <div className="absolute inset-[1px] rounded-[7px] bg-background" />
                      <svg
                        viewBox="0 0 24 24"
                        className="relative h-5 w-5 text-primary"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path d="M12 2L2 7l10 5 10-5-10-5z" />
                        <path d="M2 17l10 5 10-5" />
                        <path d="M2 12l10 5 10-5" />
                      </svg>
                    </div>
                    {/* Logo text */}
                    <div className="flex flex-col">
                      <span className="text-base font-semibold tracking-tight text-foreground">
                        AI Sales Agent
                      </span>
                      <span className="text-[10px] font-medium uppercase tracking-widest text-primary/80">
                        Command Center
                      </span>
                    </div>
                  </a>

                  {/* Navigation */}
                  <div className="flex items-center gap-1">
                    <a
                      href="/"
                      className="relative flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-muted-foreground transition-all duration-200 hover:text-foreground hover:bg-accent/50"
                    >
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path d="M12 4v16m8-8H4" />
                      </svg>
                      New Run
                    </a>
                    <a
                      href="/runs"
                      className="relative flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-muted-foreground transition-all duration-200 hover:text-foreground hover:bg-accent/50"
                    >
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                      </svg>
                      Past Runs
                    </a>

                    {/* Divider */}
                    <div className="mx-2 h-6 w-px bg-border/50" />

                    {/* Theme toggle */}
                    <ThemeToggle />

                    {/* Status indicator */}
                    <div className="ml-2 flex items-center gap-2 rounded-full border border-border/50 bg-muted/30 px-3 py-1.5">
                      <span className="status-dot status-dot-success animate-pulse" />
                      <span className="text-xs font-medium text-muted-foreground">System Online</span>
                    </div>
                  </div>
                </nav>
              </div>
            </header>

            {/* Main content */}
            <main className="relative z-10 mx-auto max-w-7xl px-6 py-8">
              {children}
            </main>

            {/* Footer accent line */}
            <div className="fixed bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-primary/30 to-transparent" />
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}

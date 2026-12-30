import type { Metadata } from "next";
import "./globals.css";
import { BriefReadyProvider } from "@/context/BriefReadyContext";
import { ToastHost } from "@/components/ToastHost";

export const metadata: Metadata = {
  title: "BriefReady — AI Scope Intelligence Platform",
  description:
    "Convert client messages into clear, structured, evidence-backed project briefs with traceable source quotes, prioritized client questions, and conflict checks.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-canvas text-slate-900 antialiased">
        <BriefReadyProvider>
          {children}
          <ToastHost />
        </BriefReadyProvider>
      </body>
    </html>
  );
}

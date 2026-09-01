import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";

import { AppHeader } from "@/src/components/AppHeader";

import "./globals.css";

const nunito = Nunito({
  subsets: ["cyrillic", "latin"],
  variable: "--font-nunito",
  display: "swap",
});

export const metadata: Metadata = {
  title: "ЛогоМама — тренировка звуков",
  description: "Игровые логопедические упражнения для автоматизации звуков.",
  applicationName: "ЛогоМама",
};

export const viewport: Viewport = {
  themeColor: "#fff8ed",
  colorScheme: "light",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru" data-scroll-behavior="smooth">
      <body className={nunito.variable}>
        <div className="app-frame">
          <AppHeader />
          <div className="app-content">{children}</div>
          <footer className="app-footer">
            <span>ЛогоМама · рабочий прототип</span>
            <span>Не ставит диагноз и не заменяет работу со специалистом.</span>
          </footer>
        </div>
      </body>
    </html>
  );
}

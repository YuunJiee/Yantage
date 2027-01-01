import type { Metadata, Viewport } from "next";
import { Lora, Plus_Jakarta_Sans } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta-sans",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});

const lora = Lora({
  variable: "--font-lora",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Yantage",
  description: "Advanced Asset Intelligence",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Yantage",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Without cover, iOS reports env(safe-area-inset-bottom) as 0 in the home-screen app and the tab bar sits under the home indicator.
  viewportFit: "cover",
};

import { ClientLayout } from "@/components/ClientLayout";
import { PREF_COOKIES } from "@/lib/prefs";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const privacy = (await cookies()).get(PREF_COOKIES.privacy)?.value;
  return (
    <html lang="zh-TW" suppressHydrationWarning>
      <head>
        <link rel="manifest" href="/manifest.json" crossOrigin="use-credentials" />
      </head>
      <body
        className={`${plusJakartaSans.variable} ${lora.variable} antialiased`}
        data-chart-theme="Morandi"
      >
        <ClientLayout initialPrivacy={privacy === undefined ? undefined : privacy === "true"}>
          {children}
        </ClientLayout>
      </body>
    </html>
  );
}

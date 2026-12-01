import type { Metadata } from "next";
import "@fontsource-variable/schibsted-grotesk";
// Overskriftene. opsz gir tynnere og finere bokstaver jo større teksten er.
import "@fontsource-variable/fraunces/opsz.css";
import "./globals.css";
import { APP_NAME, TAGLINE } from "@/lib/brand";

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
  description: `${TAGLINE}. Bare for inviterte.`,
  // Tjenesten er lukket, og en side er ute av søk til den selv åpner seg med
  // OPEN_TO_SEARCH. Bare sidene som forklarer tjenesten for den som ikke er med
  // ennå, gjør det. Listen og regelen står i src/lib/search.ts.
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="nb" className="h-full antialiased">
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}

import { APP_NAME, LINKEDIN_URL, MAKERS, TAGLINE, WHAT_IT_IS, appUrl } from "@/lib/brand";

/**
 * Det samme som forsiden og «Om oss» sier til folk, i formatet søkemotorer og
 * andre roboter leser (schema.org, JSON-LD): hva tjenesten er, hvem som har
 * laget den, og hva den koster. Vises ikke på siden.
 *
 * Skriv aldri noe her som ikke også står i tekst på en åpen side: at tjenesten
 * er en nettjeneste og hvem som har laget den, står i bunnteksten
 * (src/components/public-shell.tsx), og prisen står under «Hva koster det?» på
 * «Slik virker det». Ingen løfter om plass, vekst eller antall hytter, og
 * ingenting om en hytte eller et medlem.
 */
export function ServiceFacts() {
  const facts = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: APP_NAME,
    url: appUrl(),
    description: `${TAGLINE}. I ${APP_NAME} ${WHAT_IT_IS}. Bare for inviterte.`,
    applicationCategory: "LifestyleApplication",
    operatingSystem: "Web",
    inLanguage: "nb",
    isAccessibleForFree: true,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "NOK",
      description:
        "Selve tjenesten koster ingenting i piloten. Den som låner en hytte, betaler eieren et bidrag til strøm og faste kostnader.",
    },
    creator: MAKERS.map((name) => ({ "@type": "Person", name })),
    sameAs: [LINKEDIN_URL],
  };
  return (
    <script
      type="application/ld+json"
      // «<» byttes ut, så ingenting i teksten kan avslutte script-elementet.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(facts).replace(/</g, "\\u003c") }}
    />
  );
}

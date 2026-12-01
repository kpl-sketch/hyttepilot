/**
 * Tjenestens navn og kontaktadresse settes her, og bare her.
 * Navnet er et arbeidsnavn. Bytt det ved å sette NEXT_PUBLIC_APP_NAME.
 */
export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "Hyttepilot";

/** Overskriften: ideen i ett bilde. Står på forsiden og i sidebeskrivelsen. */
export const TAGLINE = "Hyttene i vennekretsen din, samlet ett sted";

/**
 * Kjernesetningen: hva tjenesten er. Den skal stå likt på forsiden, på
 * invitasjonssiden og i e-post. Sett «Her» eller «I <navn>» foran.
 */
export const WHAT_IT_IS = "ser du når hyttene til folk du kjenner er ledige, og du kan spørre uten at det blir rart";

export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "";

/**
 * De som har laget tjenesten og står bak piloten. Navnene står åpent på «Om
 * oss» fra før. Bunnteksten og opplysningene til søkemotorer henter dem her.
 */
export const MAKERS = ["Martin Koren", "Karl Philip Lund"] as const;

/**
 * Tjenestens side på LinkedIn. Adressen følger arbeidsnavnet: bytt den her,
 * eller sett NEXT_PUBLIC_LINKEDIN_URL, når navnet byttes.
 */
export const LINKEDIN_URL =
  process.env.NEXT_PUBLIC_LINKEDIN_URL || "https://www.linkedin.com/company/hyttepilot";

/** Adressen tjenesten ligger på, uten skråstrek til slutt. */
export function appUrl(): string {
  const explicit = process.env.BETTER_AUTH_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  // Forhåndsvisninger på Vercel har sin egen adresse. Lenker i e-post skal
  // peke dit, ikke til produksjon.
  if (process.env.VERCEL_ENV === "preview") {
    const preview = process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL;
    if (preview) return `https://${preview}`;
  }
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (production) return `https://${production}`;
  return "http://localhost:3000";
}

/** E-postadressene til administratorene, hentet fra ADMIN_EMAILS. */
export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email: string): boolean {
  return adminEmails().includes(email.trim().toLowerCase());
}

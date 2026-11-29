import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { profile, user } from "../db/schema";
import { type Actor, UserError } from "../errors";
import { phoneSchema } from "./cabins";

/*
 * Brukerens egne opplysninger etter velkomstsiden. Bare brukeren selv endrer
 * dem: `actor` kommer fra innloggingen, og ingen funksjon her tar imot hvem
 * det gjelder.
 */

/**
 * Navnet til en bruker. Samme regel på velkomstsiden og på profilsiden, så
 * den ene aldri blir strengere enn den andre. Mellomrom og linjeskift inne i
 * navnet slås sammen til ett mellomrom: navnet står i e-post og i lister.
 */
export const nameSchema = z
  .string()
  .transform((value) => value.replace(/\s+/g, " ").trim())
  .pipe(
    z
      .string()
      .min(2, "Skriv navnet ditt.")
      .max(80, "Navnet kan være på høyst 80 tegn."),
  );

/**
 * Retter navnet til brukeren selv, for eksempel etter en skrivefeil på
 * velkomstsiden. Gir tilbake navnet slik det er lagret.
 *
 * Navnet ligger ett sted (`user.name`) og leses derfra hver gang det vises:
 * hos dem brukeren viser en hytte til, i forespørsler, på invitasjoner som
 * alt er sendt, og i smakebiten. Alle ser derfor det nye navnet med en gang.
 * E-post som er sendt, endres ikke. E-postadressen er det brukeren logger inn
 * med, og kan ikke endres her.
 */
export async function updateOwnName(actor: Actor, input: unknown): Promise<string> {
  const parsed = nameSchema.safeParse(typeof input === "string" ? input : "");
  if (!parsed.success) throw new UserError(parsed.error.issues[0].message);
  await db.update(user).set({ name: parsed.data }).where(eq(user.id, actor.id));
  return parsed.data;
}

/**
 * Bytter mobilnummeret til brukeren selv, med samme regel som på
 * velkomstsiden (`phoneSchema`). Gir tilbake nummeret slik det er lagret.
 *
 * Nummeret leses fra profilen hver gang en eier ser en forespørsel, så eieren
 * ser det nye nummeret også i forespørsler som er sendt fra før. Vipps-nummeret
 * for en hytte er et eget felt på hytta og endres ikke her.
 */
export async function updateOwnPhone(actor: Actor, input: unknown): Promise<string> {
  const parsed = phoneSchema.safeParse(typeof input === "string" ? input : "");
  if (!parsed.success) throw new UserError(parsed.error.issues[0].message);
  await db.update(profile).set({ phone: parsed.data }).where(eq(profile.userId, actor.id));
  return parsed.data;
}

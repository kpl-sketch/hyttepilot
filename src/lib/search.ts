import type { Metadata } from "next";

/**
 * Sidene som er åpne for søkemotorer og andre roboter (valgt av prosjekteier
 * 2026-12-01). Det er bare sidene som forklarer tjenesten for den som ikke er
 * med ennå. Ingen av dem viser noe om en hytte eller et medlem.
 *
 * Alt annet er lukket: src/app/layout.tsx setter «noindex» for hele tjenesten,
 * og en side åpner seg selv med OPEN_TO_SEARCH. En ny side er derfor ute av søk
 * til noen legger den til her. Legg aldri til innloggingen, invitasjonssiden,
 * målgruppesidene (/v1 til /v10) eller en side bak innlogging uten at
 * prosjekteier har bestemt det.
 *
 * Listen brukes av nettstedskartet (src/app/sitemap.ts). Sidene i listen må
 * selv sette `robots: OPEN_TO_SEARCH` i metadataene sine. Testen i nettleser
 * sjekker at de to stemmer overens.
 */
export const SEARCHABLE_PATHS = [
  "/",
  "/slik-virker-det",
  "/be-om-invitasjon",
  "/hytteloftet",
  "/om",
  "/personvern",
] as const;

/** Settes som `robots` i metadataene til en side som skal kunne finnes i søk. */
export const OPEN_TO_SEARCH: NonNullable<Metadata["robots"]> = { index: true, follow: true };

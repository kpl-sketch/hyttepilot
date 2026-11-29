/*
 * Grensene for smakebit som både sidene og tjenestelaget bruker (valgt av
 * prosjekteier 2026-11-29). Reglene ellers ligger i services/teasers.ts.
 * Denne filen leser ikke databasen.
 */

/**
 * Den som har bedt om å få se en hytte, regner med et nei når eieren ikke
 * har svart innen så mange dager. Siden sier det til medlemmet, og e-posten
 * sier det til eieren. Tallet er et løfte til begge: endre det aldri uten at
 * prosjekteier har bestemt det.
 */
export const TEASER_ANSWER_DAYS = 14;

/** Så mange spørsmål kan et medlem ha ute samtidig. */
export const MAX_OPEN_TEASER_REQUESTS = 3;

/** Hilsenen til eieren må si noe: så mange tegn, minst. */
export const TEASER_MESSAGE_MIN = 10;

/** Hilsenen kan være på høyst så mange tegn. */
export const TEASER_MESSAGE_MAX = 500;

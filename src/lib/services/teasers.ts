import "server-only";
import { and, asc, eq, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { appUrl } from "../brand";
import { addDays, monthName, todayInOslo } from "../dates";
import { db } from "../db";
import { profilePhotoVersion } from "../db/people";
import { cabin, cabinAccess, teaserRequest, user } from "../db/schema";
import { sendEmail } from "../email";
import { cabinSharedMail, firstName, teaserRequestMail } from "../emails";
import { type Actor, UserError } from "../errors";
import { approximatePosition, type Position } from "../position";
import {
  MAX_OPEN_TEASER_REQUESTS,
  TEASER_ANSWER_DAYS,
  TEASER_MESSAGE_MAX,
  TEASER_MESSAGE_MIN,
} from "../teaser-limits";
import { coverPhotoId, getOwnCabin, photoIds } from "./cabins";
import { listCabinPhotos, type PhotoInfo } from "./photos";

/*
 * Smakebit (valgt av prosjekteier 2026-11-29).
 *
 * En eier kan la alle som er med, se en smakebit av hytta og be om å få se
 * mer. Det gir nye medlemmer uten hytte noe å gjøre, uten at eieren mister
 * valget: eieren sier fortsatt ja eller nei til hver person.
 *
 * Reglene som gjelder her:
 *  - Av som standard. Bare eieren slår smakebiten på og av, for én hytte om
 *    gangen.
 *  - Smakebiten viser bildene, området (et grovt punkt på kartet), antall
 *    sengeplasser og eierens navn. Aldri hva hytta heter, beskrivelse, pris,
 *    regler, ledige datoer, adresse, nøyaktig posisjon, Vipps-nummer eller
 *    eierens bilde og mobilnummer.
 *  - Alle som er logget inn og har fullført velkomstsiden, ser smakebiten.
 *    Ingenting vises uten innlogging.
 *  - Smakebiten gir ikke innsyn i hytta. Innsyn følger fortsatt bare av en
 *    rad i `cabin_access`, og den lager bare eieren: her ved å svare ja.
 *  - Et medlem spør én gang per hytte, med en hilsen, og kan ha høyst tre
 *    spørsmål ute samtidig.
 *  - «Ikke nå» er stille. Medlemmet får ingen beskjed, og ser det samme som
 *    når eieren ikke har svart, til fristen er ute. Derfor teller et stille
 *    nei også som et spørsmål som er ute.
 *  - Slår eieren av smakebiten, faller spørsmål som venter, bort like stille.
 *    De som alt ser hytta, ser den som før.
 */

/** Dagen fristen går ut (ÅÅÅÅ-MM-DD). Spørsmålet venter til og med denne dagen. */
export function teaserDeadline(askedAt: Date): string {
  return addDays(todayInOslo(askedAt), TEASER_ANSWER_DAYS);
}

/** Spørsmål sendt denne dagen eller senere, er innenfor fristen. */
const firstOpenDay = () => addDays(todayInOslo(), -TEASER_ANSWER_DAYS);

/** Spørsmålet er innenfor fristen. */
const withinDeadline = () =>
  sql`(${teaserRequest.createdAt} at time zone 'Europe/Oslo')::date >= ${firstOpenDay()}::date`;

/** Medlemmet bak spørsmålet ser ikke hytta fra før. */
const askerLacksAccess = sql`not exists (
  select 1 from "cabin_access" a
  where a."cabin_id" = "teaser_request"."cabin_id" and a."user_id" = "teaser_request"."user_id"
)`;

/** Denne personen ser hytta i spørringen. */
const seesCabin = (userId: string) => sql<boolean>`exists (
  select 1 from "cabin_access" a
  where a."cabin_id" = "cabin"."id" and a."user_id" = ${userId}
)`;

/**
 * Hvor medlemmet står med en smakebit:
 * none: har ikke spurt.
 * waiting: har spurt, og fristen er ikke ute. Slik ser det også ut når eieren
 *   har valgt «Ikke nå».
 * closed: har spurt før, og det ble ikke noe. Medlemmet kan ikke spørre igjen.
 * removed: fikk ja, men eieren har siden sluttet å vise hytta. Medlemmet kan
 *   ikke spørre igjen. Eieren kan vise hytta på nytt selv.
 */
export type TeaserAsk =
  | { state: "none" }
  | { state: "waiting" | "closed" | "removed"; askedAt: Date; deadline: string };

function askState(asked: { askedAt: Date | null; approvedAt: Date | null }): TeaserAsk {
  if (!asked.askedAt) return { state: "none" };
  const state = asked.approvedAt
    ? "removed"
    : todayInOslo(asked.askedAt) >= firstOpenDay()
      ? "waiting"
      : "closed";
  return { state, askedAt: asked.askedAt, deadline: teaserDeadline(asked.askedAt) };
}

/* --------------------------------- Eieren ---------------------------------- */

/**
 * Eieren slår smakebiten på eller av for én av sine hytter.
 *
 * På krever minst ett bilde: smakebiten er bildene. Av lar spørsmål som
 * venter, falle bort uten beskjed til dem som spurte.
 */
export async function setTeaser(actor: Actor, cabinId: string, on: boolean) {
  const own = await getOwnCabin(actor, cabinId);
  if (!own) throw new UserError("Fant ikke hytta.");
  if (on) {
    const photos = await listCabinPhotos(own.id);
    if (photos.length === 0) {
      throw new UserError("Legg inn minst ett bilde først. Smakebiten viser bildene av hytta.");
    }
    await db.update(cabin).set({ teaserEnabled: true }).where(eq(cabin.id, own.id));
    return;
  }
  await db.transaction(async (tx) => {
    await tx.update(cabin).set({ teaserEnabled: false }).where(eq(cabin.id, own.id));
    await tx
      .update(teaserRequest)
      .set({ declinedAt: new Date() })
      .where(
        and(
          eq(teaserRequest.cabinId, own.id),
          isNull(teaserRequest.approvedAt),
          isNull(teaserRequest.declinedAt),
        ),
      );
  });
}

/** Spørsmålet venter på svar fra eieren: ubesvart, innenfor fristen, og smakebiten er på. */
const awaitingOwner = () =>
  and(
    isNull(teaserRequest.approvedAt),
    isNull(teaserRequest.declinedAt),
    withinDeadline(),
    eq(cabin.teaserEnabled, true),
    askerLacksAccess,
  );

/** Navnet på den som først inviterte medlemmet i spørringen, hvis invitasjonen fortsatt gjelder. */
const invitedByName = sql<string | null>`(
  select iu."name" from "invitation" i
  join "user" iu on iu."id" = i."invited_by"
  where i."email" = lower("user"."email")
    and i."accepted_at" is not null and i."revoked_at" is null
  order by i."accepted_at"
  limit 1
)`;

/** «november 2026»: måneden medlemmet ble med. */
function monthAndYear(date: Date): string {
  const iso = todayInOslo(date);
  return `${monthName(Number(iso.slice(5, 7)) - 1)} ${iso.slice(0, 4)}`;
}

/**
 * Spørsmålene eieren må ta stilling til, for alle hyttene sine. Bare eieren
 * ser dem. Med hvert følger det eieren trenger for å velge: navn, bilde,
 * hilsen, når medlemmet ble med, og hvem som inviterte medlemmet.
 */
export async function listTeaserRequests(actor: Actor) {
  const rows = await db
    .select({
      id: teaserRequest.id,
      cabinId: cabin.id,
      cabinName: cabin.name,
      userId: user.id,
      name: user.name,
      photo: profilePhotoVersion,
      message: teaserRequest.message,
      createdAt: teaserRequest.createdAt,
      joinedAt: user.createdAt,
      invitedBy: invitedByName,
    })
    .from(teaserRequest)
    .innerJoin(cabin, eq(cabin.id, teaserRequest.cabinId))
    .innerJoin(user, eq(user.id, teaserRequest.userId))
    .where(and(eq(cabin.ownerId, actor.id), awaitingOwner()))
    .orderBy(asc(teaserRequest.createdAt));
  return rows.map(({ joinedAt, ...row }) => ({
    ...row,
    memberSince: monthAndYear(joinedAt),
    deadline: teaserDeadline(row.createdAt),
  }));
}

/** Spørsmålet, men bare hvis brukeren eier hytta og spørsmålet fortsatt venter. */
async function ownWaitingRequest(actor: Actor, requestId: unknown) {
  const missing = "Fant ikke spørsmålet. Det kan være besvart, eller fristen kan være ute.";
  if (!z.uuid().safeParse(requestId).success) throw new UserError(missing);
  const [row] = await db
    .select({
      id: teaserRequest.id,
      cabinId: cabin.id,
      cabinName: cabin.name,
      cabinArea: cabin.area,
      userId: user.id,
      name: user.name,
      email: user.email,
    })
    .from(teaserRequest)
    .innerJoin(cabin, eq(cabin.id, teaserRequest.cabinId))
    .innerJoin(user, eq(user.id, teaserRequest.userId))
    .where(
      and(eq(teaserRequest.id, requestId as string), eq(cabin.ownerId, actor.id), awaitingOwner()),
    )
    .limit(1);
  if (!row) throw new UserError(missing);
  return row;
}

/**
 * Eieren sier ja. Da ser medlemmet hele hytta og kan spørre om å låne den,
 * akkurat som andre eieren har vist hytta til. Medlemmet får e-post.
 */
export async function showCabinToAsker(actor: Actor, requestId: unknown) {
  const request = await ownWaitingRequest(actor, requestId);
  await db.transaction(async (tx) => {
    await tx
      .insert(cabinAccess)
      .values({ cabinId: request.cabinId, userId: request.userId })
      .onConflictDoNothing();
    await tx
      .update(teaserRequest)
      .set({ approvedAt: new Date() })
      .where(eq(teaserRequest.id, request.id));
  });
  const emailAccepted = await sendEmail(
    cabinSharedMail(request.email, actor.name, {
      cabinName: request.cabinName,
      cabinArea: request.cabinArea,
      message: "",
      link: `${appUrl()}/hytter/${request.cabinId}`,
    }),
  );
  return { name: request.name, cabinId: request.cabinId, emailAccepted };
}

/** Eieren velger «Ikke nå». Medlemmet får ingen beskjed og ser ingenting nytt. */
export async function answerNotNow(actor: Actor, requestId: unknown) {
  const request = await ownWaitingRequest(actor, requestId);
  await db
    .update(teaserRequest)
    .set({ declinedAt: new Date() })
    .where(eq(teaserRequest.id, request.id));
  return { name: request.name, cabinId: request.cabinId };
}

/* -------------------------------- Medlemmet -------------------------------- */

/**
 * Smakebitene brukeren kan se: hytter der eieren har slått på smakebit, som
 * brukeren verken eier eller ser fra før. Bare feltene smakebiten viser.
 */
export async function listTeasers(actor: Actor) {
  const rows = await db
    .select({
      id: cabin.id,
      area: cabin.area,
      beds: cabin.beds,
      coverPhotoId,
      // De samme bildene som smakebitsiden viser, så man kan bla i kortet.
      photoIds,
      ownerName: user.name,
      askedAt: teaserRequest.createdAt,
      approvedAt: teaserRequest.approvedAt,
    })
    .from(cabin)
    .innerJoin(user, eq(user.id, cabin.ownerId))
    .leftJoin(
      teaserRequest,
      and(eq(teaserRequest.cabinId, cabin.id), eq(teaserRequest.userId, actor.id)),
    )
    .where(
      and(
        eq(cabin.teaserEnabled, true),
        ne(cabin.ownerId, actor.id),
        sql`not ${seesCabin(actor.id)}`,
      ),
    )
    .orderBy(asc(cabin.area), asc(cabin.createdAt));
  return rows.map(({ askedAt, approvedAt, ...row }) => ({
    ...row,
    ask: askState({ askedAt, approvedAt }),
  }));
}

/** Det smakebiten viser. Ingen andre felt fra hytta forlater denne filen. */
export type Teaser = {
  cabin: { id: string; area: string; beds: number; ownerId: string; ownerName: string };
  areaPosition: Position | null;
  photos: PhotoInfo[];
};

/**
 * has-access: brukeren ser allerede hele hytta, og skal dit.
 * owner: brukeren eier hytta og ser smakebiten slik andre ser den, også når
 *   den er av. Det gir ikke mer innsyn: eieren ser alt om hytta fra før.
 * member: brukeren ser smakebiten og kan be om å få se mer.
 */
export type TeaserView =
  | { view: "has-access"; cabinId: string }
  | ({ view: "owner"; enabled: boolean } & Teaser)
  | ({ view: "member"; ask: TeaserAsk; openRequests: number } & Teaser);

/**
 * Smakebiten av én hytte, eller null når brukeren ikke får se den: hytta
 * finnes ikke, eller smakebiten er av.
 */
export async function getTeaser(actor: Actor, cabinId: string): Promise<TeaserView | null> {
  if (!z.uuid().safeParse(cabinId).success) return null;
  const [row] = await db
    .select({
      id: cabin.id,
      area: cabin.area,
      beds: cabin.beds,
      ownerId: cabin.ownerId,
      ownerName: user.name,
      enabled: cabin.teaserEnabled,
      latitude: cabin.latitude,
      longitude: cabin.longitude,
      hasAccess: seesCabin(actor.id),
    })
    .from(cabin)
    .innerJoin(user, eq(user.id, cabin.ownerId))
    .where(eq(cabin.id, cabinId))
    .limit(1);
  if (!row) return null;
  const isOwner = row.ownerId === actor.id;
  if (!isOwner && row.hasAccess) return { view: "has-access", cabinId: row.id };
  if (!isOwner && !row.enabled) return null;

  const teaser: Teaser = {
    cabin: {
      id: row.id,
      area: row.area,
      beds: row.beds,
      ownerId: row.ownerId,
      ownerName: row.ownerName,
    },
    // Den nøyaktige posisjonen forlater aldri tjenestelaget her heller.
    areaPosition: approximatePosition(row),
    photos: await listCabinPhotos(row.id),
  };
  if (isOwner) return { view: "owner", enabled: row.enabled, ...teaser };

  const [asked] = await db
    .select({ askedAt: teaserRequest.createdAt, approvedAt: teaserRequest.approvedAt })
    .from(teaserRequest)
    .where(and(eq(teaserRequest.cabinId, row.id), eq(teaserRequest.userId, actor.id)))
    .limit(1);
  return {
    view: "member",
    ask: askState(asked ?? { askedAt: null, approvedAt: null }),
    openRequests: await openRequestCount(db, actor.id),
    ...teaser,
  };
}

type Reader = Pick<typeof db, "select">;

/**
 * Hvor mange spørsmål medlemmet har ute, slik medlemmet selv ser det: spurt,
 * ikke fått ja, og innenfor fristen. Et stille «Ikke nå» teller med, ellers
 * kunne medlemmet lese svaret ut av at en plass ble ledig. Spørsmål til
 * hytter der smakebiten er slått av, teller ikke: de er borte fra siden.
 */
async function openRequestCount(reader: Reader, userId: string): Promise<number> {
  const [row] = await reader
    .select({ count: sql<number>`count(*)::int` })
    .from(teaserRequest)
    .innerJoin(cabin, eq(cabin.id, teaserRequest.cabinId))
    .where(
      and(
        eq(teaserRequest.userId, userId),
        isNull(teaserRequest.approvedAt),
        withinDeadline(),
        eq(cabin.teaserEnabled, true),
        askerLacksAccess,
      ),
    );
  return row.count;
}

/**
 * Hilsenen slik den lagres: linjeskift beholdes, andre styretegn blir
 * mellomrom. Den vises bare som ren tekst.
 */
function parseGreeting(raw: unknown, ownerFirstName: string): string {
  const text = (typeof raw === "string" ? raw : "")
    .replace(/\r\n?/g, "\n")
    .replace(/[^\P{Cc}\n]/gu, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (text.length < TEASER_MESSAGE_MIN) {
    throw new UserError(
      `Skriv en hilsen til ${ownerFirstName}: hvem du er, og hvordan dere kjenner hverandre.`,
    );
  }
  if (text.length > TEASER_MESSAGE_MAX) {
    throw new UserError(`Hilsenen kan være på høyst ${TEASER_MESSAGE_MAX} tegn.`);
  }
  return text;
}

/** I e-posten til eieren byttes lenker ut, så hilsenen ikke kan lokke eieren til et annet sted. */
function withoutLinks(text: string): string {
  return text.replace(/\b(?:https?:\/\/|www\.)\S+/gi, "[lenke]");
}

/**
 * Medlemmet ber eieren om å få se hytta bak en smakebit. Eieren får e-post
 * med hilsenen og svarer under Forespørsler.
 */
export async function askToSee(actor: Actor, cabinId: string, rawMessage: unknown) {
  const teaser = await getTeaser(actor, cabinId);
  if (!teaser || teaser.view === "owner") throw new UserError("Fant ikke hytta.");
  if (teaser.view === "has-access") throw new UserError("Du ser allerede denne hytta.");
  const { ownerId, ownerName } = teaser.cabin;
  const message = parseGreeting(rawMessage, firstName(ownerName));
  const alreadyAsked = "Du har allerede spurt om denne hytta.";
  if (teaser.ask.state !== "none") throw new UserError(alreadyAsked);

  const created = await db.transaction(async (tx) => {
    // Ett spørsmål om gangen per medlem, så to samtidige ikke kommer forbi taket.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`smakebit:${actor.id}`}))`);
    if ((await openRequestCount(tx, actor.id)) >= MAX_OPEN_TEASER_REQUESTS) {
      throw new UserError(
        `Du har ${MAX_OPEN_TEASER_REQUESTS} spørsmål ute. Du kan spørre om en hytte til når du har fått svar, eller når fristen på ${TEASER_ANSWER_DAYS} dager er ute.`,
      );
    }
    const [row] = await tx
      .insert(teaserRequest)
      .values({ cabinId: teaser.cabin.id, userId: actor.id, message })
      .onConflictDoNothing()
      .returning({ id: teaserRequest.id, createdAt: teaserRequest.createdAt });
    return row ?? null;
  });
  if (!created) throw new UserError(alreadyAsked);

  // Det eieren får vite om den som spør. Hyttas navn går bare til eieren.
  const [[owner], [asker]] = await Promise.all([
    db
      .select({ email: user.email, cabinName: cabin.name })
      .from(cabin)
      .innerJoin(user, eq(user.id, cabin.ownerId))
      .where(and(eq(cabin.id, teaser.cabin.id), eq(cabin.ownerId, ownerId)))
      .limit(1),
    db
      .select({ joinedAt: user.createdAt, invitedBy: invitedByName })
      .from(user)
      .where(eq(user.id, actor.id))
      .limit(1),
  ]);
  const emailAccepted = owner
    ? await sendEmail(
        teaserRequestMail(owner.email, {
          requesterName: actor.name,
          cabinName: owner.cabinName,
          message: withoutLinks(message),
          memberSince: monthAndYear(asker?.joinedAt ?? new Date()),
          invitedBy: asker?.invitedBy ?? null,
          deadline: teaserDeadline(created.createdAt),
          link: `${appUrl()}/foresporsler#vil-se`,
        }),
      )
    : false;
  return { ownerName, deadline: teaserDeadline(created.createdAt), emailAccepted };
}

/* ------------------------------ Administrasjon ------------------------------ */

export type TeaserMetrics = {
  /** Hytter der smakebiten er på. */
  cabinsOn: number;
  /** Spørsmål om å få se en hytte, i alt. */
  asked: number;
  /** Spørsmål eieren har sagt ja til. */
  shown: number;
  /** Av dem som fikk ja: hvor mange som siden har spurt om å låne hytta. */
  askedToBorrow: number;
};

/**
 * Tallene for smakebit: bare antall, aldri navn, hytter eller hilsener.
 * Bare for administratorer.
 */
export async function getTeaserMetrics(actor: Actor): Promise<TeaserMetrics> {
  if (!actor.isAdmin) throw new UserError("Bare administratorer har tilgang.");
  const result = await db.execute<{
    cabins_on: number;
    asked: number;
    shown: number;
    asked_to_borrow: number;
  }>(sql`
    select
      (select count(*)::int from "cabin" where "teaser_enabled") as cabins_on,
      (select count(*)::int from "teaser_request") as asked,
      (select count(*)::int from "teaser_request" where "approved_at" is not null) as shown,
      (select count(*)::int from "teaser_request" r
        where r."approved_at" is not null and exists (
          select 1 from "booking" b
          where b."cabin_id" = r."cabin_id" and b."borrower_id" = r."user_id"
            and b."created_at" >= r."approved_at"
        )) as asked_to_borrow`);
  const row = result.rows[0];
  return {
    cabinsOn: row.cabins_on,
    asked: row.asked,
    shown: row.shown,
    askedToBorrow: row.asked_to_borrow,
  };
}

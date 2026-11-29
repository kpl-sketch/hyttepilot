import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AreaMap } from "@/components/area-map";
import { Avatar } from "@/components/avatar";
import { PhotoGallery } from "@/components/photo-gallery";
import { ButtonLink, Field, PageTitle, Panel, Textarea } from "@/components/ui";
import { formatDate, todayInOslo } from "@/lib/dates";
import { firstName } from "@/lib/emails";
import { getTeaser } from "@/lib/services/teasers";
import { requireViewer } from "@/lib/session";
import {
  MAX_OPEN_TEASER_REQUESTS,
  TEASER_ANSWER_DAYS,
  TEASER_MESSAGE_MAX,
  TEASER_MESSAGE_MIN,
} from "@/lib/teaser-limits";
import { askToSeeAction } from "../../actions";

export const metadata: Metadata = { title: "Smakebit" };

function beds(count: number): string {
  return count === 1 ? "1 sengeplass" : `${count} sengeplasser`;
}

/**
 * Smakebiten av en hytte: bildene, området, sengeplassene og hvem som eier
 * den. Herfra ber medlemmet eieren om å få se mer. Alt som vises, kommer fra
 * getTeaser, som ikke gir fra seg hva hytta heter, pris, datoer eller adresse.
 */
export default async function TeaserPage({
  params,
  searchParams,
}: PageProps<"/smakebit/[id]">) {
  const viewer = await requireViewer();
  const [{ id }, { sendt }] = await Promise.all([params, searchParams]);
  const teaser = await getTeaser(viewer, id);
  if (!teaser) notFound();
  // Den som alt ser hele hytta, skal dit.
  if (teaser.view === "has-access") redirect(`/hytter/${teaser.cabinId}`);

  const { cabin, areaPosition, photos } = teaser;
  const owner = firstName(cabin.ownerName);
  const isOwner = teaser.view === "owner";

  return (
    <>
      {isOwner && (
        <section
          aria-labelledby="forhandsvisning"
          className="mb-10 rounded-2xl border-2 border-dashed border-pine bg-fjord-soft p-5"
        >
          <h2 id="forhandsvisning" className="text-lg font-bold">
            Forhåndsvisning: slik ser andre smakebiten
          </h2>
          <p className="mt-1 max-w-[60ch] text-sm">
            {teaser.enabled
              ? "Alle som er med, ser denne siden. Hva hytta heter, pris, ledige datoer og adresse vises ikke her."
              : "Smakebiten er av, så ingen andre ser denne siden nå. Slår du den på, ser alle som er med, det som står her."}
          </p>
          <p className="mt-3 text-sm">
            <Link href={`/mine-hytter/${cabin.id}#smakebit`} className="underline">
              Tilbake til hytta
            </Link>
          </p>
        </section>
      )}

      {!isOwner && (
        <p className="mb-4">
          <Link href="/krets" className="underline">
            Tilbake til hyttekretsen
          </Link>
        </p>
      )}
      <p className="mb-3">
        <span className="inline-block rounded-full bg-fjord-soft px-3 py-0.5 text-sm font-bold text-pine">
          Smakebit
        </span>
      </p>
      <PageTitle
        title={cabin.area}
        lead={
          <span className="flex items-center gap-3">
            {/* Smakebiten viser navnet til eieren, aldri bildet. */}
            <Avatar name={cabin.ownerName} src={null} />
            <span>
              Hytta til {cabin.ownerName}. {beds(cabin.beds)}.
            </span>
          </span>
        }
      />

      <PhotoGallery photos={photos} cabinName={`Hytta i ${cabin.area}`} />

      <section aria-labelledby="omradet" className="mb-10">
        <h2 id="omradet" className="text-2xl">
          Området
        </h2>
        {areaPosition && <AreaMap position={areaPosition} area={cabin.area} />}
        <p className="mt-2 max-w-[60ch] text-sm text-muted">
          {areaPosition
            ? "Kartet viser området, ikke selve hytta."
            : `Hytta ligger i ${cabin.area}.`}
        </p>
      </section>

      <Panel className="mb-8 max-w-3xl">
        <h2 className="text-2xl">Dette er en smakebit</h2>
        <h3 className="mt-3 font-bold">Nå ser du</h3>
        <p className="max-w-[60ch]">Bildene, området, sengeplassene og hvem som eier hytta.</p>
        <h3 className="mt-3 font-bold">Når {owner} har sagt ja, ser du</h3>
        <p className="max-w-[60ch]">
          Hva hytta heter, beskrivelsen, prisen og ledige datoer. Da kan du også spørre om å
          låne den.
        </p>
        <p className="mt-3 max-w-[60ch] text-sm text-muted">
          Adressen får du når et opphold er betalt.
        </p>
      </Panel>

      {isOwner ? (
        <Panel className="max-w-3xl">
          <h2 className="text-2xl">Vil du se mer?</h2>
          <p className="mt-2 max-w-[60ch]">
            Her skriver andre en hilsen til deg og ber om å få se hytta. Du får e-post og
            svarer under Forespørsler.
          </p>
        </Panel>
      ) : teaser.ask.state === "waiting" ? (
        <Panel className="max-w-3xl border-2 border-pine">
          {sendt && (
            <p role="status" className="mb-4 rounded-xl bg-window p-4 font-semibold">
              Sendt til {cabin.ownerName}.
            </p>
          )}
          <h2 className="text-2xl">Du har spurt {owner}</h2>
          <p className="mt-3 max-w-[60ch]">
            Du får e-post hvis {owner} viser deg hytta. Da ligger den under «Hytter du kan
            låne».
          </p>
          <p className="mt-2 max-w-[60ch]">
            Har du ikke hørt noe innen {formatDate(teaser.ask.deadline)}, ble det ikke noe
            denne gangen.
          </p>
          <ButtonLink href="/krets" variant="secondary" className="mt-4">
            Tilbake til hyttekretsen
          </ButtonLink>
        </Panel>
      ) : teaser.ask.state === "closed" || teaser.ask.state === "removed" ? (
        <Panel className="max-w-3xl">
          <h2 className="text-2xl">Du har spurt om denne hytta før</h2>
          <p className="mt-2 max-w-[60ch]">
            {teaser.ask.state === "removed"
              ? `${owner} har vist deg hytta før, og viser den ikke til deg nå.`
              : `Du spurte ${formatDate(todayInOslo(teaser.ask.askedAt))}. Det ble ikke noe denne gangen.`}
          </p>
          <ButtonLink href="/krets" variant="secondary" className="mt-4">
            Tilbake til hyttekretsen
          </ButtonLink>
        </Panel>
      ) : teaser.openRequests >= MAX_OPEN_TEASER_REQUESTS ? (
        <Panel className="max-w-3xl">
          <h2 className="text-2xl">Vil du se mer?</h2>
          <p className="mt-2 max-w-[60ch]">
            Du har {MAX_OPEN_TEASER_REQUESTS} spørsmål ute. Du kan spørre om denne hytta når
            du har fått svar på ett av dem, eller når fristen på {TEASER_ANSWER_DAYS} dager er
            ute.
          </p>
        </Panel>
      ) : (
        <Panel className="max-w-3xl border-2 border-pine">
          <h2 className="text-2xl">Vil du se mer?</h2>
          <ActionForm action={askToSeeAction} className="mt-3">
            <input type="hidden" name="cabinId" value={cabin.id} />
            <Field
              label={`Hilsen til ${owner}`}
              hint={`Si hvem du er, og hvordan dere kjenner hverandre. ${owner} ser navnet og bildet ditt, når du ble med, og hvem som inviterte deg.`}
              className="max-w-[60ch]"
            >
              <Textarea
                name="message"
                rows={5}
                required
                minLength={TEASER_MESSAGE_MIN}
                maxLength={TEASER_MESSAGE_MAX}
              />
            </Field>
            <SubmitButton className="mt-4">Be om å få se hytta</SubmitButton>
          </ActionForm>
          <p className="mt-4 max-w-[60ch] text-sm text-muted">
            {owner} svarer ja eller nei. Har du ikke hørt noe innen {TEASER_ANSWER_DAYS}{" "}
            dager, ble det ikke noe denne gangen. Du kan ha {MAX_OPEN_TEASER_REQUESTS} slike
            spørsmål ute samtidig.
          </p>
        </Panel>
      )}
    </>
  );
}

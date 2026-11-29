"use client";

import Link from "next/link";
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { CabinThumb, photoSrc } from "./cabin-photo";

/*
 * Bilder man blar gjennom ved å sveipe, slik man gjør i andre tjenester.
 *
 * Bildene ligger ved siden av hverandre i en rad som nettleseren selv ruller
 * (scroll-snap). Da følger bildet fingeren, og ett sveip gir ett bilde. Med
 * mus brukes pilene som kommer fram over bildet, og med tastatur piltastene
 * når raden har fokus.
 *
 * Bare det første bildet hentes med siden. De neste hentes når raden kommer
 * til syne og etter hvert som man blar, så en liste med mange hytter ikke
 * henter alle bildene på en gang.
 */

/**
 * Hvilket bilde som vises, hvilke som skal hentes, og hvordan man blar.
 * `ahead` er hvor mange bilder som hentes foran det som vises.
 */
export function useSwiper(count: number, ahead: number) {
  const row = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState(0);
  const [moved, setMoved] = useState(false);
  const [wanted, setWanted] = useState<ReadonlySet<number>>(() => new Set([0]));
  const index = Math.min(position, Math.max(count - 1, 0));

  const want = useCallback(
    (around: number) => {
      setWanted((before) => {
        const add: number[] = [];
        for (let i = around - 1; i <= around + ahead; i++) {
          if (i >= 0 && i < count && !before.has(i)) add.push(i);
        }
        return add.length === 0 ? before : new Set([...before, ...add]);
      });
    },
    [count, ahead],
  );

  // Når raden kommer til syne, hentes de neste bildene, så det første sveipet
  // ikke viser en tom flate.
  useEffect(() => {
    const element = row.current;
    if (!element || count < 2) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          want(0);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [count, want]);

  const goTo = useCallback(
    (target: number) => {
      const element = row.current;
      if (!element) return;
      const to = Math.min(count - 1, Math.max(0, target));
      want(to);
      const left = to * element.clientWidth;
      // Et hopp over flere bilder skjer med en gang. Ellers ruller raden
      // forbi bildene imellom, og de hentes uten at noen ser dem.
      const far = Math.abs(left - element.scrollLeft) > element.clientWidth * 1.5;
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      element.scrollTo({ left, behavior: far || calm ? "auto" : "smooth" });
    },
    [count, want],
  );

  const onScroll = () => {
    const element = row.current;
    if (!element || element.clientWidth === 0) return;
    const now = Math.min(
      count - 1,
      Math.max(0, Math.round(element.scrollLeft / element.clientWidth)),
    );
    if (now === index) return;
    setPosition(now);
    setMoved(true);
    want(now);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    goTo(index + (event.key === "ArrowRight" ? 1 : -1));
  };

  return { row, index, moved, wanted, goTo, onScroll, onKeyDown };
}

/** Én plass i raden. Ett sveip stopper alltid på neste bilde. */
export const SWIPE_SLIDE = "block h-full w-full shrink-0 snap-start snap-always";

/**
 * Rammen med raden av bilder, pilene, prikkene og fokusrammen.
 *
 * Raden er ett punkt bredere enn rammen på hver side, og rammen klipper det
 * bort. Uten det kan en stripe av nabobildet synes i kanten når bredden ikke
 * går opp i hele punkter. Fokusrammen ligger derfor i et eget lag oppå, ikke
 * på selve raden.
 */
export function SwipeFrame({
  swiper,
  count,
  label,
  frame,
  shape = "rounded-2xl",
  surface = "bg-paper",
  inside = false,
  dots = false,
  children,
}: {
  swiper: ReturnType<typeof useSwiper>;
  count: number;
  /** Det skjermleseren sier om raden, for eksempel «Fjellro, bilder». */
  label: string;
  /** Størrelsen på rammen, for eksempel `aspect-[4/3] w-full`. */
  frame: string;
  /** Hjørnene, og kantlinjen hvis rammen har en. */
  shape?: string;
  /** Flaten bak bildene, som synes til de er hentet. */
  surface?: string;
  /** Fokusrammen ligger innenfor bildet. Brukes der kortet rundt klipper kantene sine. */
  inside?: boolean;
  dots?: boolean;
  /** Plassene i raden, hver med klassen SWIPE_SLIDE. */
  children: ReactNode;
}) {
  const { row, index, moved, goTo, onScroll, onKeyDown } = swiper;
  return (
    <div className={`group/photos relative ${frame}`}>
      <div className={`absolute inset-0 overflow-hidden ${shape} ${surface}`}>
        <div
          ref={row}
          role="group"
          aria-label={label}
          tabIndex={0}
          onScroll={onScroll}
          onKeyDown={onKeyDown}
          // Rullefeltet er skjult: prikkene, pilene og de små bildene viser hvor man er.
          // Utropstegnet må til, fordi regelen for fokus i globals.css ellers går foran.
          className="absolute -inset-x-px inset-y-0 flex snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] focus-visible:outline-none! [&::-webkit-scrollbar]:hidden"
        >
          {children}
        </div>
      </div>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute hidden border-barn group-has-[:focus-visible]/photos:block ${
          inside ? "inset-0 border-4" : "-inset-1 rounded-[1.25rem] border-2"
        }`}
      />
      <SwipeArrows index={index} count={count} goTo={goTo} />
      {dots && <SwipeDots index={index} count={count} />}
      {/* Sier hvilket bilde som vises til den som bruker skjermleser, når man har bladd. */}
      <span className="sr-only" aria-live="polite">
        {moved ? `Bilde ${index + 1} av ${count}` : ""}
      </span>
    </div>
  );
}

/**
 * Pilene for den som bruker mus. De vises når pekeren er over bildene, og
 * ikke på berøringsskjerm, der man sveiper. Med tastatur brukes piltastene
 * på selve raden, så pilene står ikke i tabulatorrekkefølgen.
 */
function SwipeArrows({
  index,
  count,
  goTo,
}: {
  index: number;
  count: number;
  goTo: (target: number) => void;
}) {
  const button =
    "absolute top-1/2 hidden size-10 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-surface/90 text-ink opacity-0 shadow-card transition-opacity group-hover/photos:opacity-100 hover:bg-surface pointer-fine:grid";
  const icon = "size-4 fill-none stroke-current stroke-[2.5]";
  return (
    <>
      {index > 0 && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Forrige bilde"
          onClick={() => goTo(index - 1)}
          className={`${button} left-3`}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true" className={icon}>
            <path d="M10 3 5 8l5 5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
      {index < count - 1 && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Neste bilde"
          onClick={() => goTo(index + 1)}
          className={`${button} right-3`}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true" className={icon}>
            <path d="m6 3 5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
    </>
  );
}

/** Så mange prikker vises på det meste. Er det flere bilder, følger prikkene med. */
const MAX_DOTS = 5;

/** Prikkene nederst på bildet: én per bilde, og den store er bildet som vises. */
function SwipeDots({ index, count }: { index: number; count: number }) {
  const shown = Math.min(count, MAX_DOTS);
  const first = Math.min(Math.max(index - 2, 0), count - shown);
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center"
    >
      <span className="flex items-center gap-1.5 rounded-full bg-ink/50 px-2 py-1.5">
        {Array.from({ length: shown }, (_, place) => {
          const i = first + place;
          // En liten prikk i kanten sier at det er flere bilder den veien.
          const more = (place === 0 && i > 0) || (place === shown - 1 && i < count - 1);
          return (
            <span
              key={i}
              className={`rounded-full bg-surface ${
                i === index ? "size-2" : more ? "size-1 opacity-70" : "size-1.5 opacity-70"
              }`}
            />
          );
        })}
      </span>
    </span>
  );
}

/**
 * Bildene øverst i et hyttekort. Har hytta flere bilder, blar man gjennom dem
 * i kortet uten å åpne hytta. Et trykk på bildet åpner hytta, slik et trykk
 * på teksten under gjør.
 *
 * Kortet rundt må ha klassen `group`, og lenken med navnet står ved siden av.
 * Lenkene rundt bildene er skjult for skjermleser og tastatur, så kortet har
 * én lenke å lese opp og én å stoppe på.
 */
export function CardPhotos({
  href,
  photoIds,
  label,
  feature = false,
}: {
  href: string;
  /** Alle bildene til hytta, forsidebildet først. */
  photoIds: string[];
  /** Det skjermleseren sier om raden, for eksempel «Fjellro, bilder». */
  label: string;
  /** Ett stort kort når en hytte står alene, se CabinThumb. */
  feature?: boolean;
}) {
  const count = photoIds.length;
  const swiper = useSwiper(count, 2);

  if (count < 2) {
    return (
      <Link href={href} tabIndex={-1} aria-hidden="true" className="block">
        <CabinThumb photoId={photoIds[0] ?? null} card={!feature} feature={feature} />
      </Link>
    );
  }

  return (
    <SwipeFrame
      swiper={swiper}
      count={count}
      label={label}
      frame={`w-full ${feature ? "aspect-[4/3] lg:aspect-[3/2] lg:min-h-[26rem]" : "aspect-[4/3]"}`}
      // Det store kortet runder og klipper kantene selv.
      shape={feature ? "" : "rounded-2xl"}
      inside={feature}
      dots
    >
      {photoIds.map((id, i) => (
        <Link
          key={id}
          href={href}
          prefetch={false}
          tabIndex={-1}
          aria-hidden="true"
          className={`${SWIPE_SLIDE} transition-opacity group-hover:opacity-90`}
        >
          {swiper.wanted.has(i) && (
            // Bildene ligger bak innlogging og er allerede forminsket, se CabinThumb.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photoSrc(id, !feature)}
              alt=""
              loading={i === 0 && !feature ? "lazy" : undefined}
              decoding="async"
              className="block h-full w-full object-cover"
            />
          )}
        </Link>
      ))}
    </SwipeFrame>
  );
}

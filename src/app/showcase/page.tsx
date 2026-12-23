import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import AnimatedCounter from "../../components/AnimatedCounter";
import ShowcaseScrollStory from "../../components/Showcase/ShowcaseScrollStory";
import { buildScenarioUrl } from "../../lib/client-requests";
import { resolveScenario } from "../../lib/scenario";
import { loadShowcasePayload, modeName } from "../../lib/showcase";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Phuket Dashboard",
  description:
    "A guide to the Phuket war room: what the map shows, how missing data is marked, and three practice drills you can open.",
  alternates: {
    canonical: "/showcase",
  },
  openGraph: {
    title: "Phuket Dashboard: showcase",
    description:
      "What the Phuket war room shows, and three practice drills you can open.",
    url: "/showcase",
  },
  twitter: {
    title: "Phuket Dashboard",
    description:
      "What the Phuket war room shows, and three practice drills you can open.",
  },
};

interface HomePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  if (!process.env.NEXT_OUTPUT) {
    const params = await searchParams;
    const requestedScenario =
      typeof params.scenario === "string" ? resolveScenario(params.scenario) : null;

    if (requestedScenario) {
      redirect(
        requestedScenario === "live"
          ? "/"
          : buildScenarioUrl("/", requestedScenario),
      );
    }
  }

  const showcase = await loadShowcasePayload();
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Phuket Dashboard",
    applicationCategory: "GovernmentApplication",
    operatingSystem: "Web",
    description: showcase.hero.summary,
    url: "/",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    featureList: [
      "Live operations war room",
      "Three practice drills with modelled numbers",
      "Sea, weather, flight, bus and road readings on one map",
      "Missing readings marked as missing",
    ],
  };

  return (
    <>
      <main
        id="main-content"
        tabIndex={-1}
        className="min-h-screen bg-[var(--bg)] text-[var(--ink)]"
      >
        <header className="border-b border-[var(--line)] bg-[var(--panel)]">
          <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-5 py-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-4">
              <div>
                <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
                  Phuket Dashboard
                </div>
                <div className="mt-0.5 text-[13px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                  Showcase
                </div>
              </div>
              <div className="hidden text-[11px] font-medium text-[var(--dim)] [font-family:var(--font-mono)] sm:block">
                v7.0
              </div>
            </div>
            <nav
              aria-label="Showcase navigation"
              className="hidden items-center gap-5 text-[13px] text-[var(--muted)] md:flex"
            >
              <Link href="#story" className="inline-flex min-h-[32px] items-center hover:text-[var(--ink)]">
                Four corridors
              </Link>
              <Link href="#scenarios" className="inline-flex min-h-[32px] items-center hover:text-[var(--ink)]">
                Drills
              </Link>
              <Link href="#reliability" className="inline-flex min-h-[32px] items-center hover:text-[var(--ink)]">
                Missing data
              </Link>
              <Link
                href={showcase.routes.warRoom}
                className="inline-flex min-h-[32px] items-center border border-[var(--cool)] bg-[var(--cool)] px-3 text-[13px] font-bold text-white transition-colors hover:bg-transparent hover:text-[var(--cool)]"
              >
                Open the war room
              </Link>
            </nav>
          </div>
        </header>

        <section className="relative">
          <div className="mx-auto grid w-full max-w-7xl gap-8 px-5 py-8 sm:px-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:px-8 lg:py-12">
            <section aria-labelledby="hero-title" className="max-w-3xl">
              <h1
                id="hero-title"
                className="max-w-[18ch] text-[28px] font-semibold leading-[1.05] tracking-[-0.02em] text-[var(--ink)] sm:text-[40px]"
              >
                Policy without product is theater.
              </h1>
              <p className="mt-3 max-w-[62ch] text-[16px] leading-7 text-[var(--muted)]">
                {showcase.hero.summary}
              </p>
              <p className="mt-3 max-w-[62ch] text-[13px] text-[var(--muted)]">
                {showcase.hero.title}
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href={showcase.routes.warRoom}
                  className="inline-flex min-h-[44px] items-center border border-[var(--cool)] bg-[var(--cool)] px-5 text-[13px] font-bold text-white transition-colors hover:bg-transparent hover:text-[var(--cool)]"
                >
                  Open the live war room
                </Link>
                <Link
                  href="#story"
                  className="inline-flex min-h-[44px] items-center border border-[var(--line-bright)] px-5 text-[13px] font-bold text-[var(--ink)] transition-colors hover:border-[var(--ink)]"
                >
                  See the four corridors
                </Link>
              </div>
            </section>

            <aside
              aria-label="Showcase metrics"
              className="grid gap-3 self-end sm:grid-cols-2"
            >
              {showcase.hero.metrics.map((metric) => (
                <div
                  key={metric.id}
                  className="dashboard-panel px-5 py-4"
                >
                  <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
                    {metric.label}
                  </div>
                  <div className="mt-2 text-[20px] font-semibold leading-none tracking-[-0.02em] text-[var(--ink)] [font-family:var(--font-mono)]">
                    <AnimatedCounter value={metric.value} />
                  </div>
                  <p className="mt-2 text-[13px] leading-6 text-[var(--muted)]">
                    {metric.detail}
                  </p>
                </div>
              ))}
            </aside>
          </div>
        </section>

        <section
          id="story"
          aria-labelledby="story-title"
          className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-6 lg:px-8 lg:py-12"
        >
          <div className="max-w-3xl">
            <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
              Four corridors
            </div>
            <h2
              id="story-title"
              className="mt-2 text-[20px] font-semibold leading-tight tracking-[-0.02em] text-[var(--ink)]"
            >
              {showcase.signature.title}
            </h2>
            <p className="mt-4 max-w-[60ch] text-[16px] leading-7 text-[var(--muted)]">
              {showcase.signature.summary}
            </p>
          </div>

          <div className="mt-6">
            <ShowcaseScrollStory
              corridors={showcase.signature.corridors}
              lenses={showcase.signature.lenses}
            />
          </div>
        </section>

        <section
          id="scenarios"
          aria-labelledby="scenarios-title"
          className="border-y border-[var(--line)] bg-[var(--bg-raised)]"
        >
          <div className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-6 lg:px-8 lg:py-12">
            <div className="max-w-3xl">
              <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
                Practice drills
              </div>
              <h2
                id="scenarios-title"
                className="mt-2 text-[20px] font-semibold leading-tight tracking-[-0.02em] text-[var(--ink)]"
              >
                Three drills you can open now
              </h2>
            </div>

            <div className="mt-6 grid gap-4 xl:grid-cols-3">
              {showcase.scenarios.map((scenario) => (
                <article
                  key={scenario.scenario}
                  className="dashboard-panel px-5 py-5"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
                        {scenario.kicker}
                      </div>
                      <h3 className="mt-1 text-[16px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                        {scenario.label}
                      </h3>
                    </div>
                    <div className="border border-[var(--line-bright)] px-2.5 py-1 text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
                      {scenario.posture}
                    </div>
                  </div>
                  <p className="mt-3 text-[13px] leading-7 text-[var(--muted)]">
                    {scenario.summary}
                  </p>
                  <ul className="mt-4 space-y-2 text-[13px] leading-6 text-[var(--ink)]">
                    {scenario.highlights.map((highlight) => (
                      <li
                        key={highlight}
                        className="border border-[var(--line)] bg-[var(--bg-surface)] px-3 py-2"
                      >
                        {highlight}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={scenario.href}
                    className="mt-5 inline-flex min-h-[44px] items-center border border-[var(--cool)] px-4 text-[13px] font-bold text-[var(--cool)] transition-colors hover:bg-[var(--cool)] hover:text-white"
                  >
                    Open this drill
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section
          id="reliability"
          aria-labelledby="reliability-title"
          className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-6 lg:px-8 lg:py-12"
        >
          <div className="grid gap-4 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
            <section className="dashboard-panel px-5 py-5">
              <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
                Missing data
              </div>
              <h2
                id="reliability-title"
                className="mt-2 text-[20px] font-semibold leading-tight tracking-[-0.02em] text-[var(--ink)]"
              >
                {showcase.proof.title}
              </h2>
              <p className="mt-3 max-w-[48ch] text-[13px] leading-7 text-[var(--muted)]">
                {showcase.proof.summary}
              </p>

              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {showcase.proof.points.map((point) => (
                  <div
                    key={point.id}
                    className="border border-[var(--line)] bg-[var(--bg-surface)] px-4 py-3"
                  >
                    <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
                      {point.label}
                    </div>
                    <div className="mt-1.5 text-[20px] font-semibold tracking-[-0.02em] text-[var(--ink)] [font-family:var(--font-mono)]">
                      {point.value}
                    </div>
                    <p className="mt-1.5 text-[13px] leading-5 text-[var(--muted)]">
                      {point.detail}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <aside className="dashboard-panel px-5 py-5">
              <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
                Drill data
              </div>
              <h3 className="mt-2 text-[20px] font-semibold leading-tight tracking-[-0.02em] text-[var(--ink)]">
                {showcase.reliability.title}
              </h3>
              <p className="mt-3 text-[13px] leading-7 text-[var(--muted)]">
                {showcase.reliability.summary}
              </p>

              <div className="mt-6 grid gap-3">
                {showcase.reliability.items.map((item) => (
                  <div
                    key={item.id}
                    className="border border-[var(--line)] bg-[var(--bg-surface)] px-4 py-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-[11px] font-bold first-letter:uppercase text-[var(--ink)]">
                        {item.label}
                      </div>
                      <div className="border border-[var(--line-bright)] px-2 py-1 text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
                        {modeName(item.mode)}
                      </div>
                    </div>
                    <p className="mt-2 text-[13px] leading-5 text-[var(--muted)]">
                      {item.detail}
                    </p>
                    <div className="mt-2 text-[11px] font-bold first-letter:uppercase text-[var(--dim)] [font-family:var(--font-mono)]">
                      {item.freshnessLabel}
                    </div>
                  </div>
                ))}
              </div>
            </aside>
          </div>
        </section>

        <section className="border-y border-[rgba(17,17,17,0.08)] bg-[rgba(255,250,242,0.52)]">
          <div className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-6 lg:px-8 lg:py-12">
            <div className="max-w-3xl">
              <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
                How to read it
              </div>
              <h2 className="mt-2 text-[20px] font-semibold leading-tight tracking-[-0.02em] text-[var(--ink)] [font-family:var(--font-display)]">
                Reading the wall
              </h2>
            </div>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: "Plain panels", detail: "No shadows or rounded corners. The space goes to the map and the readings." },
                { label: "One screen", detail: "On a wide screen the news, the map and the operations panel sit side by side." },
                { label: "Three colours", detail: "Red means intervene. Amber means watch. Teal or green means steady." },
                { label: "Marked gaps", detail: "The operations panel says whether its numbers are live, modelled or partly down. A missing reading shows as n/a." },
              ].map((principle) => (
                <div key={principle.label} className="border border-[rgba(17,17,17,0.08)] bg-[rgba(255,255,255,0.78)] px-5 py-5">
                  <div className="text-[11px] font-bold first-letter:uppercase text-[var(--ink)]">
                    {principle.label}
                  </div>
                  <p className="mt-3 text-[13px] leading-7 text-[var(--muted)]">
                    {principle.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-6 lg:px-8 lg:py-12">
          <div className="max-w-3xl">
            <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
              Getting started
            </div>
            <h2 className="mt-2 text-[20px] font-semibold leading-tight tracking-[-0.02em] text-[var(--ink)] [font-family:var(--font-display)]">
              Try it in three steps
            </h2>
          </div>
          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            {[
              { step: "01", title: "Read this page", detail: "It covers four corridors, the drills and how missing data is marked." },
              { step: "02", title: "Open a drill", detail: "Pick a drill card above. The war room opens with modelled numbers and a drill mark in the top bar." },
              { step: "03", title: "Open the live war room", detail: "Without a drill, it reads flight, bus, road, weather and sea sources. The top bar has a dark mode button." },
            ].map((item) => (
              <div key={item.step} className="border border-[rgba(17,17,17,0.08)] bg-[rgba(255,255,255,0.72)] px-5 py-5">
                <div className="text-[20px] font-semibold tracking-[-0.02em] text-[var(--dim)] [font-family:var(--font-display)]">
                  {item.step}
                </div>
                <h3 className="mt-2 text-[16px] font-semibold text-[var(--ink)]">
                  {item.title}
                </h3>
                <p className="mt-2 text-[13px] leading-6 text-[var(--muted)]">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-[var(--line)] bg-[var(--ink)] text-white">
          <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-5 py-10 sm:px-6 lg:flex-row lg:items-end lg:justify-between lg:px-8">
            <div className="max-w-3xl">
              <div className="text-[11px] font-bold first-letter:uppercase text-white/60">
                Next
              </div>
              <h2 className="mt-2 text-[20px] font-semibold leading-tight tracking-[-0.02em]">
                Open the war room
              </h2>
              <p className="mt-3 text-[13px] leading-7 text-white/70">
                Open it live, or start with one of the three drills.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href={showcase.routes.warRoom}
                className="inline-flex min-h-[44px] items-center border border-white bg-white px-4 text-[13px] font-bold text-[var(--ink)] transition-colors hover:bg-transparent hover:text-white"
              >
                Live war room
              </Link>
              {showcase.routes.scenarioLinks.map((link) => (
                <Link
                  key={link.scenario}
                  href={link.href}
                  className="inline-flex min-h-[44px] items-center border border-white/20 px-4 text-[13px] font-bold text-white/80 transition-colors hover:border-white hover:text-white"
                >
                  {showcase.scenarios.find((card) => card.scenario === link.scenario)?.label ?? link.scenario}
                </Link>
              ))}
            </div>

            <div className="mt-8 border-t border-white/10 pt-6 text-[11px] text-white/60 lg:mt-0 lg:border-t-0 lg:pt-0">
              Designed and engineered by Dr Non Arkaraprasertkul
            </div>
          </div>
        </section>
      </main>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
    </>
  );
}

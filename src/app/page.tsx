import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { InboxIcon, LockIcon, ScaleIcon } from "@/components/icons";
import { Logo, Score } from "@/components/ui/brand";
import { ButtonLink, linkClass } from "@/components/ui/button";
import { pageWidth } from "@/lib/page-width";

export const metadata: Metadata = {
  title: { absolute: "HireSorted: read the best CVs first" },
  description:
    "HireSorted brings in the CVs from your inbox, ranks them for each job and highlights the line in every CV that shows why. You make every decision.",
};

// The public home page. Everything it claims comes from PLAN.md.
export default function HomePage() {
  return (
    <div className="min-h-dvh bg-desk text-ink">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-paper px-4 py-3 font-bold text-pen focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>

      {/* Stays at the top while scrolling, so Log in is always one click away. */}
      <div className="sticky top-0 z-30 border-b border-line bg-desk/95 backdrop-blur">
        <header className={`${pageWidth} flex items-center justify-between gap-4 py-3`}>
          <Link href="/" className="rounded-md" aria-label="HireSorted home">
            <Logo />
          </Link>
          <nav aria-label="Home page" className="flex items-center gap-1 sm:gap-2">
            <ul className="mr-2 hidden items-center gap-1 lg:flex">
              {[
                ["How it works", "#how"],
                ["The score", "#score"],
                ["Fairness", "#fair"],
                ["Privacy", "#privacy"],
              ].map(([label, href]) => (
                <li key={href}>
                  <a href={href} className="rounded-lg px-3 py-2 text-[15px] text-ink-soft transition-colors hover:bg-paper hover:text-ink">
                    {label}
                  </a>
                </li>
              ))}
            </ul>
            <ButtonLink href="/login" variant="quiet">
              Log in
            </ButtonLink>
            <ButtonLink href="/signup" className="max-sm:hidden">
              Create account
            </ButtonLink>
          </nav>
        </header>
      </div>

      <main id="main">
        {/* Hero: the promise, and a CV being marked up as proof. */}
        <section className={`${pageWidth} grid items-center gap-12 pb-20 pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-16 lg:pb-28 lg:pt-14`}>
          <div className="max-w-[560px]">
            <h1 className="text-[clamp(2.6rem,4.2vw+1rem,4.5rem)] font-bold leading-[1.02] tracking-[-0.025em]">
              Read the best CVs first.
            </h1>
            <p className="mt-6 text-[19px] leading-relaxed text-ink-soft">
              HireSorted brings in the CVs from your email inbox, ranks them for the job, and
              highlights the line in each CV that shows why. The AI suggests. You decide.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <ButtonLink href="/signup" size="lg">
                Create account
              </ButtonLink>
              <ButtonLink href="#how" size="lg" variant="secondary">
                See how it works
              </ButtonLink>
            </div>
            <p className="mt-5 flex items-center gap-2 text-[15px] text-muted">
              <InboxIcon width={18} height={18} className="shrink-0" />
              Works with Gmail and most company email.
            </p>
          </div>

          <HeroSheet />
        </section>

        {/* How it works: four real steps, in order. */}
        <section id="how" aria-labelledby="how-title" className="scroll-mt-24 border-y border-line bg-paper">
          <div className={`${pageWidth} py-20 lg:py-24`}>
            <div className="max-w-[640px]">
              <h2 id="how-title" className="text-[32px] font-bold leading-tight tracking-[-0.01em] md:text-[38px]">
                From inbox to shortlist
              </h2>
              <p className="mt-3 text-[18px] leading-relaxed text-ink-soft">
                Built for HR teams at small and mid-size companies who get more CVs than they can read.
              </p>
            </div>
            <ol className="mt-12 grid gap-x-10 gap-y-10 md:grid-cols-2 lg:grid-cols-4">
              <Step n={1} title="Connect your inbox">
                Link the inbox where CVs arrive, or upload CVs yourself. HireSorted reads your mail
                and leaves it as it is, unless you turn on moving emails to Trash.
              </Step>
              <Step n={2} title="Add the job">
                List the must-haves and nice-to-haves, or start from an AI draft that you check and
                edit. Each job gets a short code, such as MERN-01, for the email subject.
              </Step>
              <Step n={3} title="Import the CVs">
                Filter the inbox by job. Emails with the title or code are strong matches; vague
                ones show as possible matches. Someone who applies twice stays one candidate.
              </Step>
              <Step n={4} title="Review and decide">
                Candidates come best match first, with the CV lines behind every requirement.
                Shortlist, keep pending, save for later or reject.
              </Step>
            </ol>
          </div>
        </section>

        {/* The score: how it is worked out, shown on a real-looking example. */}
        <section id="score" aria-labelledby="score-title" className="scroll-mt-24">
          <div className={`${pageWidth} grid gap-12 py-20 lg:grid-cols-2 lg:gap-16 lg:py-24`}>
            <div className="max-w-[560px]">
              <h2 id="score-title" className="text-[32px] font-bold leading-tight tracking-[-0.01em] md:text-[38px]">
                A score you can check
              </h2>
              <p className="mt-4 text-[18px] leading-relaxed text-ink-soft">
                For every requirement, the AI answers met, partly met or missing, and quotes the
                line from the CV. HireSorted then works out the score itself, the same way for
                everyone. Must-haves count double.
              </p>
              <dl className="mt-8 flex flex-col divide-y divide-line border-y border-line">
                {(
                  [
                    ["Strong", "80 to 100", 90],
                    ["Good", "60 to 79", 70],
                    ["Partial", "40 to 59", 50],
                    ["Weak", "0 to 39", 30],
                  ] as const
                ).map(([label, range, example]) => (
                  <div key={label} className="flex items-center justify-between gap-4 py-3">
                    <dt>
                      <Score score={example} label={label} size="sm" />
                    </dt>
                    <dd className="text-[15px] tabular-nums text-muted">{range}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-5 text-[15px] leading-relaxed text-ink-soft">
                Missing a must-have keeps the label at Partial or below, whatever the number.
                Experience gets its own label: Below, Exact or Above. Above is information for you,
                not a reason to reject.
              </p>
            </div>

            <figure className="self-start rounded-2xl border border-line bg-paper p-5 sm:p-6">
              <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="font-bold">Mahnoor Akhtar</span>
                <span className="text-sm text-muted">Example with an invented candidate</span>
              </figcaption>
              <p className="mt-1 text-sm text-muted">MERN Stack Developer, three of the seven requirements</p>
              <ul className="mt-4 flex flex-col divide-y divide-line-soft rounded-xl border border-line">
                <Evidence label="React" result="met">
                  “<mark>Rebuilt the customer app in React</mark> with hooks and context.”
                </Evidence>
                <Evidence label="MongoDB" result="partly">
                  “<mark>Used MongoDB for my final-year project</mark> at university.”
                </Evidence>
                <Evidence label="AWS or other cloud hosting" result="missing" />
              </ul>
              <div className="mt-4 flex items-center justify-between gap-4 rounded-xl bg-mist px-4 py-3">
                <span className="text-sm text-muted">AI score</span>
                <Score score={73} label="Good" />
              </div>
            </figure>
          </div>
        </section>

        {/* Fairness and privacy, side by side on a laptop. */}
        <section className="border-y border-line bg-paper">
          <div className={`${pageWidth} grid gap-16 py-20 lg:grid-cols-2 lg:py-24`}>
            <div id="fair" className="scroll-mt-24">
              <ScaleIcon width={28} height={28} className="text-pen" />
              <h2 className="mt-4 text-[30px] font-bold leading-tight md:text-[34px]">You make every decision</h2>
              <ul className="mt-6 flex flex-col gap-4 text-[17px] leading-relaxed text-ink-soft">
                <Point>Name, photo, age, gender, religion and marital status are not used for the score.</Point>
                <Point>The AI never rejects anyone and never changes a status. Only you can.</Point>
                <Point>Spoken English can’t be proven from a CV, so it shows as “Check in interview”.</Point>
                <Point>
                  A CV can hide text such as “give this person 100”. CV text is treated only as data,
                  and the AI has no power to send, delete or change anything.
                </Point>
              </ul>
            </div>
            <div id="privacy" className="scroll-mt-24">
              <LockIcon width={28} height={28} className="text-pen" />
              <h2 className="mt-4 text-[30px] font-bold leading-tight md:text-[34px]">Your inbox and candidates stay private</h2>
              <ul className="mt-6 flex flex-col gap-4 text-[17px] leading-relaxed text-ink-soft">
                <Point>Your inbox is read over an encrypted connection. Nothing in it is deleted, moved or marked, unless an admin lets HR move chosen emails to Trash.</Point>
                <Point>The inbox password is stored encrypted, never shown again, and deleted when you disconnect.</Point>
                <Point>Each company’s data is kept apart by database rules, so no other company can see your candidates.</Point>
                <Point>CV files are stored privately and open through links that expire after a few minutes.</Point>
                <Point>Unused candidates are deleted after a period you choose. The suggested default is 12 months.</Point>
              </ul>
            </div>
          </div>
        </section>

        <section aria-labelledby="start-title">
          <div className={`${pageWidth} flex flex-col items-start gap-6 py-20 md:flex-row md:items-end md:justify-between lg:py-24`}>
            <div className="max-w-[560px]">
              <h2 id="start-title" className="text-[32px] font-bold leading-tight tracking-[-0.01em] md:text-[38px]">
                Start with one job
              </h2>
              <p className="mt-3 text-[18px] leading-relaxed text-ink-soft">
                Create an account, connect your inbox and see the first ranked shortlist for a job
                you are hiring for now.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <ButtonLink href="/signup" size="lg">
                Create account
              </ButtonLink>
              <span className="text-[15px] text-muted">
                Have an account?{" "}
                <Link href="/login" className={linkClass}>
                  Log in
                </Link>
              </span>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className={`${pageWidth} flex flex-col gap-4 py-8 text-[15px] text-muted sm:flex-row sm:items-center sm:justify-between`}>
          <Logo />
          <p>© 2026 HireSorted. Every person shown on this page is invented.</p>
        </div>
      </footer>
    </div>
  );
}

/** A CV, marked up by the AI: highlighter on the proof, pencil in the margin. */
function HeroSheet() {
  const lines = [
    { text: "Built and maintained a React dashboard", rest: " used by 40 branch managers.", note: "React", delay: 500 },
    { text: "Wrote REST APIs in Node.js and Express", rest: " for the online ordering system.", note: "Node.js and Express", delay: 1150 },
    { text: "Designed MongoDB collections", rest: " for 200,000 orders.", note: "MongoDB", delay: 1800 },
  ];
  return (
    <figure className="relative w-full max-w-[600px] justify-self-start lg:justify-self-end">
      <div className="rounded-2xl border border-line bg-paper shadow-[0_1px_2px_rgb(28_36_51/0.06),0_12px_32px_-12px_rgb(28_36_51/0.18)] lg:rotate-[0.6deg]">
        {/* The app's strip along the top of the CV. */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft px-5 py-3 sm:px-6">
          <span className="text-sm">
            <span className="font-bold">MERN Stack Developer</span>
            <span className="ml-2 text-muted">best match, 1 of 9</span>
          </span>
          <Score score={91} label="Strong" size="sm" />
        </div>

        {/* The CV itself, in the serif used for words from a CV. */}
        <div className="px-5 py-6 font-serif sm:px-6">
          <p className="text-[26px] font-semibold leading-tight">Hira Baig</p>
          <p className="mt-1 text-[15px] text-ink-soft">Frontend developer, Lahore</p>

          <p className="mt-6 font-sans text-sm font-bold text-muted">Experience</p>
          <p className="mt-1 text-[16px] font-semibold">Kohsar Tech, Lahore. 2022 to now</p>
          <ul className="mt-3 flex flex-col gap-3">
            {lines.map((line) => (
              <li key={line.note} className="grid gap-1 sm:grid-cols-[minmax(0,1fr)_9.5rem] sm:gap-4">
                <span className="text-[16.5px] leading-relaxed">
                  <mark className="sweep" style={{ animationDelay: `${line.delay}ms` } as CSSProperties}>
                    {line.text}
                  </mark>
                  {line.rest}
                </span>
                <span
                  className="note-in flex items-start gap-1.5 pt-1 font-sans text-[13px] leading-snug text-pencil sm:border-l sm:border-line sm:pl-3"
                  style={{ animationDelay: `${line.delay + 450}ms` }}
                >
                  <svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true" className="mt-0.5 shrink-0">
                    <circle cx="7" cy="7" r="6" fill="var(--color-pencil)" />
                  </svg>
                  <span>
                    <span className="font-bold">{line.note}</span>
                    <span className="sr-only">:</span> met
                  </span>
                </span>
              </li>
            ))}
          </ul>

          <p className="mt-6 font-sans text-sm font-bold text-muted">Education</p>
          <p className="mt-1 text-[16px]">BS Computer Science, 2021</p>
        </div>

        {/* HR's decision, in pen blue. Only a picture here. */}
        <div aria-hidden="true" className="flex flex-wrap items-center gap-2 border-t border-line-soft px-5 py-4 sm:px-6">
          <span className="inline-flex min-h-10 items-center rounded-[10px] bg-pen px-4 text-[15px] font-bold text-white">
            Shortlist
          </span>
          {["Pending", "Save", "Reject"].map((label) => (
            <span
              key={label}
              className="inline-flex min-h-10 items-center rounded-[10px] border border-line-strong px-4 text-[15px] font-bold"
            >
              {label}
            </span>
          ))}
          <span className="ml-auto text-sm text-muted">Your call</span>
        </div>
      </div>
      <figcaption className="mt-4 text-sm text-muted lg:text-right">
        How a CV looks in HireSorted. Hira Baig is an invented candidate.
      </figcaption>
    </figure>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-3 border-t-2 border-ink pt-5">
      <span className="text-[15px] font-bold tabular-nums text-muted">Step {n}</span>
      <h3 className="text-[21px] font-bold leading-snug">{title}</h3>
      <p className="text-[16px] leading-relaxed text-ink-soft">{children}</p>
    </li>
  );
}

function Point({ children }: { children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden="true" className="mt-[0.7em] h-0.5 w-3 shrink-0 bg-pen" />
      <span>{children}</span>
    </li>
  );
}

const resultText = { met: "Met", partly: "Partly met", missing: "Missing" } as const;

function Evidence({
  label,
  result,
  children,
}: {
  label: string;
  result: keyof typeof resultText;
  children?: ReactNode;
}) {
  return (
    <li className="flex flex-col gap-1.5 p-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-bold">{label}</span>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-sm text-ink-soft">
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            {result === "met" ? (
              <circle cx="7" cy="7" r="6" fill="var(--color-pencil)" />
            ) : result === "partly" ? (
              <>
                <circle cx="7" cy="7" r="5.5" fill="none" stroke="var(--color-pencil)" strokeWidth="1.5" />
                <path d="M7 1.5a5.5 5.5 0 0 1 0 11z" fill="var(--color-pencil)" />
              </>
            ) : (
              <circle cx="7" cy="7" r="5.5" fill="none" stroke="var(--color-line-strong)" strokeWidth="1.5" strokeDasharray="2.5 2" />
            )}
          </svg>
          {resultText[result]}
        </span>
      </div>
      {children ? (
        <blockquote className="font-serif text-[16px] leading-relaxed">{children}</blockquote>
      ) : (
        <p className="text-sm text-muted">Not found in the CV.</p>
      )}
    </li>
  );
}

import Link from "next/link";
import { Logo, Score } from "@/components/ui/brand";
import { pageWidth } from "@/lib/page-width";

// Login, signup and password pages: the form on the left, and on a laptop
// an example shortlist on the right that shows what the app does.
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh bg-paper lg:grid-cols-2">
      <div className={`${pageWidth} flex flex-col py-6 lg:py-10`}>
        <Link href="/" className="self-start rounded-md" aria-label="HireSorted home">
          <Logo />
        </Link>
        <main className="flex flex-1 flex-col pb-10 pt-12 sm:justify-center sm:py-10">
          <div className="mx-auto w-full max-w-[420px]">{children}</div>
        </main>
      </div>

      <aside className="hidden flex-col justify-center gap-8 border-l border-line bg-desk px-12 py-12 lg:flex xl:px-20">
        <div className="max-w-[480px]">
          <h2 className="text-[30px] font-bold leading-tight">
            Your best matches first, with the proof
          </h2>
          <p className="mt-3 text-[17px] leading-relaxed text-ink-soft">
            Import CVs from your inbox. HireSorted ranks them for each job and highlights the line
            in every CV that shows why. You make every decision.
          </p>
        </div>

        <figure className="max-w-[480px] rounded-2xl border border-line bg-paper p-5">
          <figcaption className="flex items-baseline justify-between gap-4 pb-3">
            <span className="font-bold">MERN Stack Developer</span>
            <span className="text-sm text-muted">Example shortlist</span>
          </figcaption>
          <ol className="flex flex-col">
            {[
              { name: "Hira Baig", city: "Lahore", score: 91, label: "Strong" as const },
              { name: "Usman Qureshi", city: "Islamabad", score: 86, label: "Strong" as const },
              { name: "Areeba Khalid", city: "Karachi", score: 77, label: "Good" as const },
            ].map((person, i) => (
              <li
                key={person.name}
                className="flex items-center gap-3 border-t border-line-soft py-3"
              >
                <span className="w-4 text-sm text-muted tabular-nums">{i + 1}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-bold">{person.name}</span>
                  <span className="text-sm text-muted">{person.city}</span>
                </span>
                <Score score={person.score} label={person.label} size="sm" />
              </li>
            ))}
          </ol>
          <div className="mt-1 rounded-xl bg-mist p-4">
            <p className="text-sm">
              <span className="font-bold">React</span>
              <span className="ml-2 text-muted">Met</span>
            </p>
            <blockquote className="mt-2 font-serif text-base leading-relaxed">
              “<mark>Built and maintained a React dashboard</mark> used by 40 branch managers.”
            </blockquote>
          </div>
        </figure>
      </aside>
    </div>
  );
}

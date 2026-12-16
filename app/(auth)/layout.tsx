import { CalendarClock, FlaskConical, HeartPulse, LockKeyhole } from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { LogoMark } from "@/components/logo";

// One P-QRS-T complex is 140 units wide and returns to the baseline; five fill the 700-unit strip.
const BEAT = "h40 l8 -6 l8 6 h14 l5 10 l8 -55 l8 65 l6 -20 h12 q10 -14 20 0 h11";
const ECG_PATH = `M0 78 ${Array(5).fill(BEAT).join(" ")}`;

function EcgTrace({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 700 120" preserveAspectRatio="none" className={className} aria-hidden>
      <path d={ECG_PATH} fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      <path
        d={ECG_PATH}
        pathLength={1000}
        fill="none"
        stroke="var(--color-amber)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        className="ecg-sweep"
      />
    </svg>
  );
}

/** Glass "preview" card echoing the dashboard widgets. Content is illustrative only. */
function PreviewCard({ tilt, delay, children }: { tilt: string; delay: string; children: ReactNode }) {
  return (
    <div
      className="drift rounded-2xl bg-white/10 p-4 ring-1 ring-white/15 backdrop-blur-md"
      style={{ "--tilt": tilt, animationDelay: delay } as CSSProperties}
    >
      {children}
    </div>
  );
}

function BrandPanel() {
  return (
    <section className="ecg-paper relative hidden flex-col justify-between gap-10 overflow-hidden bg-teal-800 p-12 text-white lg:flex xl:p-16">
      <div className="pointer-events-none absolute -top-40 -right-40 size-[28rem] rounded-full bg-teal/60 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-48 -left-24 size-[26rem] rounded-full bg-amber/15 blur-3xl" aria-hidden />

      <Link href="/" className="relative flex w-fit items-center gap-3" aria-label="SEMRMS home">
        <LogoMark inverted className="size-11" />
        <div className="leading-tight">
          <p className="text-lg font-bold tracking-tight">SEMRMS</p>
          <p className="text-xs text-teal-100">Secure electronic medical records</p>
        </div>
      </Link>

      <div className="relative">
        <p className="mb-4 text-xs font-semibold tracking-[0.25em] text-amber uppercase">Clinical workspace</p>
        <h1 className="max-w-md text-4xl leading-[1.1] font-bold tracking-tight xl:text-5xl">
          Every patient&apos;s story,{" "}
          <span className="relative inline-block whitespace-nowrap">
            in one chart.
            <svg viewBox="0 0 200 12" preserveAspectRatio="none" className="absolute -bottom-2 left-0 h-3 w-full text-amber" aria-hidden>
              <path d="M2 9 C 50 2, 120 2, 198 7" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
            </svg>
          </span>
        </h1>
        <p className="mt-6 max-w-sm text-sm leading-relaxed text-teal-100">
          Appointments, vitals, prescriptions and lab results, shared securely across your care team.
        </p>

        <EcgTrace className="-mx-12 my-6 h-20 w-[calc(100%+6rem)] text-white xl:-mx-16 xl:w-[calc(100%+8rem)]" />

        <div className="grid grid-cols-3 gap-4">
          <PreviewCard tilt="-2deg" delay="0s">
            <HeartPulse className="size-5 text-amber" aria-hidden />
            <p className="mt-3 text-[11px] text-teal-100">Pulse</p>
            <p className="text-2xl font-bold">
              72 <span className="text-xs font-medium text-teal-100">bpm</span>
            </p>
            <div className="mt-2 flex h-6 items-end justify-between" aria-hidden>
              {[40, 65, 50, 80, 60, 90, 70].map((h, i) => (
                <span key={i} className={i === 5 ? "w-1.5 rounded-full bg-amber" : "w-1.5 rounded-full bg-white/40"} style={{ height: `${h}%` }} />
              ))}
            </div>
          </PreviewCard>
          <PreviewCard tilt="1.5deg" delay="-2s">
            <CalendarClock className="size-5 text-amber" aria-hidden />
            <p className="mt-3 text-[11px] text-teal-100">Next up</p>
            <p className="text-2xl font-bold">09:30</p>
            <span className="mt-2 inline-block rounded-full bg-amber px-2 py-0.5 text-[10px] font-semibold text-ink">Checked in</span>
          </PreviewCard>
          <PreviewCard tilt="-1deg" delay="-4s">
            <FlaskConical className="size-5 text-amber" aria-hidden />
            <p className="mt-3 text-[11px] text-teal-100">Blood count</p>
            <p className="text-2xl font-bold">Ready</p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/15" aria-hidden>
              <div className="h-full w-full rounded-full bg-teal-300" />
            </div>
          </PreviewCard>
        </div>
      </div>

      <div className="relative flex flex-wrap items-center gap-2 text-[11px] text-teal-100">
        <span className="mr-1">One sign-in for</span>
        {["Doctors", "Nurses", "Lab", "Reception", "Admin"].map((r) => (
          <span key={r} className="rounded-full px-2.5 py-1 ring-1 ring-white/20">
            {r}
          </span>
        ))}
      </div>
    </section>
  );
}

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[1.15fr_1fr]">
      <BrandPanel />

      <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-5 py-10">
        {/* Mobile: the brand panel is hidden, so carry the identity on a teal header band. */}
        <div className="ecg-paper absolute inset-x-0 top-0 h-56 bg-teal-800 lg:hidden" aria-hidden>
          <EcgTrace className="absolute inset-x-0 top-4 h-14 w-full text-white" />
        </div>
        <Link href="/" className="relative mt-10 mb-6 flex items-center gap-3 text-white lg:hidden" aria-label="SEMRMS home">
          <LogoMark inverted />
          <p className="text-lg font-bold tracking-tight">SEMRMS</p>
        </Link>

        <div className="relative w-full max-w-md overflow-hidden rounded-[28px] bg-surface p-8 shadow-[var(--shadow-pop)] sm:p-10">
          <span className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-teal via-teal-300 to-amber" aria-hidden />
          {children}
        </div>

        <p className="relative mt-6 flex max-w-md items-start justify-center gap-2 text-[11px] text-ink-faint">
          <LockKeyhole className="mt-px size-3.5 shrink-0" aria-hidden />
          Every sign-in is recorded in the audit log. Use synthetic or anonymised data only.
        </p>
      </main>
    </div>
  );
}

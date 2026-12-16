"use client";

import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarClock,
  ClipboardList,
  FlaskConical,
  FolderOpen,
  HeartPulse,
  LockKeyhole,
  NotebookPen,
  Pill,
  Plus,
  Search,
  ShieldCheck,
  Stethoscope,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { Suspense, type CSSProperties, type ReactNode } from "react";
import { LogoMark } from "@/components/logo";
import AnimatedContent from "@/components/reactbits/AnimatedContent";
import Aurora from "@/components/reactbits/Aurora";
import BlurText from "@/components/reactbits/BlurText";
import CountUp from "@/components/reactbits/CountUp";
import Magnet from "@/components/reactbits/Magnet";
import RotatingText from "@/components/reactbits/RotatingText";
import ShinyText from "@/components/reactbits/ShinyText";
import SplitText from "@/components/reactbits/SplitText";
import SpotlightCard from "@/components/reactbits/SpotlightCard";

const SERVICES: Array<{ icon: LucideIcon; title: string; text: string }> = [
  { icon: Users, title: "Patient registry", text: "Register patients once, catch likely duplicates, and keep demographics encrypted at rest." },
  { icon: CalendarClock, title: "Appointments", text: "Book, reschedule and check patients in, with clinician clashes blocked automatically." },
  { icon: NotebookPen, title: "Clinical notes", text: "Versioned records: amendments keep the full history, and nothing is silently overwritten." },
  { icon: HeartPulse, title: "Vital signs", text: "Record readings with sensible clinical ranges and follow the trend over time." },
  { icon: Pill, title: "Prescriptions", text: "Multi-item prescriptions linked to the visit, with a reason recorded for every discontinuation." },
  { icon: FlaskConical, title: "Laboratory", text: "Orders move from request to claim to result, prioritised from routine to stat." },
  { icon: FolderOpen, title: "Files & imaging", text: "Attach scans and documents to the right record, delivered through short-lived links." },
  { icon: ShieldCheck, title: "Audit & security", text: "Role-based access and a tamper-evident, hash-chained log of every sensitive action." },
];

const ROLES = ["doctor", "nurse", "lab technician", "receptionist", "administrator"];
const ROLE_PILL = "inline-flex overflow-hidden rounded-lg bg-teal px-2 py-0.5 align-middle font-semibold text-white";

/** Small round glass button that drifts, like the mockup's floating icons. */
function Floater({ className, delay = "0s", children }: { className: string; delay?: string; children: ReactNode }) {
  return (
    <span
      className={`drift absolute hidden size-12 items-center justify-center rounded-full bg-white/70 text-teal shadow-[var(--shadow-card)] ring-1 ring-white backdrop-blur lg:inline-flex ${className}`}
      style={{ animationDelay: delay } as CSSProperties}
      aria-hidden
    >
      {children}
    </span>
  );
}

function Nav() {
  return (
    <header className="relative z-20 mx-auto flex max-w-6xl items-center justify-between px-5 py-6">
      <Link href="/" className="flex items-center gap-2.5" aria-label="SEMRMS home">
        <LogoMark className="size-8" />
        <span className="text-sm font-bold tracking-tight">SEMRMS</span>
      </Link>
      <nav className="hidden items-center gap-8 text-xs font-semibold tracking-wide text-ink-muted uppercase md:flex" aria-label="Sections">
        <a href="#showcase" className="hover:text-teal">Overview</a>
        <a href="#services" className="hover:text-teal">Services</a>
        <a href="#contact" className="hover:text-teal">Contact</a>
      </nav>
      <Link
        href="/login"
        className="rounded-full bg-white/80 px-5 py-2.5 text-xs font-semibold tracking-wide text-ink uppercase shadow-[var(--shadow-card)] ring-1 ring-white transition-colors hover:bg-white hover:text-teal"
      >
        Sign in
      </Link>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative z-10 mx-auto max-w-4xl px-5 pt-6 text-center">
      <BlurText
        text="Neat and comprehensive medical records"
        delay={90}
        animateBy="words"
        direction="top"
        trigger="load"
        className="justify-center text-4xl font-semibold tracking-tight text-ink sm:text-5xl lg:text-6xl"
      />
      <p className="mx-auto mt-6 max-w-2xl text-base text-ink-muted sm:text-lg">
        Patients, appointments, vitals and lab results, in one secure workspace for every{" "}
        {/* RotatingText uses Math.random() while rendering, so Cache Components needs a Suspense boundary. */}
        <Suspense fallback={<span className={ROLE_PILL}>{ROLES[0]}</span>}>
          <RotatingText
            texts={ROLES}
            rotationInterval={2200}
            staggerDuration={0.02}
            splitBy="characters"
            mainClassName={ROLE_PILL}
            elementLevelClassName="inline-block"
          />
        </Suspense>
      </p>
      <div className="mt-9 flex justify-center">
        <Magnet padding={60} magnetStrength={4}>
          <Link
            href="/login"
            className="group inline-flex items-center gap-2 rounded-full bg-ink px-8 py-4 text-sm font-semibold shadow-[var(--shadow-pop)] transition-transform hover:scale-[1.02]"
          >
            <ShinyText text="Open the workspace" color="#cfe7ea" shineColor="#ffffff" speed={3} />
            <ArrowRight className="size-4 text-amber transition-transform group-hover:translate-x-0.5" aria-hidden />
          </Link>
        </Magnet>
      </div>
    </section>
  );
}

function Showcase() {
  return (
    <section id="showcase" className="relative z-10 mx-auto mt-20 max-w-6xl scroll-mt-10 px-5">
      <Floater className="-top-14 left-[18%]" delay="-1s">
        <Stethoscope className="size-5" />
      </Floater>
      <span
        className="drift absolute -top-10 right-[22%] z-20 hidden size-14 items-center justify-center rounded-full bg-amber text-sm font-bold text-ink shadow-[var(--shadow-pop)] ring-4 ring-white lg:inline-flex"
        style={{ animationDelay: "-3s" }}
        aria-hidden
      >
        AO
      </span>

      <div className="relative rounded-[36px] bg-white/45 p-5 shadow-[var(--shadow-pop)] ring-1 ring-white/80 backdrop-blur-xl sm:p-8 lg:pb-44">
        {/* blurred colour fields, clipped to the card */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]" aria-hidden>
          <div className="absolute top-16 -left-20 size-80 rounded-full bg-teal/45 blur-3xl" />
          <div className="absolute -right-10 bottom-0 size-72 rounded-full bg-teal-300/50 blur-3xl" />
          <div className="absolute top-0 right-1/3 size-40 rounded-full bg-amber/25 blur-3xl" />
        </div>

        {/* mini app bar */}
        <div className="relative flex items-center justify-between gap-4">
          <span className="flex items-center gap-2 text-sm font-bold">
            <Plus className="size-4 text-teal" aria-hidden /> SEMRMS
          </span>
          <span className="hidden gap-8 text-sm font-medium text-ink-muted sm:flex">
            <span>Patients</span>
            <span className="text-ink">Schedule</span>
            <span>Laboratory</span>
            <span>Records</span>
          </span>
          <Link href="/login" className="rounded-full bg-teal px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-teal-700">
            Sign in
          </Link>
        </div>

        <Floater className="top-24 -right-6" delay="-2s">
          <Bell className="size-5" />
        </Floater>

        <SplitText
          text="Healthcare"
          tag="h2"
          splitType="chars"
          effect="rise"
          delay={45}
          duration={0.9}
          trigger="view"
          textAlign="center"
          className="relative mt-10 mb-6 w-full text-[clamp(3.5rem,14vw,11.5rem)] leading-none font-semibold tracking-tighter text-ink lg:mt-14"
        />

        {/* chips: in flow on small screens, positioned over the card from lg */}
        <div className="relative grid gap-3 sm:grid-cols-2 lg:contents">
          <div className="rounded-2xl bg-white/90 p-4 shadow-[var(--shadow-card)] lg:absolute lg:bottom-20 lg:left-[7%] lg:w-36">
            <p className="text-xs font-semibold text-ink">Next visit</p>
            <p className="mt-1 text-[11px] text-ink-muted">Today · 09:30</p>
            <div className="mt-4 flex gap-2" aria-hidden>
              <span className="size-2.5 rounded-full bg-ink" />
              <span className="size-2.5 rounded-full bg-teal-300" />
            </div>
          </div>
          <div className="rounded-2xl bg-ink p-4 text-white shadow-[var(--shadow-pop)] lg:absolute lg:bottom-28 lg:left-[19%] lg:w-40">
            <p className="text-[11px] text-teal-100">Lab queue</p>
            <p className="mt-1 text-2xl font-bold">
              <CountUp to={12} duration={1.6} /> <span className="text-xs font-medium text-amber">open</span>
            </p>
          </div>
          <div className="rounded-2xl bg-white/90 p-4 shadow-[var(--shadow-card)] sm:col-span-2 lg:absolute lg:right-[5%] lg:bottom-24 lg:w-64">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              <ClipboardList className="size-3.5 text-teal" aria-hidden /> Care-team note
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-ink-muted">
              Every amendment keeps the previous version, so the whole team sees what changed and why.
            </p>
          </div>
        </div>

        {/* search pill, overlapping the card's lower edge on large screens */}
        <Link
          href="/login"
          className="group relative mt-4 flex items-center gap-3 rounded-full bg-white py-2.5 pr-2.5 pl-6 shadow-[var(--shadow-pop)] ring-1 ring-line/60 lg:absolute lg:-bottom-8 lg:left-1/2 lg:mt-0 lg:w-[30rem] lg:-translate-x-1/2"
        >
          <span className="hidden text-sm font-medium text-ink sm:inline">Find</span>
          <span className="hidden h-px flex-1 bg-line sm:block" aria-hidden />
          <Search className="size-4 shrink-0 text-ink-faint" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-sm text-ink-faint sm:flex-none">Search a patient record</span>
          <span className="inline-flex size-11 items-center justify-center rounded-full bg-teal text-white transition-transform group-hover:translate-x-0.5">
            <ArrowRight className="size-4" aria-hidden />
          </span>
        </Link>

        <Floater className="-bottom-6 -left-6 size-11" delay="-4s">
          <HeartPulse className="size-5" />
        </Floater>
      </div>

      <Floater className="-right-4 bottom-24" delay="-1.5s">
        <LockKeyhole className="size-5" />
      </Floater>
      <Floater className="right-[14%] -bottom-20" delay="-5s">
        <FlaskConical className="size-5" />
      </Floater>
    </section>
  );
}

function Services() {
  return (
    <section id="services" className="relative z-10 mx-auto mt-32 max-w-6xl scroll-mt-10 px-5">
      <BlurText
        text="Our services"
        delay={120}
        animateBy="words"
        className="justify-center text-3xl font-semibold tracking-tight text-ink sm:text-4xl"
      />
      <p className="mx-auto mt-3 max-w-xl text-center text-sm text-ink-muted">
        Everything a small facility needs to run its day, each piece with the access and history rules of a clinical system.
      </p>
      <AnimatedContent distance={40} duration={0.7} stagger={0.07} className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {SERVICES.map(({ icon: Icon, title, text }) => (
          <SpotlightCard key={title} theme="light" spotlightColor="rgba(8, 127, 140, 0.22)" className="h-full">
            <div className="flex items-start justify-between">
              <span className="inline-flex size-10 items-center justify-center rounded-full bg-teal-50 text-teal">
                <Icon className="size-5" aria-hidden />
              </span>
              <ArrowUpRight className="size-4 text-ink-faint" aria-hidden />
            </div>
            <h3 className="mt-5 text-sm font-semibold text-ink">{title}</h3>
            <p className="mt-2 text-xs leading-relaxed text-ink-muted">{text}</p>
          </SpotlightCard>
        ))}
      </AnimatedContent>
    </section>
  );
}

function Footer() {
  return (
    <footer id="contact" className="relative z-10 mx-auto mt-28 max-w-6xl scroll-mt-10 px-5 pb-10">
      <AnimatedContent distance={30} duration={0.7} className="grid gap-10 border-t border-line pt-12 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_1.2fr]">
        <div>
          <p className="text-lg font-semibold">Contact</p>
          <p className="mt-8 text-2xl font-semibold tracking-tight">SEMRMS</p>
          <p className="mt-2 text-xs leading-relaxed text-ink-muted">
            Secure electronic medical records. An academic project: use synthetic or anonymised data only.
          </p>
        </div>
        <div className="lg:border-l lg:border-line lg:pl-8">
          <p className="text-lg font-semibold">Services</p>
          <ul className="mt-6 space-y-2.5 text-xs text-ink-muted">
            {["Patient registry", "Appointments", "Clinical notes", "Laboratory"].map((s) => (
              <li key={s} className="flex items-center gap-2">
                <span className="size-1.5 rounded-full bg-teal-300" aria-hidden /> {s}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-lg font-semibold">For your team</p>
          <ul className="mt-6 space-y-2.5 text-xs text-ink-muted">
            {["Doctors & nurses", "Lab technicians", "Reception", "Administrators"].map((s) => (
              <li key={s} className="flex items-center gap-2">
                <span className="size-1.5 rounded-full bg-amber" aria-hidden /> {s}
              </li>
            ))}
          </ul>
        </div>
        <div className="lg:border-l lg:border-line lg:pl-8">
          <p className="text-xs text-ink-muted">Ready when your shift starts</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight">Sign in to SEMRMS</p>
          <Link
            href="/login"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-amber px-6 py-3 text-sm font-semibold text-ink shadow-sm transition-colors hover:bg-amber-600"
          >
            Staff sign in <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </AnimatedContent>
      <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-line pt-6 text-xs text-ink-faint sm:flex-row">
        <p>© {COPYRIGHT_YEAR} SEMRMS · Academic project</p>
        <p className="flex items-center gap-1.5">
          <ShieldCheck className="size-3.5" aria-hidden /> Role-based access · Encrypted at rest · Audited
        </p>
      </div>
    </footer>
  );
}

// Fixed at build time on purpose: a render-time clock would make the page dynamic.
const COPYRIGHT_YEAR = 2026;

export function Landing() {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-gradient-to-b from-mist-200 via-mist to-mist">
      {/* soft animated light behind the top of the page */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[38rem] opacity-60" aria-hidden>
        <Aurora colorStops={["#7fbfc6", "#eaf4f5", "#f2b84b"]} amplitude={0.8} blend={0.6} speed={0.6} lightMode />
      </div>
      <Nav />
      <main>
        <Hero />
        <Showcase />
        <Services />
      </main>
      <Footer />
    </div>
  );
}

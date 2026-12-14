import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, BookOpen, Building2, ClipboardList, GraduationCap, Search, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useFaculties, type Faculty } from "@/hooks/useFaculties";
import { supabase } from "@/integrations/supabase/client";
import { isRecoveryRedirectInProgress } from "@/lib/authRecovery";
import { getFacultyBackground } from "@/lib/facultyBackground";
import { getTileImageSize } from "@/lib/tileImageFraming";

const catalogLinks = [
  { title: "Faculties & Departments", to: "/afit-pdfs", icon: Building2 },
  { title: "Past Questions", to: "/past-questions", icon: ClipboardList },
  { title: "Final Year Projects", to: "/projects", icon: GraduationCap },
];

const pageWidth = "mx-auto w-full max-w-6xl px-4 sm:px-6";

function Nav() {
  return (
    <header
      className="sticky top-0 z-50 border-b border-border/60 bg-background/95 backdrop-blur"
    >
      <div className="max-w-6xl mx-auto px-3 sm:px-4 h-14 flex items-center justify-between gap-1">
        <Link to="/" className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <img
            src="/pdfnest-logo.png"
            alt=""
            className="h-7 w-7 rounded-md"
          />
          <span className="font-bold text-base tracking-tight text-foreground">
            PDFNest
          </span>
        </Link>
        <div className="flex items-center gap-1 sm:gap-2">
          <ThemeToggle />
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="h-11 px-2 text-sm sm:h-9 sm:px-3"
          >
            <Link to="/auth?mode=signin">Log In</Link>
          </Button>
          <Button asChild size="sm" className="h-11 rounded-lg px-2.5 text-sm sm:h-9 sm:px-4">
            <Link to="/auth?mode=signup">Get Started</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className={`${pageWidth} pb-8 pt-8 sm:pb-12 sm:pt-14`} aria-labelledby="landing-title">
      <div className="max-w-3xl">
        <h1 id="landing-title" className="text-3xl font-extrabold leading-[1.12] tracking-tight sm:text-5xl">
          Find AFIT lecture notes, past questions, and projects
        </h1>
        <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">
          Browse study materials by faculty, department, and course.
        </p>
        <Button asChild size="lg" className="mt-5 w-full gap-2 rounded-xl font-semibold sm:w-auto">
          <a href="#faculties">Browse Materials <ArrowRight aria-hidden="true" /></a>
        </Button>
      </div>
      <nav aria-label="Academic resources" className="mt-6 grid overflow-hidden rounded-xl border bg-card sm:grid-cols-3">
        {catalogLinks.map(({ title, to, icon: Icon }) => (
          <Link key={to} to={to} className="group flex min-h-12 items-center gap-3 border-b px-3 py-2 last:border-b-0 hover:bg-accent focus-visible:z-10 focus-visible:outline-primary sm:border-b-0 sm:border-r sm:px-4 sm:last:border-r-0">
            <Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-primary dark:text-red-400" />
            <span className="flex-1 text-sm font-semibold">{title}</span>
            <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" />
          </Link>
        ))}
      </nav>
    </section>
  );
}

function FacultyCard({ faculty }: { faculty: Faculty }) {
  const image = getFacultyBackground(faculty);
  return (
    <Link to={`/afit-pdfs/${faculty.slug}`} className="group flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card hover:border-primary/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
      <div className="aspect-[4/3] overflow-hidden bg-muted">
        {image ? (
          <img
            src={image}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full"
            style={{ objectFit: getTileImageSize(image) }}
          />
        ) : (
          <div className="grid h-full place-items-center text-muted-foreground">
            <Building2 aria-hidden="true" className="h-7 w-7" />
          </div>
        )}
      </div>
      <div className="flex flex-1 items-start gap-1.5 px-2.5 py-3 sm:px-4">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold leading-snug [overflow-wrap:anywhere] sm:text-base">{faculty.name}</h3>
          {typeof faculty.department_count === "number" && (
            <p className="mt-1 text-xs text-muted-foreground">
              {faculty.department_count} {faculty.department_count === 1 ? "department" : "departments"}
            </p>
          )}
        </div>
        <ArrowRight aria-hidden="true" className="mt-0.5 hidden h-4 w-4 shrink-0 text-primary sm:block" />
      </div>
    </Link>
  );
}

function FacultyGrid() {
  const { faculties, loading, error, refresh } = useFaculties();
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const filtered = faculties.filter((faculty) => faculty.name.toLowerCase().includes(term));

  return (
    <section id="faculties" tabIndex={-1} aria-labelledby="faculty-heading" className={`${pageWidth} scroll-mt-20 pb-10 sm:pb-14`}>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="faculty-heading" className="text-2xl font-bold tracking-tight sm:text-3xl">Browse faculties</h2>
        {faculties.length > 0 && (
          <label className="relative block sm:w-72">
            <span className="sr-only">Search faculties</span>
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)}
              placeholder="Search faculties" className="h-11 w-full rounded-lg border bg-card pl-9 pr-3 text-base focus:outline-none focus:ring-2 focus:ring-primary/50 sm:text-sm" />
          </label>
        )}
      </div>
      {loading && !faculties.length ? (
        <div role="status" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <span className="sr-only">Loading faculties</span>
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} aria-hidden="true" className="aspect-square animate-pulse rounded-xl border bg-muted motion-reduce:animate-none" />
          ))}
        </div>
      ) : filtered.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {filtered.map((faculty) => <FacultyCard key={faculty.id} faculty={faculty} />)}
        </div>
      ) : (
        <div className="rounded-xl border p-4 text-sm text-muted-foreground">
          {error ? "Couldn’t load faculties." : term ? "No faculties match your search." : "No faculties are available yet."}
          {error && <Button variant="link" onClick={() => void refresh()}>Try again</Button>}
          {!error && term && <Button variant="link" onClick={() => setSearch("")}>Clear search</Button>}
        </div>
      )}
    </section>
  );
}

function CourseGuide() {
  return (
    <section aria-labelledby="guide-heading" className={`${pageWidth} pb-10 sm:pb-14`}>
      <div className="rounded-xl border bg-card p-4 sm:p-6">
        <h2 id="guide-heading" className="text-xl font-bold tracking-tight">Find your course materials</h2>
        <ol className="mt-4 grid gap-2 sm:grid-cols-3">
          <li className="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm"><Building2 aria-hidden="true" className="h-4 w-4 text-primary dark:text-red-400" />Choose your department</li>
          <li className="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm"><GraduationCap aria-hidden="true" className="h-4 w-4 text-primary dark:text-red-400" />Pick a level and semester</li>
          <li className="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm"><BookOpen aria-hidden="true" className="h-4 w-4 text-primary dark:text-red-400" />Open your course</li>
        </ol>
        <p className="mt-3 text-sm text-muted-foreground">Sign in with your student account to access AFIT materials.</p>
      </div>
    </section>
  );
}

function ContributeSection() {
  return (
    <section aria-labelledby="contribution-heading" className={`${pageWidth} pb-10 sm:pb-14`}>
      <div className="overflow-hidden rounded-xl border bg-card sm:grid sm:grid-cols-2">
        <div className="flex flex-col items-start justify-center p-4 sm:p-8">
          <h2 id="contribution-heading" className="text-xl font-bold tracking-tight sm:text-2xl">Share study materials</h2>
          <p className="mt-2 text-sm text-muted-foreground">Help other students find the notes and past questions they need.</p>
          <Button asChild className="mt-4 gap-2 rounded-lg">
            <Link to="/contribute"><Upload aria-hidden="true" />Contribute Materials</Link>
          </Button>
        </div>
        <img src="/landing-study-desk.webp" alt="" loading="lazy" decoding="async" width="750" height="500"
          className="h-36 w-full object-cover sm:h-full sm:max-h-72" />
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t bg-card/40">
      <div className={`${pageWidth} space-y-4 py-6`}>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <Link to="/" className="font-bold">PDFNest</Link>
          <p className="text-sm text-muted-foreground">AFIT Academic Library</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-4 gap-y-3 text-sm text-muted-foreground">
          {catalogLinks.map(({ title, to }) => <Link key={to} to={to} className="hover:text-foreground">{title}</Link>)}
          <Link to="/terms" className="hover:text-foreground">Terms</Link>
          <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
        </nav>
        <p className="text-xs text-muted-foreground">Made by Nexel in collaboration with AFIT Digital Market.</p>
      </div>
    </footer>
  );
}

export default function LandingPage() {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);

  // Redirect logged-in users straight to dashboard before showing the landing UI
  useEffect(() => {
    if (isRecoveryRedirectInProgress()) {
      setChecking(false);
      return;
    }

    let isMounted = true;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!isMounted) return;
      if (isRecoveryRedirectInProgress()) {
        setChecking(false);
        return;
      }
      if (session) {
        navigate("/dashboard", { replace: true });
      } else {
        setChecking(false);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [navigate]);

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-7 h-7 border-2 border-muted-foreground/20 border-t-foreground rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground [--primary:0_72%_45%] [--primary-foreground:0_0%_100%]">
      <Nav />
      <main>
        <Hero />
        <FacultyGrid />
        <CourseGuide />
        <ContributeSection />
      </main>
      <Footer />
    </div>
  );
}

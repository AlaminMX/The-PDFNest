import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useDepartments } from "@/hooks/useDepartments";
import { useFaculties } from "@/hooks/useFaculties";

export function CatalogContributionForm() {
  const { departments } = useDepartments({ visibleOnly: true });
  const { faculties } = useFaculties();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState("course");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const value = (key: string) => String(fields.get(key) ?? "").trim();
    const courses = value("courses").split(/\r?\n/).filter((line) => line.trim()).map((line) => {
      const [code, name, units] = line.split("|").map((part) => part.trim());
      return { code, name, credit_units: Number(units || 3) };
    });
    if (courses.length > 100 || new Set(courses.map(({ code }) => code.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^AFIT/, ""))).size !== courses.length) {
      toast.error("Enter up to 100 courses with unique codes.");
      return;
    }
    if ((kind === "course" && !courses.length) || courses.some(({ code, name, credit_units }) =>
      !/^[a-z0-9][a-z0-9 -]{1,29}$/i.test(code) || !name || name.length > 200 || !Number.isInteger(credit_units) || credit_units < 1 || credit_units > 10
    )) {
      toast.error("Enter each course as code | title | credit units.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.from("catalog_contributions").insert({
        department_id: kind === "course" ? value("department") : null,
        faculty_id: kind === "department" ? value("faculty") : null,
        department_name: kind === "department" ? value("name") : null,
        level: Number(value("level")),
        semester: value("semester"),
        courses,
      });
      if (error) throw error;
      form.reset();
      setOpen(false);
      toast.success("Catalog contribution submitted for admin review.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not submit the catalog contribution.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-lg border p-4">
      <Button type="button" variant="outline" onClick={() => setOpen(!open)} aria-expanded={open}>
        Suggest courses or a department
      </Button>
      {open && (
        <form onSubmit={submit} className="mt-4 grid gap-3 text-sm">
          <label>Contribution type
            <select className="block w-full rounded border bg-background p-2" value={kind} onChange={(event) => setKind(event.target.value)}>
              <option value="course">Courses in an existing department</option>
              <option value="department">New department</option>
            </select>
          </label>
          {kind === "department" ? (
            <>
              <label>Faculty
                <select name="faculty" required defaultValue="" className="block w-full rounded border bg-background p-2">
                  <option value="" disabled>Select faculty</option>
                  {faculties.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
              <label>Department name
                <input name="name" required maxLength={120} className="block w-full rounded border bg-background p-2" />
              </label>
            </>
          ) : (
            <label>Department
              <select name="department" required defaultValue="" className="block w-full rounded border bg-background p-2">
                <option value="" disabled>Select department</option>
                {departments.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
          )}
          <div className="grid grid-cols-2 gap-2">
            <label>Course level
              <select name="level" className="block w-full rounded border bg-background p-2">
                {[100, 200, 300, 400, 500].map((level) => <option key={level} value={level}>{level} Level</option>)}
              </select>
            </label>
            <label>Course semester
              <select name="semester" className="block w-full rounded border bg-background p-2">
                <option value="first">First Semester</option>
                <option value="second">Second Semester</option>
              </select>
            </label>
          </div>
          <label>Courses {kind === "department" && "(optional)"}
            <textarea name="courses" required={kind === "course"} rows={4} maxLength={25000} className="block w-full rounded border bg-background p-2" placeholder="PHY107 | General Practical Physics I | 1" />
            <span className="text-muted-foreground">One course per line. Credit units default to 3 when omitted.</span>
          </label>
          <Button disabled={busy}>{busy ? "Submitting…" : "Submit for review"}</Button>
        </form>
      )}
    </section>
  );
}

export function CatalogContributionReview() {
  const [rows, setRows] = useState<CatalogRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const { departments } = useDepartments();
  const { faculties } = useFaculties({ includeHidden: true });

  useEffect(() => {
    let current = true;
    void (async () => {
      const { data, error: fetchError } = await supabase.rpc("pending_catalog_contributions");
      if (!current) return;
      setError(Boolean(fetchError));
      setRows((data ?? []) as unknown as CatalogRequest[]);
      setLoading(false);
    })();
    return () => { current = false; };
  }, []);

  async function review(id: string, approve: boolean) {
    setReviewing(id);
    try {
      const { error: reviewError } = await supabase.rpc("review_catalog_contribution", { request_id: id, approve });
      if (reviewError) {
        toast.error(reviewError.message);
        return;
      }
      setRows((previous) => previous.filter((row) => row.id !== id));
      toast.success(approve ? "Catalog contribution approved." : "Catalog contribution rejected.");
    } finally {
      setReviewing(null);
    }
  }

  return (
    <section className="space-y-3 rounded-lg border p-4">
      <h2 className="font-semibold">Pending catalog contributions</h2>
      {loading && <p>Loading…</p>}
      {error && <p role="alert">Could not load catalog contributions.</p>}
      {!loading && !error && rows.length === 0 && <p>No catalog contributions pending.</p>}
      {rows.map((row) => (
        <article key={row.id} className="space-y-2 rounded border p-3 text-sm">
          <h3 className="font-medium">{row.department_name
            ? `New department: ${row.department_name} · ${faculties.find(({ id }) => id === row.faculty_id)?.name ?? "Unknown faculty"}`
            : departments.find(({ id }) => id === row.department_id)?.name ?? "Unknown department"}</h3>
          <p>Submitted by {row.submitter_name ?? "Unknown"} · {row.submitter_department ?? "Department unavailable"} · {new Date(row.created_at).toLocaleString()}</p>
          {row.courses.length > 0 && (
            <>
              <p>{row.level} Level · {row.semester === "first" ? "First" : "Second"} Semester</p>
              <ul className="list-disc pl-5">{row.courses.map((course) => (
                <li key={course.code}>{course.code} — {course.name} ({course.credit_units} units)</li>
              ))}</ul>
            </>
          )}
          <div className="flex gap-2">
            <Button size="sm" disabled={reviewing !== null} onClick={() => void review(row.id, true)}>Approve</Button>
            <Button size="sm" variant="outline" disabled={reviewing !== null} onClick={() => void review(row.id, false)}>Reject</Button>
          </div>
        </article>
      ))}
    </section>
  );
}

interface CatalogRequest {
  id: string;
  department_id: string | null;
  faculty_id: string | null;
  department_name: string | null;
  level: number;
  semester: string;
  courses: { code: string; name: string; credit_units: number }[];
  created_at: string;
  submitter_name: string | null;
  submitter_department: string | null;
}

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";

interface Props {
  departmentId: string;
  departmentName: string;
  levels: readonly number[];
  existingCodes: string[];
  onClose: () => void;
  onCreated: (level: number) => void;
}

const codeKey = (code: string) => code.toUpperCase().replace(/\s+/g, "").replace(/^AFIT-/, "");

function parseCourses(text: string, existingCodes: string[]) {
  const seen = new Set(existingCodes.map(codeKey));
  const courses: { code: string; name: string; credit_units: number }[] = [];
  const skipped: string[] = [];
  const errors: string[] = [];

  text.split(/\r?\n/).forEach((line, index) => {
    if (!line.trim()) return;
    const [rawCode, name, units, extra] = line.split("|").map((field) => field.trim());
    const code = rawCode.toUpperCase().replace(/\s+/g, " ");
    const creditUnits = units === undefined ? 3 : Number(units);
    if (!/^[A-Z0-9][A-Z0-9 -]*$/.test(code) || !name || extra !== undefined ||
      (units !== undefined && !/^\d+$/.test(units)) || creditUnits > 20) {
      errors.push(`Line ${index + 1}: enter a course code, title, and optional credit units from 0 to 20.`);
      return;
    }

    const key = codeKey(code);
    if (seen.has(key)) {
      skipped.push(code);
      return;
    }
    seen.add(key);
    courses.push({ code, name, credit_units: creditUnits });
  });

  return { courses, skipped, errors };
}

export function AdminBulkCoursesDialog({
  departmentId, departmentName, levels, existingCodes, onClose, onCreated,
}: Props) {
  const [text, setText] = useState("");
  const [level, setLevel] = useState(levels[0]);
  const [semester, setSemester] = useState("first");
  const [saving, setSaving] = useState(false);
  const { courses, skipped, errors } = parseCourses(text, existingCodes);

  async function createCourses(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || errors.length || !courses.length || !levels.includes(level)) return;

    setSaving(true);
    try {
      const { data: currentCourses, error: lookupError } = await supabase
        .from("courses")
        .select("code")
        .eq("department_id", departmentId);
      if (lookupError) {
        toast.error("Could not check existing courses. Try again before importing.");
        return;
      }

      const latest = parseCourses(text, [
        ...existingCodes,
        ...currentCourses.map((course) => course.code),
      ]);
      if (!latest.courses.length) {
        toast.info("All course codes are already in this department.");
        onCreated(level);
        onClose();
        return;
      }

      const { data, error } = await supabase
        .from("courses")
        .upsert(
          latest.courses.map((course) => ({
            ...course,
            department_id: departmentId,
            level,
            semester,
            status: "approved",
          })),
          { onConflict: "department_id,code", ignoreDuplicates: true },
        )
        .select("id");
      if (error) {
        toast.error(error.message);
        return;
      }

      const added = data.length;
      const skippedCount = latest.skipped.length + latest.courses.length - added;
      toast.success(`Created ${added} ${added === 1 ? "course" : "courses"}.` +
        (skippedCount ? ` Skipped ${skippedCount} duplicate ${skippedCount === 1 ? "row" : "rows"}.` : ""));
      onCreated(level);
      onClose();
    } catch {
      toast.error("Could not create courses. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Bulk add courses</DialogTitle>
          <DialogDescription>
            Create courses directly in {departmentName}. Each row uses code | title | credit units.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={createCourses} className="space-y-4">
          <fieldset disabled={saving} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-2 text-sm font-medium">
                Level
                <select className="rounded-md border bg-background p-2" value={level} onChange={(event) => setLevel(Number(event.target.value))}>
                  {levels.map((option) => <option key={option} value={option}>{option} Level</option>)}
                </select>
              </label>
              <label className="grid gap-2 text-sm font-medium">
                Semester
                <select className="rounded-md border bg-background p-2" value={semester} onChange={(event) => setSemester(event.target.value)}>
                  <option value="first">First Semester</option>
                  <option value="second">Second Semester</option>
                </select>
              </label>
            </div>
            <div className="space-y-2">
              <Label htmlFor="bulk-course-list">Course list</Label>
              <Textarea id="bulk-course-list" rows={8} value={text} className="font-mono"
                placeholder="PHY107 | General Practical Physics I | 1"
                onChange={(event) => setText(event.target.value)} />
              <p className="text-sm text-muted-foreground">Use one course per line. Omitted credit units default to 3.</p>
            </div>
          </fieldset>
          {text.trim() && (
            <div className="space-y-2 text-sm" aria-live="polite">
              {errors.length > 0 ? (
                <ul className="list-disc space-y-1 pl-5 text-destructive">
                  {errors.map((error) => <li key={error}>{error}</li>)}
                </ul>
              ) : <p>{courses.length} ready to create</p>}
              {skipped.length > 0 && (
                <p className="break-words text-muted-foreground">Duplicate codes skipped: {skipped.join(", ")}</p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
            <Button disabled={saving || !!errors.length || !courses.length}>
              {saving ? "Creating…" : `Create ${courses.length} ${courses.length === 1 ? "course" : "courses"}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

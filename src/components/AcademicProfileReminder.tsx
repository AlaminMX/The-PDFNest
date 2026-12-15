import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@/integrations/supabase/types";
import type { AcademicProfile } from "@/hooks/useAcademicProfile";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function AcademicProfileReminder({ userId, profile }: { userId: string; profile: AcademicProfile }) {
  const [open, setOpen] = useState(false);
  const [student, setStudent] = useState(profile.is_student === true || profile.department_id ? "yes" : "");
  const [departmentId, setDepartmentId] = useState("");
  const [level, setLevel] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const queryClient = useQueryClient();
  const missingDepartment = !profile.department_id;
  const missingLevel = profile.level == null;
  const askStatus = profile.is_student == null && missingDepartment;
  const departments = useQuery({
    queryKey: ["academic-reminder-departments"],
    enabled: open && student === "yes" && missingDepartment,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from("departments")
        .select("id, name, faculty_id").eq("is_visible", true).order("name").abortSignal(signal);
      if (error) throw error;
      return data;
    },
  });
  const department = departments.data?.find((item) => item.id === departmentId);
  const requiresDepartment = student === "yes" && missingDepartment;
  const requiresLevel = student === "yes" && missingLevel;
  const canSave = student !== "" && (!requiresDepartment || !!department) && (!requiresLevel || !!level);

  if ((profile.is_student === false && missingDepartment) || (!askStatus && !missingDepartment && !missingLevel)) return null;

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSave || saving) return;
    const update: TablesUpdate<"profiles"> = {};
    if (askStatus) update.is_student = student === "yes";
    if (requiresDepartment && department) {
      update.department_id = department.id;
      update.faculty_id = department.faculty_id;
    }
    if (requiresLevel) update.level = Number(level);

    setSaving(true);
    setError(false);
    try {
      let request = supabase.from("profiles").update(update).eq("id", userId);
      if (askStatus) request = request.is("is_student", null);
      if (requiresDepartment) request = request.is("department_id", null);
      if (requiresLevel) request = request.is("level", null);
      const { data, error } = await request.select("is_student, department_id, level").maybeSingle();
      if (error) throw error;
      if (data) queryClient.setQueryData(["academic-profile", userId], data);
      else await queryClient.invalidateQueries({ queryKey: ["academic-profile", userId] });
      setOpen(false);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  };

  const selectClass = "block h-10 w-full rounded-md border bg-background px-2";
  const missingDetails = missingDepartment && missingLevel ? "department and level" : missingDepartment ? "department" : "level";
  return (
    <aside className="flex flex-wrap items-center justify-between gap-2 border-b bg-primary/5 px-4 py-2">
      <p className="text-sm">{askStatus ? "Confirm your student status." : `Complete your profile by adding your ${missingDetails}.`}</p>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Complete profile</Button>
      <Dialog open={open} onOpenChange={(value) => { if (!saving) setOpen(value); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Complete your academic profile</DialogTitle>
            <DialogDescription>Choose the details that apply to you.</DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            {askStatus && (
              <div className="space-y-1 text-sm">
                <label htmlFor="academic-student">Are you a student?</label>
                <select id="academic-student" className={selectClass} value={student} onChange={(event) => setStudent(event.target.value)} required>
                  <option value="">Select an answer</option>
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                </select>
              </div>
            )}
            {requiresDepartment && (
              <div className="space-y-1 text-sm">
                <label htmlFor="academic-department">Department</label>
                <select id="academic-department" className={selectClass} value={departmentId} onChange={(event) => setDepartmentId(event.target.value)} disabled={!departments.data} required>
                  <option value="">{departments.isPending ? "Loading departments…" : "Select a department"}</option>
                  {departments.data?.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </select>
              </div>
            )}
            {requiresDepartment && departments.isError && (
              <Button type="button" variant="outline" onClick={() => void departments.refetch()}>Retry loading departments</Button>
            )}
            {requiresLevel && (
              <div className="space-y-1 text-sm">
                <label htmlFor="academic-level">Level</label>
                <select id="academic-level" className={selectClass} value={level} onChange={(event) => setLevel(event.target.value)} required>
                  <option value="">Select your level</option>
                  {[100, 200, 300, 400, 500].map((value) => <option key={value} value={value}>{value} Level</option>)}
                </select>
              </div>
            )}
            {error && <p role="alert" className="text-sm text-destructive">Couldn’t save your details. Try again.</p>}
            <Button type="submit" disabled={!canSave || saving}>{saving ? "Saving…" : "Save details"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </aside>
  );
}

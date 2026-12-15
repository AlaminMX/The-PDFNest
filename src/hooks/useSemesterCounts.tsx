import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

interface SemesterCountItem {
  courses: number;
  notes: number;
}

interface SemesterCounts {
  [semester: string]: SemesterCountItem;
}

const EMPTY_COUNTS: SemesterCounts = {
  first: { courses: 0, notes: 0 },
  second: { courses: 0, notes: 0 },
};

export function useSemesterCounts(departmentId?: string, level?: number) {
  const [counts, setCounts] = useState<SemesterCounts>(EMPTY_COUNTS);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!departmentId) {
      setCounts(EMPTY_COUNTS);
      setFailed(false);
      setLoading(false);
      return;
    }

    const controller = new AbortController();

    const fetchSemesterCounts = async () => {
      setLoading(true);
      setFailed(false);

      try {
        let query = supabase.from("courses_with_note_counts").select("semester,note_count")
          .eq("department_id", departmentId);
        if (typeof level === "number" && !Number.isNaN(level)) query = query.eq("level", level);

        const { data, error } = await query.abortSignal(controller.signal);
        if (error) throw new Error(error.message);
        if (controller.signal.aborted) return;

        const nextCounts: SemesterCounts = {
          first: { courses: 0, notes: 0 },
          second: { courses: 0, notes: 0 },
        };

        for (const row of data ?? []) {
          const semesterKey = row.semester === "second" ? "second" : "first";
          const noteCount = Number(row.note_count ?? 0);

          nextCounts[semesterKey].courses += 1;
          nextCounts[semesterKey].notes += Number.isFinite(noteCount) ? noteCount : 0;
        }

        setCounts(nextCounts);
      } catch (err) {
        if (controller.signal.aborted) return;

        console.error("Error fetching semester counts:", err);
        setCounts(EMPTY_COUNTS);
        setFailed(true);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    fetchSemesterCounts();

    return () => controller.abort();
  }, [departmentId, level]);

  return { counts, loading, failed };
}

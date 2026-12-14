import { supabase } from "@/integrations/supabase/client";
import { activeUserMetrics, downloadAnalyticsCsv, shiftDay, type ActiveUserWindows } from "@/lib/adminIntelligence";

const pageSize = 500;

async function readPages<T>(readPage: (offset: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await readPage(offset);
    if (error) throw error;
    if (!data?.length) return rows;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

export async function exportAdminActivity(snapshot: ActiveUserWindows) {
  const start = shiftDay(snapshot.report_day, -29);
  const from = `${start}T00:00:00+01:00`;
  const [events, sessions] = await Promise.all([
    readPages((offset) => supabase.from("user_activity_logs")
      .select("id, user_id, activity_type, created_at")
      .gte("created_at", from).lte("created_at", snapshot.as_of)
      .order("created_at").order("id").range(offset, offset + pageSize - 1)),
    readPages((offset) => supabase.from("user_sessions")
      .select("id, user_id, login_at")
      .gte("login_at", from).lte("login_at", snapshot.as_of)
      .order("login_at").order("id").range(offset, offset + pageSize - 1)),
  ]);
  const rows = [
    ...events.map((event) => ({ time: event.created_at, account: event.user_id, type: "Activity log", name: event.activity_type })),
    ...sessions.map((session) => ({ time: session.login_at, account: session.user_id, type: "Session", name: "Session started" })),
  ].sort((a, b) => Date.parse(b.time ?? "") - Date.parse(a.time ?? ""));

  downloadAnalyticsCsv(`pdfnest-activity-${start}-${snapshot.report_day}.csv`,
    ["Report start (Lagos)", "Report end (Lagos)", "Snapshot timestamp", "Record type", "Name", "Timestamp", "Account ID", "Count"],
    [
      ...activeUserMetrics.map(([key, label]) => [start, snapshot.report_day, snapshot.as_of, "Summary", label, null, null, snapshot[key]]),
      ...rows.map(({ time, account, type, name }) => [start, snapshot.report_day, snapshot.as_of, type, name, time, account, null]),
    ]);
}

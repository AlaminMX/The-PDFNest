import type { Database } from "@/integrations/supabase/types";

export type ActiveUserWindows = Database["public"]["Functions"]["admin_active_user_windows"]["Returns"][number];

export const activeUserMetrics = [
  ["daily", "Daily active users (DAU)", "Today since midnight in Lagos."],
  ["weekly", "Weekly active users (WAU)", "Seven calendar days including today in Lagos."],
  ["monthly", "Monthly active users (MAU)", "Thirty calendar days including today in Lagos."],
] as const;

export const activeUserDefinition = "Counts distinct accounts with recorded activity or a session start, including administrators.";

export type Grain = "day" | "week" | "month";

type Distribution = { name: string; users: number };
export type AnalyticsReport = {
  period: { start: string; end: string; previous_start: string; previous_end: string; timezone: string };
  coverage_start: string | null;
  available_levels: number[];
  users: { registered: number; today: number; week: number; month: number };
  active_windows: ActiveUserWindows | null;
  segments: {
    new_users: number; previous_users: number; active: number; inactive: number;
    highly_engaged: number; returning: number; new_active: number; one_day_active: number;
    multiple_days_active: number; never_active: number; never_uploaded: number;
    no_activity_after_upload: number; activities: number;
  };
  segment_departments: { department: string; segment: string; users: number }[];
  series: { day: string; registrations: number; cumulative: number; events: number | null; active: number | null; uploads: number; bytes: number }[];
  departments: (Distribution & { new_users: number; previous_users: number })[];
  faculties: Distribution[];
  levels: Distribution[];
  features: { name: string; events: number; users: number }[];
  most_active: { account: string; department: string; level: number | null; events: number; days: number }[];
  retention: { cohort: string; label: string; cohort_size: number; eligible: number; retained: number }[];
  documents: { retained: number; period_uploads: number; bytes: number; average_size: number | null; downloads: number; all_downloads: number };
  document_groups: { category: string; name: string; uploads: number; bytes: number }[];
  document_downloads: { title: string; course: string | null; kind: string; downloads: number }[];
};

const DAY_MS = 86_400_000;

export function lagosToday() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts();
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function shiftDay(day: string, count: number) {
  return new Date(Date.parse(day) + count * DAY_MS).toISOString().slice(0, 10);
}

export function startOfTrailingYear(day: string) {
  const end = new Date(Date.parse(day));
  const year = end.getUTCFullYear() - 1;
  const month = end.getUTCMonth();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const anniversary = new Date(Date.UTC(year, month, Math.min(end.getUTCDate(), daysInMonth)));
  return shiftDay(anniversary.toISOString().slice(0, 10), 1);
}

export function percentChange(current: number, previous: number) {
  return previous > 0 ? (current - previous) / previous * 100 : null;
}

export function downloadAnalyticsCsv(filename: string, columns: string[], rows: (string | number | null)[][]) {
  const csv = [columns, ...rows].map((row) => row.map((value) => {
    let text = value === null ? "" : String(value);
    // Spreadsheet apps can execute formula-like strings in CSV cells.
    if (typeof value === "string" && /^[\s\p{Cc}]*[=+@-]/u.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }).join(",")).join("\r\n");
  downloadReport(filename, new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
}

export function downloadReport(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

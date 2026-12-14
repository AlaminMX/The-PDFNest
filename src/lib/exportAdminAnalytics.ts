import {
  activeUserDefinition,
  activeUserMetrics,
  downloadAnalyticsCsv,
  type AnalyticsReport,
  type Grain,
} from "@/lib/adminIntelligence";

type Cell = string | number | null;
type Fields = Record<string, Cell>;

export function exportAdminAnalytics(
  report: AnalyticsReport,
  filters: { departmentId: string | null; departmentName: string | null; level: number | null; grain: Grain },
) {
  const { period, active_windows: active } = report;
  const rows: Cell[][] = [];
  const addFields = (section: string, record: number, fields: Fields) => {
    for (const [field, value] of Object.entries(fields)) {
      rows.push([period.start, period.end, period.timezone, section, record, field, value]);
    }
  };
  const addRecords = (section: string, records: Fields[]) => {
    records.forEach((fields, index) => addFields(section, index + 1, fields));
  };

  addFields("Report metadata", 1, {
    previous_start: period.previous_start,
    previous_end: period.previous_end,
    coverage_start: report.coverage_start,
    department_id: filters.departmentId,
    department: filters.departmentName,
    level: filters.level,
    grain: filters.grain,
    available_levels: report.available_levels.join(", "),
  });
  addFields("Active users", 1, {
    as_of: active?.as_of ?? null,
    report_day: active?.report_day ?? null,
    definition: activeUserDefinition,
  });
  for (const [key, label] of activeUserMetrics) {
    addFields("Active users", 1, { [label]: active?.[key] ?? null });
  }
  addFields("Users", 1, report.users);
  addFields("Segments", 1, report.segments);
  addFields("Documents", 1, report.documents);

  addRecords("Daily, weekly, or monthly series", report.series);
  addRecords("Departments", report.departments);
  addRecords("Faculties", report.faculties);
  addRecords("Levels", report.levels);
  addRecords("Segments by department", report.segment_departments);
  addRecords("Feature usage", report.features);
  addRecords("Most active accounts", report.most_active.map(({ department, level, events, days }) => (
    { department, level, events, days }
  )));
  addRecords("Retention", report.retention);
  addRecords("Document groups", report.document_groups);
  addRecords("Document downloads", report.document_downloads);

  downloadAnalyticsCsv(`pdfnest-analytics-${period.start}-${period.end}.csv`,
    ["Report start", "Report end", "Timezone", "Section", "Record", "Field", "Value"],
    rows);
}

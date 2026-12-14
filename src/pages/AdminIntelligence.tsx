import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChartNoAxesCombined, Download, RefreshCw } from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { AdminShell } from "@/components/AdminShell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDepartments } from "@/hooks/useDepartments";
import { supabase } from "@/integrations/supabase/client";
import { useAdminActiveUsers } from "@/hooks/useAdminActiveUsers";
import { activeUserDefinition, activeUserMetrics, downloadReport, downloadAnalyticsCsv, lagosToday, percentChange, shiftDay, startOfTrailingYear, type AnalyticsReport, type Grain } from "@/lib/adminIntelligence";

const number = new Intl.NumberFormat("en-NG");
const display = (value: number | null) => value === null ? "Unavailable" : number.format(value);
const colors = ["#2563eb", "#0f766e", "#a855f7", "#d97706", "#db2777", "#0891b2"];
const windows = ["Day 1", "Day 7", "Day 30", "Week 2", "Month 2"];
const segmentNames = ["New", "Active", "Highly engaged", "Inactive", "Returning", "Never active", "No recorded upload", "No activity after last upload"];
const selectClass = "h-10 rounded-md border border-input bg-background px-3 text-sm";
const PAGE_SIZE = 15;

function bytes(value: number | null) {
  if (value === null) return "Unavailable";
  if (value === 0) return "0 B";
  const scales = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(Math.floor(Math.log(Math.max(1,value)) / Math.log(1024)), scales.length - 1);
  return `${(value / 1024 ** index).toLocaleString("en-NG", { maximumFractionDigits: 1 })} ${scales[index]}`;
}

function MetricGrid({ metrics }: { metrics: [string, string | number | null, string][] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map(([label, value, detail]) => (
        <Card key={label} className="space-y-1 p-4">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <p className="text-2xl font-semibold tabular-nums">{typeof value === "string" ? value : display(value)}</p>
          <p className="text-xs text-muted-foreground">{detail}</p>
        </Card>
      ))}
    </div>
  );
}

function Panel({ title, detail, children }: { title: string; detail?: string; children: ReactNode }) {
  return (
    <Card className="min-w-0 space-y-3 p-4 md:p-5">
      <div><h2 className="font-semibold">{title}</h2>{detail && <p className="text-sm text-muted-foreground">{detail}</p>}</div>
      {children}
    </Card>
  );
}

function ReportTable({ label, columns, rows }: { label: string; columns: string[]; rows: (string | number | null)[][] }) {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<{ index: number; descending: boolean } | null>(null);
  const [page, setPage] = useState(0);
  const filtered = rows.filter((row) => row.some((value) => String(value ?? "").toLowerCase().includes(search.trim().toLowerCase())));
  if (sort) {
    filtered.sort((a, b) => {
      const left = a[sort.index];
      const right = b[sort.index];
      const order = typeof left === "number" && typeof right === "number" ? left - right
        : String(left ?? "").localeCompare(String(right ?? ""), undefined, { numeric: true });
      return sort.descending ? -order : order;
    });
  }
  const shownPage = Math.min(page, Math.max(0, Math.ceil(filtered.length / PAGE_SIZE) - 1));
  return (
    <div className="space-y-3">
      <Input className="max-w-xs" aria-label={`Search ${label}`} placeholder={`Search ${label}`} value={search}
        onChange={(event) => { setSearch(event.target.value); setPage(0); }} />
      <div className="overflow-x-auto">
        <table className="w-full min-w-max text-left text-sm">
          <caption className="sr-only">{label}</caption>
          <thead className="border-b text-muted-foreground"><tr>
            {columns.map((column, index) => (
              <th key={column} scope="col" className="px-2 py-2 font-medium"
                aria-sort={sort?.index === index ? (sort.descending ? "descending" : "ascending") : "none"}>
                <button type="button" className="hover:text-foreground" onClick={() => { setSort({ index, descending: sort?.index === index ? !sort.descending : false }); setPage(0); }}>{column}</button>
              </th>
            ))}
          </tr></thead>
          <tbody>{filtered.slice(shownPage * PAGE_SIZE, (shownPage + 1) * PAGE_SIZE).map((row, index) => (
            <tr key={index} className="border-b last:border-0">{row.map((value, cell) => (
              <td className="px-2 py-2 tabular-nums" key={cell}>{typeof value === "number" ? number.format(value) : value ?? "—"}</td>
            ))}</tr>
          ))}</tbody>
        </table>
      </div>
      {!filtered.length && <p className="text-sm text-muted-foreground">No matching records.</p>}
      {filtered.length > PAGE_SIZE && (
        <div className="flex items-center justify-between gap-2 text-sm">
          <span>{shownPage * PAGE_SIZE + 1}–{Math.min(filtered.length, (shownPage + 1) * PAGE_SIZE)} of {filtered.length}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={!shownPage} onClick={() => setPage(shownPage - 1)}>Previous</Button>
            <Button size="sm" variant="outline" disabled={(shownPage + 1) * PAGE_SIZE >= filtered.length} onClick={() => setPage(shownPage + 1)}>Next</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Trend({ data, lines }: {
  data: AnalyticsReport["series"];
  lines: { key: Exclude<keyof AnalyticsReport["series"][number], "day">; name: string }[];
}) {
  return (
    <div className="h-64 min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} accessibilityLayer margin={{ left: 0, right: 16, top: 8 }}>
          <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey="day" minTickGap={28} tick={{ fontSize: 11 }} tickFormatter={(day: string) => day.slice(5)} />
          <YAxis allowDecimals={false} width={42} tick={{ fontSize: 11 }} />
          <Tooltip />
          <Legend />
          {lines.map(({ key, name }, index) => (
            <Line key={key} type="monotone" dataKey={key} name={name} stroke={colors[index]} strokeWidth={2} dot={data.length === 1} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function DistributionPanel({ title, rows }: { title: string; rows: { name: string; users: number }[] }) {
  const chartRows = rows.slice(0, 5);
  const remaining = rows.slice(5).reduce((total, row) => total + row.users, 0);
  const slices = remaining > 0 ? [...chartRows, { name: "Other categories", users: remaining }] : chartRows;
  return (
    <Panel title={title}>
      {slices.some(({ users }) => users > 0) && (
        <div className="h-52 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart accessibilityLayer>
              <Pie data={slices} dataKey="users" nameKey="name" innerRadius={40} outerRadius={66}>
                {slices.map(({ name }, index) => <Cell key={name} fill={colors[index]} />)}
              </Pie>
              <Tooltip /><Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      )}
      <ReportTable label={title.toLowerCase()} columns={["Name", "Users"]} rows={rows.map((row) => [row.name, row.users])} />
    </Panel>
  );
}

function Retention({ rows }: { rows: AnalyticsReport["retention"] }) {
  const cohorts = [...new Set(rows.map(({ cohort }) => cohort))];
  return (
    <Panel title="Registration cohort retention" detail="Day 1, 7 and 30 use exact days. Week 2 covers days 7–13 and Month 2 covers days 30–59. Only completed windows within the reporting range and recorded history qualify.">
      {cohorts.length === 0 ? <p className="text-sm text-muted-foreground">No registration cohorts in this period.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-max text-sm">
            <thead className="border-b text-left"><tr>
              {["Cohort", "Registrations", ...windows].map((label) => <th className="p-2" key={label} scope="col">{label}</th>)}
            </tr></thead>
            <tbody>{cohorts.map((cohort) => {
              const cells = rows.filter((row) => row.cohort === cohort);
              return (
                <tr className="border-b last:border-0" key={cohort}>
                  <th scope="row" className="p-2 text-left font-medium">{cohort.slice(0, 7)}</th>
                  <td className="p-2">{cells[0].cohort_size}</td>
                  {windows.map((label) => {
                    const cell = cells.find((item) => item.label === label);
                    const rate = cell?.eligible ? cell.retained / cell.eligible : null;
                    return (
                      <td className="p-1" key={label}><div className="rounded px-2 py-1 tabular-nums"
                        style={rate !== null ? { backgroundColor: `hsl(var(--primary) / ${0.05 + rate * 0.28})` } : undefined}>
                        {rate === null ? <span className="text-muted-foreground">Unavailable</span> : (
                          <>{Math.round(rate * 100)}% <span className="text-xs text-muted-foreground">({cell?.retained}/{cell?.eligible})</span></>
                        )}
                      </div></td>
                    );
                  })}
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function Reports({ report }: { report: AnalyticsReport }) {
  const { period, users, segments, documents, active_windows: active, coverage_start: coverage } = report;
  const [segment, setSegment] = useState("Active");
  const [documentGroup, setDocumentGroup] = useState("Course");
  const hasPeriodActivityCoverage = coverage !== null && coverage <= period.end;
  const unavailable = (value: number) => hasPeriodActivityCoverage ? value : null;
  const currentWindowValue = (value: number) => coverage ? value : null;
  const growth = percentChange(segments.new_users, segments.previous_users);
  const metricRows: [string, string | number | null, string][] = [
    ["Registered users", users.registered, "Current accounts matching the academic filters."],
    ["New today", users.today, "Sign-ups since midnight in Lagos."],
    ["New this week", users.week, "Sign-ups since Monday in Lagos."],
    ["New this month", users.month, "Sign-ups since the first of the month."],
    ...activeUserMetrics.map(([key, label, detail]): [string, number | null, string] => [label, active?.[key] ?? null, detail]),
    ["Inactive users", unavailable(segments.inactive), "Accounts with no recorded activity in the selected period."],
    ["Recorded activities", unavailable(segments.activities), "Recognized successful activity events in the selected period."],
    ["Activities per active user", hasPeriodActivityCoverage && segments.active ? (segments.activities / segments.active).toFixed(1) : null, "Selected period."],
    ["Returning users", unavailable(segments.returning), "Active in the selected period and registered earlier."],
    ["New active users", unavailable(segments.new_active), "Registered and active in the selected period."],
    ["Documents in inventory", documents.retained, "Current personal and published document records."],
    ["Recorded downloads", currentWindowValue(documents.all_downloads), "All recorded download events for matching accounts."],
    ["Document storage", bytes(documents.bytes), "Known bytes for distinct retained storage paths."],
    ["Average upload size", bytes(documents.average_size), "Retained documents added during the selected period."],
  ];

  function exportReport(kind: "overview" | "users" | "documents") {
    const metadata = ["Start", "End", "Timezone"];
    const range = [period.start, period.end, period.timezone];
    const file = `pdfnest-${kind}-${period.start}-${period.end}.csv`;
    if (kind === "overview") {
      downloadAnalyticsCsv(file, [...metadata, "Metric", "Value", "Definition"], metricRows.map((row) => [...range, ...row]));
    } else if (kind === "users") {
      downloadAnalyticsCsv(file, [...metadata, "Group", "Name", "Users", "New in period", "New in previous period"], [
        ...report.departments.map((row) => [...range, "Department", row.name, row.users, row.new_users, row.previous_users]),
        ...report.faculties.map((row) => [...range, "Faculty", row.name, row.users, null, null]),
        ...report.levels.map((row) => [...range, "Level", row.name, row.users, null, null]),
        ...report.segment_departments.map((row) => [...range, row.segment, row.department, row.users, null, null]),
      ]);
    } else {
      downloadAnalyticsCsv(file, [...metadata, "Group", "Name", "Documents", "Document bytes"], [
        [...range, "Summary", "Current inventory", documents.retained, documents.bytes],
        ...report.series.map((row) => [...range, "Period bucket", row.day, row.uploads, row.bytes]),
        ...report.document_groups.map((row) => [...range, row.category, row.name, row.uploads, row.bytes]),
      ]);
    }
  }

  return (
    <Tabs defaultValue="overview" className="space-y-4">
      <TabsList className="h-auto w-full flex-wrap justify-start gap-1">
        {[["overview","Overview"],["users","User growth"],["engagement","Engagement"],["retention","Retention"],["documents","Documents"]].map(([value, label]) =>
          <TabsTrigger value={value} key={value}>{label}</TabsTrigger>)}
      </TabsList>
      <TabsContent value="overview" className="space-y-4">
        <p className="text-xs text-muted-foreground">{activeUserDefinition} The department and level filters apply to these counts.</p>
        <MetricGrid metrics={metricRows} />
        <Button variant="outline" onClick={() => exportReport("overview")}><Download className="mr-2 h-4 w-4" />Export overview CSV</Button>
      </TabsContent>
      <TabsContent value="users" className="space-y-4">
        <MetricGrid metrics={[
          ["Registrations", segments.new_users, `${period.start} through ${period.end}`],
          ["Previous registrations", segments.previous_users, `${period.previous_start} through ${period.previous_end}`],
          ["Growth", growth === null ? "Unavailable" : `${growth >= 0 ? "+" : ""}${growth.toFixed(1)}%`, growth === null ? "The previous period had zero registrations." : "Compared with the previous period of equal length."],
        ]} />
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel title="Registrations over time"><Trend data={report.series} lines={[{ key: "registrations", name: "Registrations" }]} /></Panel>
          <Panel title="Cumulative registration growth" detail="Uses current accounts and their original sign-up dates."><Trend data={report.series} lines={[{ key: "cumulative", name: "Cumulative users" }]} /></Panel>
        </div>
        <Panel title="Department adoption and growth" detail="Uses current academic assignments. Sort by users to find lower adoption.">
          <ReportTable label="departments" columns={["Department", "Users", "New in period", "New in previous period"]}
            rows={report.departments.map((row) => [row.name, row.users, row.new_users, row.previous_users])} />
        </Panel>
        <div className="grid gap-4 xl:grid-cols-2">
          <DistributionPanel title="Faculty distribution" rows={report.faculties} />
          <DistributionPanel title="Level distribution" rows={report.levels} />
        </div>
        <Button variant="outline" onClick={() => exportReport("users")}><Download className="mr-2 h-4 w-4" />Export user statistics CSV</Button>
      </TabsContent>
      <TabsContent value="engagement" className="space-y-4">
        <MetricGrid metrics={[
          ["Active users", unavailable(segments.active), "At least one recognized event during the reporting period."],
          ["One active day", unavailable(segments.one_day_active), "Active on exactly one calendar day during the period."],
          ["Multiple active days", unavailable(segments.multiple_days_active), "Active on at least two calendar days during the period."],
          ["Never active", unavailable(segments.never_active), "No matching activity recorded through the end of the selected period."],
        ]} />
        <Panel title="Activity over time" detail="Each bucket counts distinct active accounts and recognized successful events.">
          <Trend data={report.series} lines={[{ key: "events", name: "Activity events" }, { key: "active", name: "Active accounts" }]} />
        </Panel>
        <Panel title="Feature usage" detail="Adoption is the share of active accounts that recorded the feature. Search tracking is unavailable. Login and AI usage appear only when corresponding events were recorded.">
          {report.features.length > 0 && <div className="h-56 min-w-0"><ResponsiveContainer width="100%" height="100%">
            <BarChart data={report.features.slice(0, 8)} accessibilityLayer>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" /><XAxis dataKey="name" tick={false} />
              <YAxis allowDecimals={false} width={43} /><Tooltip /><Bar dataKey="events" name="Events" fill={colors[0]} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer></div>}
          <ReportTable label="features" columns={["Feature", "Events", "Users", "Adoption (%)"]}
            rows={report.features.map((row) => [row.name, row.events, row.users, segments.active ? Math.round(row.users / segments.active * 1000) / 10 : null])} />
        </Panel>
        {hasPeriodActivityCoverage && (
          <DistributionPanel title="New versus returning active users" rows={[
            { name: "New active", users: segments.new_active },
            { name: "Returning", users: segments.returning },
          ]} />
        )}
        <Panel title="Most active accounts" detail="Top 25 ordered by recorded events. Account references are pseudonymous and omitted from CSV exports.">
          <ReportTable label="active accounts" columns={["Account reference", "Department", "Level", "Events", "Active days"]}
            rows={report.most_active.map((row) => [row.account, row.department, row.level, row.events, row.days])} />
        </Panel>
        <Panel title="User segments" detail="New means registered in the period. Returning means active and registered earlier. Highly engaged means active on at least three days. Upload segments use all available upload records through the period end. Segments can overlap.">
          <label className="flex flex-wrap items-center gap-2 text-sm">Segment
            <select value={segment} className={selectClass} onChange={(event) => setSegment(event.target.value)}>
              {segmentNames.map((name) => <option key={name}>{name}</option>)}
            </select>
          </label>
          <ReportTable key={segment} label="segment departments" columns={["Department", "Users"]}
            rows={!hasPeriodActivityCoverage && !["New", "No recorded upload"].includes(segment) ? [] :
              report.segment_departments.filter((row) => row.segment === segment).map((row) => [row.department, row.users])} />
        </Panel>
      </TabsContent>
      <TabsContent value="retention"><Retention rows={report.retention} /></TabsContent>
      <TabsContent value="documents" className="space-y-4">
        <MetricGrid metrics={[
          ["Documents added", documents.period_uploads, "Current records added in the reporting period."],
          ["Recorded downloads", unavailable(documents.downloads), "Download events from matching accounts in the period."],
          ["Document storage", bytes(documents.bytes), "Deduplicated bytes for current stored file paths."],
          ["Average upload size", bytes(documents.average_size), "Average recorded file size in the selected period."],
        ]} />
        <Panel title="Document additions over time" detail="Based on retained records. Deleted documents and historical storage balances are unavailable.">
          <Trend data={report.series} lines={[{ key: "uploads", name: "Document additions" }]} />
        </Panel>
        <Panel title="Upload volume over time" detail="Recorded size of retained document additions per bucket.">
          <Trend data={report.series.map((row) => ({ ...row, bytes: Math.round(row.bytes / 1024) }))} lines={[{ key: "bytes", name: "KiB added" }]} />
        </Panel>
        <Panel title="Document distribution">
          <label className="flex flex-wrap items-center gap-2 text-sm">Group by
            <select value={documentGroup} className={selectClass} onChange={(event) => setDocumentGroup(event.target.value)}>
              {["Department","Course","Type","Format"].map((name) => <option key={name}>{name}</option>)}
            </select>
          </label>
          <ReportTable key={documentGroup} label={documentGroup.toLowerCase()} columns={[documentGroup, "Uploads", "Recorded bytes"]}
            rows={report.document_groups.filter((row) => row.category === documentGroup).map((row) => [row.name, row.uploads, row.bytes])} />
        </Panel>
        <Panel title="Most downloaded catalog documents" detail="Ranks up to 25 published documents with a matching recorded file ID. Some downloads lack a file ID. Repeated uploads of the same document cannot be ranked reliably because fingerprints are incomplete.">
          <ReportTable label="downloaded documents" columns={["Title", "Course", "Type", "Linked downloads"]}
            rows={report.document_downloads.map((row) => [row.title, row.course, row.kind, row.downloads])} />
        </Panel>
        <Button variant="outline" onClick={() => exportReport("documents")}><Download className="mr-2 h-4 w-4" />Export document statistics CSV</Button>
      </TabsContent>
    </Tabs>
  );
}

export default function AdminIntelligence() {
  const today = lagosToday();
  const { departments } = useDepartments({ visibleOnly: false });
  const [preset, setPreset] = useState("30");
  const [start, setStart] = useState(() => shiftDay(today, -29));
  const [end, setEnd] = useState(today);
  const [department, setDepartment] = useState("");
  const [level, setLevel] = useState("");
  const [grain, setGrain] = useState<Grain>("day");
  const valid = !!start && !!end && start <= end && end <= today && Date.parse(end) - Date.parse(start) < 366 * 86_400_000;
  const report = useQuery({
    queryKey: ["admin-intelligence", start, end, department, level, grain],
    enabled: valid,
    staleTime: 60_000,
    retry: false,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.rpc("admin_intelligence_analytics", {
        p_start: start, p_end: end, p_department: department || null,
        p_level: level ? Number(level) : null, p_grain: grain,
      }).abortSignal(signal);
      if (error) throw new Error(error.message);
      if (!data) throw new Error("No report was returned.");
      return data as unknown as AnalyticsReport;
    },
  });
  const activeUsers = useAdminActiveUsers(valid, department, level);
  const availableLevels = report.data?.available_levels ?? (level ? [Number(level)] : []);
  const coverage = report.data?.coverage_start;

  return (
    <AdminShell title="Intelligence & Analytics" subtitle="Registration, engagement, retention, and document reporting" icon={<ChartNoAxesCombined className="h-5 w-5 text-primary" />}>
      <main className="mx-auto w-full max-w-7xl space-y-4 p-4 md:p-6">
        <Card className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-5">
          <label className="grid gap-1 text-sm">Reporting period
            <select className={selectClass} value={preset} onChange={(event) => {
              const value = event.target.value;
              setPreset(value);
              if (value === "custom") return;
              setEnd(today); setStart(value === "365" ? startOfTrailingYear(today) : shiftDay(today, 1 - Number(value)));
              setGrain(value === "365" ? "month" : value === "90" ? "week" : "day");
            }}>
              <option value="7">Last 7 days</option><option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option><option value="365">Last 12 months</option>
              <option value="custom">Custom date range</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">Department
            <select className={selectClass} value={department} onChange={(event) => setDepartment(event.target.value)}>
              <option value="">All departments</option>
              {departments.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Academic level
            <select className={selectClass} value={level} onChange={(event) => setLevel(event.target.value)}>
              <option value="">All levels</option>
              {availableLevels.map((option) => <option key={option} value={option}>{option} Level</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Chart interval
            <select className={selectClass} value={grain} onChange={(event) => setGrain(event.target.value as Grain)}>
              <option value="day">Daily</option><option value="week">Weekly</option><option value="month">Monthly</option>
            </select>
          </label>
          <Button className="self-end" variant="outline" disabled={!valid || report.isFetching} onClick={() => { void report.refetch(); void activeUsers.refetch(); }}>
            <RefreshCw className="mr-2 h-4 w-4" />Refresh report
          </Button>
          {preset === "custom" && <>
            <label className="grid gap-1 text-sm">Start date<Input type="date" max={today} value={start} onChange={(event) => setStart(event.target.value)} /></label>
            <label className="grid gap-1 text-sm">End date<Input type="date" max={today} value={end} onChange={(event) => setEnd(event.target.value)} /></label>
          </>}
        </Card>
        {!valid && <p role="alert" className="text-sm text-destructive">Choose a valid reporting range of up to 366 days, ending today or earlier.</p>}
        {valid && report.isPending && <p role="status" className="py-8 text-center text-sm text-muted-foreground">Loading analytics…</p>}
        {valid && report.isError && (
          <Card className="space-y-2 p-4" role="alert">
            <p className="font-medium">Could not load analytics.</p>
            <p className="text-sm text-muted-foreground">{report.error.message}</p>
            <Button size="sm" onClick={() => void report.refetch()}>Retry</Button>
          </Card>
        )}
        {valid && report.data && <>
          <p className="text-xs text-muted-foreground">
            {start} to {end} · Africa/Lagos. {coverage
              ? `Earliest recorded activity: ${coverage}. Older activity is unavailable and counts reflect recorded coverage.`
              : "Recorded activity is unavailable."}
          </p>
          <Button variant="outline" disabled={report.isFetching || activeUsers.isPending || activeUsers.isFetching} onClick={() => {
            const data = report.data;
            if (!data) return;
            const exportData = {
              ...data,
              active_windows: activeUsers.data ?? null,
              active_user_definition: activeUserDefinition,
              filters: { department_id: department || null, level: level ? Number(level) : null, grain },
              most_active: data.most_active.map(({ department, level, events, days }) => ({ department, level, events, days })),
            };
            downloadReport(`pdfnest-analytics-${start}-${end}.json`,
              new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" }));
          }}>
            <Download className="mr-2 h-4 w-4" />Export full report (JSON)
          </Button>
          {activeUsers.isError && <p role="alert" className="text-sm text-muted-foreground">Couldn’t load active-user counts. Refresh the report to retry.</p>}
          <Reports report={{ ...report.data, active_windows: activeUsers.data ?? null }} />
        </>}
      </main>
    </AdminShell>
  );
}

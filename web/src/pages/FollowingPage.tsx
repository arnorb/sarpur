import { type ReactNode, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { RefreshCw, X } from "lucide-react";
import type { Follow, Show } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Meter, PageHeader, Poster, StatusDot, type Tone } from "@/components/common";
import { useBrowse } from "@/components/Layout";
import { usePageTitle } from "@/lib/page";
import { appearedAt, relativeDay, relativeTime, time } from "@/lib/shows";
import { cn, count } from "@/lib/utils";
import { useStore } from "@/store";

type Sort = "newest" | "missing" | "title";
const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

/** A follow with what the catalogue says about its series. */
type Row = { follow: Follow; shows: Show[]; have: number; latest: Show | null };

export function FollowingPage() {
  const { follows, runStatus, settings, runFollows, removeFollowSid, unfollow, setIncludeEarlier, shows, jobs } = useStore();
  const report = runStatus?.lastReport;
  const { openSettings } = useBrowse();
  const [sort, setSort] = useState<Sort>("newest");
  usePageTitle("Following");
  const running = !!runStatus?.running;

  const rows: Row[] = useMemo(() => {
    const list = follows.map((follow) => {
      const sids = new Set(follow.sids.map((s) => s.sid));
      const mine = shows.filter((s) => sids.has(s.sid)).sort((a, b) => appearedAt(b) - appearedAt(a));
      return { follow, shows: mine, have: mine.filter((s) => s.downloadState === "library").length, latest: mine[0] ?? null };
    });
    const by: Record<Sort, (a: Row, b: Row) => number> = {
      newest: (a, b) => (b.latest ? appearedAt(b.latest) : 0) - (a.latest ? appearedAt(a.latest) : 0),
      missing: (a, b) => b.shows.length - b.have - (a.shows.length - a.have),
      title: (a, b) => a.follow.label.localeCompare(b.follow.label, "is"),
    };
    return list.sort(by[sort]);
  }, [follows, shows, sort]);

  const weekAgo = Date.now() - 7 * 86_400_000;
  const addedThisWeek = jobs.filter((j) => j.priority === "scheduled" && j.state === "completed" && time(j.finishedAt) >= weekAgo).length;
  const missing = rows.reduce((n, r) => n + (r.shows.length - r.have), 0);
  const missingIn = rows.filter((r) => r.shows.length > r.have).length;
  const nextRun = settings?.autoEnabled && runStatus?.lastRunAt ? new Date(time(runStatus.lastRunAt) + settings.autoIntervalMinutes * 60_000).toISOString() : null;
  const runTone: Tone = runStatus?.lastRunState === "ok" ? "done" : runStatus?.lastRunState === "warning" ? "partial" : runStatus?.lastRunState ? "missing" : "idle";

  return (
    <>
      <PageHeader title="Following" sub="New episodes go to your library automatically">
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="secondary" aria-disabled={running} onClick={() => !running && void runFollows(true)}>
            Preview
          </Button>
          <Button aria-disabled={running} onClick={() => !running && void runFollows(false)}>
            <RefreshCw className={cn("mr-2 h-4 w-4", running && "motion-safe:animate-spin")} aria-hidden />
            {running ? "Checking…" : "Check RÚV now"}
          </Button>
        </div>
      </PageHeader>

      <div className="flex flex-col gap-6 px-4 pb-10 pt-6 md:px-7">
        <p className="max-w-3xl text-sm text-slate-300">
          New episodes of these shows go to the library
          {settings?.autoEnabled ? (
            ` every ${settings.autoIntervalMinutes} minutes`
          ) : (
            <>
              {" "}
              when{" "}
              <button type="button" className={`rounded text-accent underline hover:text-accent-hover ${focusRing}`} onClick={() => openSettings("automatic-downloads")}>
                automatic downloads
              </button>{" "}
              are on
            </>
          )}
          . Episodes that were on RÚV before you followed are left out unless you ask for them. New seasons are added automatically when RÚV gives them a new series id.
        </p>

        <ul aria-label="Summary" className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
          <Stat label="Following" value={String(follows.length)} note={count(follows.reduce((n, f) => n + f.sids.length, 0), "series id", "series ids")} />
          <Stat label="Added this week" value={addedThisWeek > 0 ? `+${addedThisWeek}` : "0"} note="by follow runs" className={addedThisWeek > 0 ? "text-accent" : undefined} />
          <Stat label="Not in library" value={String(missing)} note={missingIn > 0 ? `in ${count(missingIn, "series", "series")}` : "nothing missing"} className={missing > 0 ? "text-missing" : undefined} />
          <Stat
            label="Next run"
            value={settings && !settings.autoEnabled ? "Off" : (relativeTime(nextRun) ?? "—")}
            note={runStatus?.lastRunAt ? `Last run ${relativeTime(runStatus.lastRunAt)} · ${runStatus.lastRunState ?? ""}` : "No run yet"}
          />
        </ul>

        <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
          <section aria-labelledby="follow-list" className="flex min-w-0 flex-1 flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 id="follow-list" className="text-base font-semibold">
                {follows.length > 0 ? count(follows.length, "show", "shows") : "Shows"}
              </h2>
              {follows.length > 1 ? (
                <label className="ml-auto flex items-center gap-2 text-sm text-slate-300">
                  Sort
                  <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={`h-9 rounded-lg border border-line-strong bg-field px-2.5 text-base text-slate-100 sm:text-sm ${focusRing}`}>
                    <option value="newest">Newest episode</option>
                    <option value="missing">Most missing</option>
                    <option value="title">Title</option>
                  </select>
                </label>
              ) : null}
            </div>
            {follows.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line-strong p-5 text-sm text-slate-300">You don’t follow anything yet. Use Follow on a show’s poster or page.</p>
            ) : (
              <ul className="overflow-hidden rounded-xl border border-line bg-panel">
                {rows.map(({ follow, shows: mine, have, latest }) => {
                  const pct = mine.length ? (have / mine.length) * 100 : 0;
                  const firstSid = follow.sids[0]?.sid;
                  return (
                    <li key={follow.id} className="border-b border-line px-4 py-3 last:border-b-0">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
                        <Poster src={latest?.posterUrl ?? null} title="" className="h-12 w-8 shrink-0 rounded" />
                        <div className="flex min-w-0 flex-1 basis-44 flex-col gap-0.5">
                          <h3 className="font-semibold">
                            {firstSid ? (
                              <Link lang="is" to={`/title/${encodeURIComponent(firstSid)}`} className={`wrap-anywhere hyphens-auto rounded hover:text-accent ${focusRing}`}>
                                {follow.label}
                              </Link>
                            ) : (
                              <span lang="is">{follow.label}</span>
                            )}
                            {follow.englishSubtitled ? <span className="ml-2 rounded border border-line-strong px-1.5 py-0.5 text-[11px] font-normal text-slate-200">English video version</span> : null}
                          </h3>
                          <span className="text-xs text-slate-400">{latest ? `Latest: ${relativeDay(appearedAt(latest))}` : "Nothing on RÚV right now"}</span>
                        </div>
                        <div className="flex w-full flex-col gap-1.5 sm:w-44">
                          <span className="font-mono text-xs text-slate-200">
                            {have} of {mine.length} in library
                          </span>
                          <Meter value={pct} tone={pct === 100 ? "done" : "partial"} />
                        </div>
                        <label className="flex items-center gap-2 text-[13px] text-slate-200">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-accent"
                            aria-label={`Also download earlier episodes of ${follow.label}`}
                            checked={follow.includeEarlier}
                            onChange={(e) => void setIncludeEarlier(follow, e.target.checked)}
                          />
                          Earlier too
                        </label>
                        <Button variant="secondary" size="sm" aria-label={`Unfollow ${follow.label}`} title="Unfollow" className="h-9 w-9 p-0" onClick={() => void unfollow(follow)}>
                          <X className="h-4 w-4" aria-hidden />
                        </Button>
                      </div>
                      {!follow.includeEarlier && follow.earlierCount > 0 ? (
                        <p className="mt-1.5 pl-12 text-xs text-slate-300">{count(follow.earlierCount, "episode", "episodes")} from before you followed</p>
                      ) : null}
                      {follow.sids.length > 1 || follow.sids.some((s) => s.addedBy === "auto") ? (
                        <ul className="mt-2 space-y-1 pl-12">
                          {follow.sids.map((s) => (
                            <li key={s.sid} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-field px-3 py-1.5 text-sm">
                              <span className="min-w-0">
                                <Link lang="is" to={`/title/${encodeURIComponent(s.sid)}`} className={`rounded hover:text-accent ${focusRing}`}>
                                  {s.seriesTitle}
                                </Link>{" "}
                                <span className="font-mono text-xs text-slate-400">({s.sid})</span>
                                {s.addedBy === "auto" ? <span className="ml-2 rounded bg-track px-1.5 py-0.5 text-[11px] text-slate-200">added automatically</span> : null}
                              </span>
                              <Button variant="ghost" size="sm" aria-label={`Stop following ${s.seriesTitle} (${s.sid})`} className="h-7 px-2 text-xs" onClick={() => void removeFollowSid(follow, s.sid)}>
                                Remove
                              </Button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="activity" className="flex flex-col gap-2.5 xl:w-[340px] xl:shrink-0">
            <h2 id="activity" className="text-base font-semibold">
              Activity
            </h2>
            <div className="flex flex-col gap-3.5 rounded-xl border border-line bg-panel p-4 text-sm">
              {runStatus?.lastRunAt ? (
                <div role="status" className="flex flex-col gap-1.5">
                  <StatusDot tone={running ? "busy" : runTone} className="text-slate-400">
                    {relativeTime(runStatus.lastRunAt)}
                    {report?.dryRun ? " · preview" : ""}
                  </StatusDot>
                  <p className="text-slate-100">{running ? "Running…" : runStatus.lastRunMessage}</p>
                  {report && !running ? (
                    <>
                      <p className="text-xs text-slate-300">
                        Skipped: {report.skipped.onDisk} in the library, {report.skipped.nameMatch} by file name, {report.skipped.recorded} downloaded before,{" "}
                        {report.skipped.inQueue} already queued, {report.skipped.earlier} from before you followed.
                      </p>
                      {report.addedSids.length > 0 ? (
                        <p className="text-xs text-slate-200">
                          {report.dryRun ? "Would add" : "Added"}: {report.addedSids.map((a) => `${a.seriesTitle} (${a.sid})`).join(", ")}
                        </p>
                      ) : null}
                      {report.scheduled.length > 0 ? (
                        <details>
                          <summary className={`cursor-pointer rounded text-xs text-accent underline ${focusRing}`}>
                            {report.dryRun ? "Would download" : "Queued"} {count(report.scheduled.length, "episode", "episodes")}
                          </summary>
                          <ul className="mt-1 max-h-48 overflow-y-auto overscroll-contain text-xs text-slate-200">
                            {report.scheduled.map((e) => (
                              <li key={e.pid} className="break-all py-0.5">
                                {e.title} → <code className="font-mono text-slate-300">{e.path}</code>
                              </li>
                            ))}
                          </ul>
                        </details>
                      ) : null}
                      {report.warnings.length > 0 ? (
                        <ul className="list-inside list-disc text-xs text-partial">
                          {report.warnings.map((w) => (
                            <li key={w}>{w}</li>
                          ))}
                        </ul>
                      ) : null}
                    </>
                  ) : null}
                </div>
              ) : (
                <p className="text-slate-300">No follow run yet.</p>
              )}
              <RecentJobs />
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

function Stat({ label, value, note, className }: { label: string; value: string; note: ReactNode; className?: string }) {
  return (
    <li className="flex flex-col gap-1.5 rounded-[10px] border border-line bg-panel p-4">
      <span className="text-xs text-slate-300">{label}</span>
      <span className={cn("font-mono text-[26px] leading-none", className)}>{value}</span>
      <span className="text-xs text-slate-400">{note}</span>
    </li>
  );
}

const JOB_TONE: Record<string, Tone> = { queued: "idle", running: "busy", completed: "done", failed: "missing", cancelled: "idle" };
const JOB_WORDS: Record<string, string> = { queued: "waiting", running: "downloading", completed: "added to library", failed: "failed", cancelled: "stopped" };

/** What the follow runs queued lately. */
function RecentJobs() {
  const { jobs } = useStore();
  const recent = jobs
    .filter((j) => j.priority === "scheduled")
    .sort((a, b) => time(b.finishedAt ?? b.startedAt ?? b.createdAt) - time(a.finishedAt ?? a.startedAt ?? a.createdAt))
    .slice(0, 8);
  if (recent.length === 0) return null;
  return (
    <ol className="flex flex-col gap-3 border-t border-line pt-3.5" aria-label="Recent follow downloads">
      {recent.map((job) => (
        <li key={job.id} className="flex gap-3">
          <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", { done: "bg-accent", busy: "bg-busy", missing: "bg-missing", idle: "bg-idle", partial: "bg-partial" }[JOB_TONE[job.state]])} aria-hidden />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span lang="is" className="wrap-anywhere">
              {job.title}: {JOB_WORDS[job.state]}
            </span>
            <span className="font-mono text-[11px] text-slate-400">{relativeTime(job.finishedAt ?? job.startedAt ?? job.createdAt)}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

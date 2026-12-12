import { useMemo, useState } from "react";
import { Check, Download, Library } from "lucide-react";
import { Link } from "react-router-dom";
import type { ContentType, Show } from "@/api/types";
import { episodeStatus, PageHeader, Poster, SearchField, Segmented, StatusDot } from "@/components/common";
import { useDownloadChoice } from "@/components/DownloadDialog";
import { TYPE_NAV, TYPE_PATH, useBrowse } from "@/components/Layout";
import { usePageTitle } from "@/lib/page";
import { appearedAt, formatDuration, relativeDay, relativeTime, seriesLabel, subtitleNote } from "@/lib/shows";
import { cn } from "@/lib/utils";
import { isActive, useStore } from "@/store";

type Range = "1" | "7" | "30";
const RANGES: { value: Range; label: string }[] = [
  { value: "1", label: "Today" },
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
];
const LANE_TITLE: Record<ContentType, string> = { show: "Shows", movie_or_docu: "Movies & documentaries", sport: "Sports" };
const LANE_SIZE = 18;

/** What's new on RÚV, a lane per type, newest first. */
export function HomePage() {
  const { shows, showsLoading, catalogue } = useStore();
  const { setFilters, filters } = useBrowse();
  const [range, setRange] = useState<Range>("7");
  const { choose, dialog } = useDownloadChoice();
  usePageTitle("Home");

  const lanes = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const since = start.getTime() - (Number(range) - 1) * 86_400_000;
    return TYPE_NAV.map(({ type }) => {
      const recent = shows.filter((s) => s.contentType === type && appearedAt(s) >= since).sort((a, b) => appearedAt(b) - appearedAt(a));
      return { type, total: recent.length, items: recent.slice(0, LANE_SIZE) };
    });
  }, [shows, range]);

  return (
    <>
      <PageHeader title="Home" sub={catalogue?.loadedAt ? `Latest on RÚV · updated ${relativeTime(catalogue.loadedAt)}` : "Latest on RÚV"}>
        <Segmented label="Time range" value={range} onChange={setRange} options={RANGES} />
        <SearchField />
      </PageHeader>
      <div className="flex flex-col gap-8 px-4 pb-8 pt-6 md:px-7">
        {showsLoading && shows.length === 0 ? <p className="text-sm text-slate-300">Loading…</p> : null}
        {lanes.map((lane) => (
          <section key={lane.type} aria-labelledby={`lane-${lane.type}`} className="flex min-w-0 flex-col gap-3">
            <div className="flex items-center gap-2.5">
              <h2 id={`lane-${lane.type}`} className="text-[17px] font-semibold">
                {LANE_TITLE[lane.type]}
              </h2>
              <span className="rounded-full bg-track px-2 font-mono text-xs leading-5 text-slate-200">{lane.total} new</span>
              <Link
                to={TYPE_PATH[lane.type]}
                onClick={() => setFilters({ ...filters, sortBy: "firstAppearance", direction: "desc" })}
                className="ml-auto rounded text-sm font-medium text-accent hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                See all<span className="sr-only"> {LANE_TITLE[lane.type]}</span>
              </Link>
            </div>
            {lane.items.length === 0 ? (
              <p className="rounded-[10px] border border-dashed border-line-strong px-4 py-6 text-sm text-slate-300">
                Nothing new {range === "1" ? "today" : `in the last ${range} days`}.
              </p>
            ) : (
              <ul aria-label={LANE_TITLE[lane.type]} className="strip -mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1">
                {lane.items.map((show) => (
                  <NewCard key={show.pid} show={show} onChoose={(mode) => choose([show], mode)} />
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
      {dialog}
    </>
  );
}

function NewCard({ show, onChoose }: { show: Show; onChoose: (mode: "web" | "library") => void }) {
  const { jobs, mainAction } = useStore();
  const status = episodeStatus(show, jobs);
  const busy = jobs.some((j) => j.pid === show.pid && isActive(j));
  const title = seriesLabel(show.seriesTitle || show.title);
  const inLibrary = show.downloadState === "library";
  const meta = [relativeDay(appearedAt(show)), formatDuration(show), subtitleNote(show)].filter(Boolean).join(" · ");
  const episode = show.displayTitle !== title ? show.displayTitle : null;
  const label = mainAction === "library" ? `Library: ${show.displayTitle}` : `Download: ${show.displayTitle}`;
  return (
    <li className="flex w-[248px] shrink-0 snap-start flex-col overflow-hidden rounded-[10px] border border-line bg-field">
      <Link to={`/title/${encodeURIComponent(show.sid)}`} tabIndex={-1} aria-hidden>
        <Poster src={show.wideUrl ?? show.posterUrl} title={title} className="aspect-video" />
      </Link>
      <div className="flex items-start gap-2.5 p-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Link
            to={`/title/${encodeURIComponent(show.sid)}`}
            lang="is"
            className="truncate rounded font-semibold text-slate-100 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {title}
          </Link>
          {episode ? (
            <span lang="is" className="truncate text-xs text-slate-200">
              {episode}
            </span>
          ) : null}
          <span className="truncate text-xs text-slate-300">{meta}</span>
          <StatusDot tone={status.tone} className="mt-1 text-[11px]">
            {show.isFollowed && status.tone === "idle" ? "Following" : status.label}
          </StatusDot>
        </div>
        {inLibrary ? (
          <span title="In your library" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line-strong text-accent">
            <Check className="h-4 w-4" aria-hidden />
            <span className="sr-only">{show.displayTitle} is in your library</span>
          </span>
        ) : (
          <button
            type="button"
            aria-label={label}
            title={mainAction === "library" ? "Add to library" : "Download to this computer"}
            aria-disabled={busy}
            onClick={() => !busy && onChoose(mainAction)}
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line-strong text-slate-100 hover:border-accent hover:text-accent",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent aria-disabled:cursor-progress aria-disabled:opacity-60",
            )}
          >
            {mainAction === "library" ? <Library className="h-4 w-4" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />}
          </button>
        )}
      </div>
    </li>
  );
}

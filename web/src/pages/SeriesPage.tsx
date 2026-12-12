import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, Download, ExternalLink, Library } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import type { DownloadMode } from "@/api/types";
import { Button } from "@/components/ui/button";
import { EpisodeActions, episodeStatus, FollowButton, Meter, Poster, Segmented, StatusDot } from "@/components/common";
import { useDownloadChoice } from "@/components/DownloadDialog";
import { TYPE_PATH } from "@/components/Layout";
import {
  CONTENT_LABEL,
  episodeDescription,
  episodeMeta,
  groupBySid,
  groupDescription,
  groupFollowed,
  groupLibrary,
  groupPoster,
  groupTitle,
  groupType,
  libraryDestination,
  subtitleNote,
} from "@/lib/shows";
import { usePageTitle } from "@/lib/page";
import { cn, count } from "@/lib/utils";
import { useStore } from "@/store";

type Which = "all" | "missing" | "library";
const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

export function SeriesPage() {
  const { sid = "" } = useParams<{ sid: string }>();
  const navigate = useNavigate();
  const { shows, showsLoading, mainAction, jobs, follows, settings, setIncludeEarlier } = useStore();
  const group = useMemo(() => groupBySid(shows.filter((s) => s.sid === sid))[0] ?? null, [shows, sid]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [which, setWhich] = useState<Which>("all");
  const { choose, dialog } = useDownloadChoice();
  useEffect(() => {
    setSelected(new Set());
    setWhich("all");
  }, [sid]);
  usePageTitle(group ? groupTitle(group) : "Series");

  const back = () => (window.history.length > 1 ? navigate(-1) : navigate(group ? TYPE_PATH[groupType(group)] : "/"));
  const backLabel = group ? CONTENT_LABEL[groupType(group)] : "Back";
  const header = (
    <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-4 md:px-7 md:py-[18px]">
      <Button size="sm" variant="secondary" className="h-10 pl-2 pr-3" onClick={back}>
        <ChevronLeft className="mr-1 h-4 w-4" aria-hidden />
        Back
      </Button>
      {group ? (
        <p className="min-w-0 truncate font-mono text-xs text-slate-400">
          {backLabel} / <span className="text-slate-100">{groupTitle(group)}</span>
        </p>
      ) : null}
    </header>
  );

  if (!group) {
    return (
      <>
        {header}
        <section className="space-y-2 px-4 py-6 md:px-7">
          <h1 tabIndex={-1} className="text-[22px] font-bold focus:outline-none">
            {showsLoading ? "Loading…" : "Not found"}
          </h1>
          {showsLoading ? null : <p className="text-sm text-slate-300">This series isn’t in the catalogue, or not in the current search results.</p>}
        </section>
      </>
    );
  }

  const title = groupTitle(group);
  const type = groupType(group);
  const description = groupDescription(group);
  const library = groupLibrary(group);
  const followed = groupFollowed(group);
  const follow = follows.find((f) => f.sids.some((s) => s.sid === sid)) ?? null;
  const total = group.shows.length;
  const missing = group.shows.filter((s) => s.downloadState !== "library");
  const listed = which === "missing" ? missing : which === "library" ? group.shows.filter((s) => s.downloadState === "library") : group.shows;
  const chosen = group.shows.filter((s) => selected.has(s.pid));
  const allListed = listed.length > 0 && listed.every((s) => selected.has(s.pid));
  const batchModes: DownloadMode[] = mainAction === "library" ? ["library", "web"] : ["web", "library"];
  const subtitled = group.shows.filter((s) => s.subtitleLanguages.length > 0).length;
  const toggle = (pid: string, on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      if (on) next.add(pid);
      else next.delete(pid);
      return next;
    });

  return (
    <>
      {header}
      <div className="flex flex-1 flex-col gap-7 px-4 pb-10 pt-6 md:px-7 lg:flex-row lg:items-start">
        <section aria-labelledby="series-title" className="flex w-full flex-col gap-4 sm:flex-row lg:w-[300px] lg:shrink-0 lg:flex-col">
          <Poster src={groupPoster(group)} title={title} alt={`${title} poster`} className="aspect-2/3 w-40 shrink-0 self-start rounded-[10px] sm:w-48 lg:w-full" />
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <h1 id="series-title" lang="is" tabIndex={-1} className="wrap-anywhere hyphens-auto text-[28px] font-bold leading-tight tracking-[-0.01em] focus:outline-none">
                {title}
              </h1>
              <p className="text-sm text-slate-300">
                {CONTENT_LABEL[type]} · {count(total, "episode", "episodes")} ·{" "}
                <a href={group.shows[0].webUrl} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-1 rounded text-accent hover:text-accent-hover ${focusRing}`}>
                  On RÚV <ExternalLink className="h-3 w-3" aria-hidden />
                </a>
              </p>
            </div>
            {description ? (
              <p lang="is" className="hyphens-auto leading-relaxed text-slate-200">
                {description}
              </p>
            ) : null}
            <div className="[&>button]:h-11 [&>button]:w-full">
              <FollowButton sid={group.sid} followed={followed} label={title} />
            </div>
            {follow ? (
              <label className="flex items-center gap-2.5 text-sm text-slate-200">
                <input type="checkbox" className="h-4 w-4 accent-accent" checked={follow.includeEarlier} onChange={(e) => void setIncludeEarlier(follow, e.target.checked)} />
                Also download earlier episodes
              </label>
            ) : null}
            <section aria-labelledby="in-library" className="flex flex-col gap-2.5 rounded-[10px] border border-line bg-panel p-3.5">
              <div className="flex items-baseline justify-between">
                <h2 id="in-library" className="text-sm font-semibold">
                  In your library
                </h2>
                <span className="font-mono tabular-nums">
                  {library.have} / {total}
                </span>
              </div>
              <Meter value={(library.have / total) * 100} tone={library.status === "all" ? "done" : "partial"} />
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 font-mono text-xs">
                <dt className="text-slate-400">Folder</dt>
                <dd className="wrap-anywhere text-slate-200">{libraryDestination(settings, group.shows)}</dd>
                <dt className="text-slate-400">Subtitles</dt>
                <dd className="text-slate-200">
                  {subtitled} of {total} have them
                </dd>
              </dl>
            </section>
          </div>
        </section>

        <section aria-label="Episodes" className="flex min-w-0 flex-1 flex-col gap-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              label="Show episodes"
              size="sm"
              value={which}
              onChange={setWhich}
              options={[
                { value: "all", label: `All ${total}` },
                { value: "missing", label: `Not in library ${missing.length}` },
                { value: "library", label: `In library ${library.have}` },
              ]}
            />
            <span className="ml-auto font-mono text-xs tabular-nums text-slate-300" aria-live="polite">
              {selected.size} selected
            </span>
            {batchModes.map((mode, index) => (
              <Button key={mode} size="sm" disabled={chosen.length === 0} variant={index === 0 ? "default" : "secondary"} onClick={() => choose(chosen, mode)}>
                {mode === "web" ? <Download className="mr-2 h-4 w-4" aria-hidden /> : <Library className="mr-2 h-4 w-4" aria-hidden />}
                {mode === "web" ? `Download${chosen.length ? ` ${chosen.length}` : ""}` : `Add${chosen.length ? ` ${chosen.length}` : ""} to library`}
              </Button>
            ))}
          </div>

          <div className="overflow-hidden rounded-xl border border-line bg-panel">
            <div className="flex items-center gap-4 border-b border-line px-4 py-2.5 font-mono text-[11px] tracking-[0.06em] text-slate-400">
              <input
                type="checkbox"
                aria-label="Select every episode shown"
                className="h-[18px] w-[18px] accent-accent"
                checked={allListed}
                disabled={listed.length === 0}
                onChange={(e) =>
                  setSelected((current) => {
                    const next = new Set(current);
                    for (const s of listed) {
                      if (e.target.checked) next.add(s.pid);
                      else next.delete(s.pid);
                    }
                    return next;
                  })
                }
              />
              <span className="w-8" aria-hidden>
                EP
              </span>
              <span className="flex-1" aria-hidden>
                TITLE
              </span>
              <span className="hidden w-36 sm:block" aria-hidden>
                STATUS
              </span>
            </div>
            {listed.length === 0 ? (
              <p className="px-4 py-5 text-sm text-slate-300">{which === "missing" ? "Every episode is in the library." : "None in the library yet."}</p>
            ) : (
              <ol aria-label="Episode list">
                {listed.map((show) => {
                  const n = total - group.shows.indexOf(show);
                  const status = episodeStatus(show, jobs);
                  const notes = [episodeMeta(show), subtitleNote(show)].filter(Boolean).join(" · ");
                  const text = episodeDescription(show);
                  return (
                    <li
                      key={show.pid}
                      className={cn(
                        "flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-3 last:border-b-0",
                        selected.has(show.pid) && "bg-field",
                      )}
                    >
                      <input
                        type="checkbox"
                        aria-label={`Select ${show.displayTitle}`}
                        className="h-[18px] w-[18px] shrink-0 accent-accent"
                        checked={selected.has(show.pid)}
                        onChange={(e) => toggle(show.pid, e.target.checked)}
                      />
                      <span className="w-8 font-mono text-slate-300">{n}</span>
                      <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
                        <span lang="is" className="wrap-anywhere hyphens-auto font-medium">
                          {show.displayTitle}
                        </span>
                        <span className="text-xs text-slate-300">{notes}</span>
                        {text && text !== description ? (
                          <span lang="is" className="line-clamp-2 hyphens-auto text-xs text-slate-300">
                            {text}
                          </span>
                        ) : null}
                      </div>
                      {show.downloadState === "library" && status.tone === "done" ? (
                        // The check button says it.
                        <span className="w-36" />
                      ) : (
                        <StatusDot tone={status.tone} className="w-36 text-slate-200">
                          {status.label}
                        </StatusDot>
                      )}
                      <EpisodeActions show={show} onChoose={(mode) => choose([show], mode)} />
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </section>
      </div>
      {dialog}
    </>
  );
}

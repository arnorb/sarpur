import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Heart, SlidersHorizontal } from "lucide-react";
import { Link } from "react-router-dom";
import type { ContentType, DownloadMode } from "@/api/types";
import { Button } from "@/components/ui/button";
import { EpisodeActions, FollowButton, PageHeader, Poster, SearchField, Segmented, StatusDot, SubtitleBadges, type Tone } from "@/components/common";
import { useDownloadChoice } from "@/components/DownloadDialog";
import { TYPE_NAV, TYPE_PATH, useBrowse } from "@/components/Layout";
import {
  episodeMeta,
  filterAndSort,
  type Group,
  groupBySid,
  groupFollowed,
  groupLibrary,
  groupPoster,
  groupTitle,
  groupType,
  LIBRARY_STATUSES,
  SORTS,
  sortId,
  type SubtitleFilter,
} from "@/lib/shows";
import { scrollBehavior, usePageTitle } from "@/lib/page";
import { cn, count } from "@/lib/utils";
import { isActive, useStore } from "@/store";

const PAGE_SIZE = 100;
const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
const TITLE: Record<ContentType, string> = { show: "Shows", movie_or_docu: "Movies", sport: "Sports" };
const SUBTITLES: { value: SubtitleFilter; label: string }[] = [
  { value: "all", label: "Any" },
  { value: "is", label: "Icelandic" },
  { value: "en", label: "English track" },
  { value: "english-version", label: "English video version" },
];

export function BrowsePage({ type }: { type: ContentType }) {
  const { shows, showsLoading, query } = useStore();
  const { filters, setFilters, view, setView, page, setPage } = useBrowse();
  const { choose, dialog } = useDownloadChoice();
  const resultsRef = useRef<HTMLDivElement>(null);
  const heading = TITLE[type];
  usePageTitle(query ? `${heading}: “${query}”` : heading);

  // The type comes from the address; remember it for searches from other pages.
  useEffect(() => {
    if (filters.contentType !== type) setFilters({ ...filters, contentType: type, categories: [] });
  }, [type, filters, setFilters]);

  const groups = useMemo(() => groupBySid(shows), [shows]);
  const ofType = useMemo(() => groups.filter((g) => groupType(g) === type), [groups, type]);
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const g of ofType) for (const c of new Set(g.shows.flatMap((s) => s.categories))) counts.set(c, (counts.get(c) ?? 0) + 1);
    return Array.from(counts, ([name, n]) => ({ name, n })).sort((a, b) => a.name.localeCompare(b.name, "is"));
  }, [ofType]);
  const statusCounts = useMemo(() => {
    const counts = { none: 0, partial: 0, all: 0, followed: 0 };
    for (const g of ofType) {
      counts[groupLibrary(g).status] += 1;
      if (groupFollowed(g)) counts.followed += 1;
    }
    return counts;
  }, [ofType]);
  const visible = useMemo(() => filterAndSort(groups, { ...filters, contentType: type }), [groups, filters, type]);
  const otherTypes = useMemo(
    () =>
      query
        ? TYPE_NAV.filter((t) => t.type !== type)
            .map((t) => ({ ...t, n: groups.filter((g) => groupType(g) === t.type).length }))
            .filter((t) => t.n > 0)
        : [],
    [groups, query, type],
  );
  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  useEffect(() => {
    if (page > pages) setPage(pages);
  }, [page, pages, setPage]);
  const visibleEpisodes = useMemo(() => visible.reduce((n, g) => n + g.shows.length, 0), [visible]);
  const pageGroups = visible.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const changePage = (next: number) => {
    setPage(next);
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
    resultsRef.current?.focus({ preventScroll: true });
  };
  const filtered =
    filters.categories.length > 0 || filters.subtitles !== "all" || filters.followedOnly || filters.library.length < LIBRARY_STATUSES.length;
  const activeFilters =
    filters.categories.length + (filters.subtitles !== "all" ? 1 : 0) + (filters.followedOnly ? 1 : 0) + (filters.library.length < LIBRARY_STATUSES.length ? 1 : 0);
  const [showFilters, setShowFiltersState] = useState(loadShowFilters);
  const setShowFilters = (on: boolean) => {
    setShowFiltersState(on);
    try {
      localStorage.setItem(FILTERS_KEY, on ? "1" : "0");
    } catch {
      // Not remembered; fine.
    }
  };
  const clearFilters = () => setFilters({ ...filters, categories: [], subtitles: "all", followedOnly: false, library: LIBRARY_STATUSES.map((s) => s.id) });

  return (
    <>
      <PageHeader title={query ? `${heading}: “${query}”` : heading}>
        <SearchField />
        <Button
          variant={showFilters ? "secondary" : "ghost"}
          aria-expanded={showFilters}
          aria-controls="browse-filters"
          className="h-10 gap-2 border border-line-strong px-3 text-sm"
          onClick={() => setShowFilters(!showFilters)}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden />
          Filters
          {activeFilters > 0 ? <span className="rounded-full bg-accent px-1.5 font-mono text-[11px] font-medium leading-5 text-rail">{activeFilters}</span> : null}
        </Button>
        <label className="flex items-center gap-2 text-sm text-slate-300">
          Sort
          <select
            className={`h-10 rounded-lg border border-line-strong bg-field px-2.5 text-base text-slate-100 sm:text-sm ${focusRing}`}
            value={sortId(filters)}
            onChange={(e) => {
              const s = SORTS.find((o) => o.id === e.target.value)!;
              setFilters({ ...filters, sortBy: s.sortBy, direction: s.direction });
            }}
          >
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <Segmented
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: "poster", label: "Posters" },
            { value: "list", label: "List" },
          ]}
        />
      </PageHeader>

      <div className="flex flex-1 flex-col gap-6 px-4 pb-8 pt-6 md:flex-row md:gap-7 md:px-7">
        {showFilters ? (
          <FilterRail>
            <fieldset className="flex flex-col gap-1">
              <legend className={legend}>Status</legend>
              {LIBRARY_STATUSES.map((s) => (
                <Check
                  key={s.id}
                  label={s.label}
                  n={statusCounts[s.id]}
                  checked={filters.library.includes(s.id)}
                  onChange={(on) => setFilters({ ...filters, library: on ? [...filters.library, s.id] : filters.library.filter((l) => l !== s.id) })}
                />
              ))}
              <Check label="Following only" n={statusCounts.followed} checked={filters.followedOnly} onChange={(on) => setFilters({ ...filters, followedOnly: on })} />
            </fieldset>
            {categories.length > 0 ? (
              <fieldset className="flex min-h-0 flex-col gap-1">
                <legend className={legend}>Category</legend>
                <div className="-mr-2 flex max-h-72 flex-col gap-1 overflow-y-auto overscroll-contain pr-2">
                  {categories.map((c) => (
                    <Check
                      key={c.name}
                      label={<span lang="is">{c.name}</span>}
                      n={c.n}
                      checked={filters.categories.includes(c.name)}
                      onChange={(on) =>
                        setFilters({ ...filters, categories: on ? [...filters.categories, c.name] : filters.categories.filter((x) => x !== c.name) })
                      }
                    />
                  ))}
                </div>
              </fieldset>
            ) : null}
            <fieldset className="flex flex-col gap-1">
              <legend className={legend}>Subtitles</legend>
              {SUBTITLES.map((s) => (
                <label key={s.value} className="flex min-h-8 cursor-pointer items-center gap-2.5 text-sm text-slate-200">
                  <input
                    type="radio"
                    name="subtitles"
                    className="h-4 w-4 accent-accent"
                    checked={filters.subtitles === s.value}
                    onChange={() => setFilters({ ...filters, subtitles: s.value })}
                  />
                  {s.label}
                </label>
              ))}
            </fieldset>
            {filtered ? (
              <button type="button" className={`self-start rounded text-sm text-accent hover:text-accent-hover ${focusRing}`} onClick={clearFilters}>
                Clear filters
              </button>
            ) : null}
          </FilterRail>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col">
          <p className="mb-3 font-mono text-xs tabular-nums text-slate-300" aria-live="polite">
            {visible.length > 0 ? `${count(visible.length, "series", "series")} · ${count(visibleEpisodes, "episode", "episodes")}` : null}
            {otherTypes.map((t) => (
              <span key={t.type}>
                {visible.length > 0 ? " · " : ""}
                <Link to={TYPE_PATH[t.type]} className={`rounded text-accent underline-offset-2 hover:underline ${focusRing}`}>
                  {t.n} in {t.label}
                </Link>
              </span>
            ))}
          </p>
          <div ref={resultsRef} tabIndex={-1} aria-label={`${heading}, page ${page}`} className="focus:outline-none">
            {showsLoading && shows.length === 0 ? (
              <p className="text-sm text-slate-300">Loading…</p>
            ) : visible.length === 0 ? (
              <p className="text-sm text-slate-300">{query ? "Nothing here matches the search." : shows.length === 0 ? "The catalogue is empty." : "Nothing matches the filters."}</p>
            ) : view === "poster" ? (
              <ul className="poster-grid" aria-label="Series">
                {pageGroups.map((group) => (
                  <PosterCard key={group.sid} group={group} />
                ))}
              </ul>
            ) : (
              <ul className="overflow-hidden rounded-xl border border-line bg-panel" aria-label="Series">
                {pageGroups.map((group) => (
                  <ListGroup key={group.sid} group={group} onChoose={(show, mode) => choose([show], mode)} />
                ))}
              </ul>
            )}
          </div>

          {visible.length > PAGE_SIZE ? (
            <nav aria-label="Pages" className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <p className="font-mono text-xs tabular-nums text-slate-300">
                {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, visible.length)} of {visible.length}
              </p>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="secondary" disabled={page === 1} onClick={() => changePage(page - 1)}>
                  Previous
                </Button>
                <span className="font-mono text-xs tabular-nums text-slate-300">
                  {page} / {pages}
                </span>
                <Button size="sm" variant="secondary" disabled={page === pages} onClick={() => changePage(page + 1)}>
                  Next
                </Button>
              </div>
            </nav>
          ) : null}
        </div>
      </div>
      {dialog}
    </>
  );
}

const legend = "mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400";

const FILTERS_KEY = "sarpur.filtersOpen";
function loadShowFilters(): boolean {
  try {
    return localStorage.getItem(FILTERS_KEY) === "1";
  } catch {
    return false;
  }
}

/** The filters: a column beside the results (above them on a phone), shown
 * with the Filters button in the header. */
function FilterRail({ children }: { children: ReactNode }) {
  return (
    <form id="browse-filters" aria-label="Filters" onSubmit={(e) => e.preventDefault()} className="flex shrink-0 flex-col gap-6 md:sticky md:top-6 md:w-56 md:self-start">
      {children}
    </form>
  );
}

function Check({ label, n, checked, onChange }: { label: ReactNode; n: number; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex min-h-8 cursor-pointer items-center gap-2.5 text-sm text-slate-200">
      <input type="checkbox" className="h-4 w-4 shrink-0 accent-accent" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="min-w-0 flex-1 wrap-anywhere">{label}</span>
      <span className="font-mono text-xs text-slate-400">{n}</span>
    </label>
  );
}

/** "Downloading", "9 of 11", "8 episodes" under a poster. */
function useGroupStatus(group: Group): { tone: Tone; label: string; downloading: boolean } {
  const { jobs } = useStore();
  const pids = new Set(group.shows.map((s) => s.pid));
  const downloading = jobs.some((j) => pids.has(j.pid) && isActive(j));
  const { have, total, status } = groupLibrary(group);
  if (downloading) return { tone: "busy", label: "Downloading", downloading };
  if (status === "none") return { tone: "idle", label: count(total, "episode", "episodes"), downloading };
  if (total === 1) return { tone: "done", label: "In library", downloading };
  return { tone: status === "all" ? "done" : "partial", label: `${have} of ${total}`, downloading };
}

function PosterCard({ group }: { group: Group }) {
  const title = groupTitle(group);
  const followed = groupFollowed(group);
  const status = useGroupStatus(group);
  const href = `/title/${encodeURIComponent(group.sid)}`;
  return (
    <li className="group flex flex-col gap-2">
      <div className={cn("relative rounded-lg outline-2 outline-offset-2", status.downloading ? "outline outline-busy" : "outline-transparent")}>
        <Link to={href} tabIndex={-1} aria-hidden="true" className="block">
          <Poster
            src={groupPoster(group)}
            title={title}
            className="aspect-2/3 rounded-lg motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:-translate-y-0.5"
          />
        </Link>
        {followed ? (
          <span className="absolute right-2 top-2 flex h-[26px] w-[26px] items-center justify-center rounded-full bg-rail/75" title="Following">
            <Heart className="h-3.5 w-3.5 fill-accent text-accent" aria-hidden />
          </span>
        ) : null}
        {/* The follow bar: on hover or keyboard focus, always on touch screens. */}
        <div className="absolute inset-x-0 bottom-0 rounded-b-lg bg-linear-to-t from-black/90 to-transparent px-2 pb-2 pt-6 opacity-0 transition-opacity duration-200 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
          <FollowButton sid={group.sid} followed={followed} label={title} compact />
        </div>
      </div>
      <Link lang="is" to={href} className={`wrap-anywhere hyphens-auto rounded text-sm font-semibold leading-snug text-slate-100 hover:text-accent ${focusRing}`}>
        {title}
      </Link>
      <StatusDot tone={status.tone}>{status.label}</StatusDot>
    </li>
  );
}

function ListGroup({ group, onChoose }: { group: Group; onChoose: DownloadChoiceHandler }) {
  const title = groupTitle(group);
  const status = useGroupStatus(group);
  return (
    <li className="border-b border-line p-4 last:border-b-0">
      <section aria-label={title}>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <Poster src={groupPoster(group)} title="" className="h-12 w-8 shrink-0 rounded" />
          <div className="min-w-0 flex-1">
            <Link lang="is" to={`/title/${encodeURIComponent(group.sid)}`} className={`wrap-anywhere hyphens-auto rounded font-semibold text-slate-100 hover:text-accent ${focusRing}`}>
              {title}
            </Link>
            <div>
              <StatusDot tone={status.tone}>{status.label}</StatusDot>
            </div>
          </div>
          <FollowButton sid={group.sid} followed={groupFollowed(group)} label={title} />
        </div>
        <ul className="space-y-1.5">
          {group.shows.map((show) => (
            <li key={show.pid} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-field px-3 py-2.5">
              <div className="min-w-0 flex-1 basis-48">
                <p lang="is" className="wrap-anywhere hyphens-auto text-sm font-medium text-slate-100">
                  {show.displayTitle}
                </p>
                <p className="text-xs text-slate-300">{episodeMeta(show)}</p>
                <SubtitleBadges show={show} />
              </div>
              <EpisodeActions show={show} onChoose={(mode) => onChoose(show, mode)} />
            </li>
          ))}
        </ul>
      </section>
    </li>
  );
}

type DownloadChoiceHandler = (show: Group["shows"][number], mode: DownloadMode) => void;

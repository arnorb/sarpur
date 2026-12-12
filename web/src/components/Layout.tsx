import { createContext, type ReactNode, useContext, useEffect, useMemo, useRef, useState } from "react";
import { House, RefreshCw, Settings } from "lucide-react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import type { ContentType } from "@/api/types";
import { Button } from "@/components/ui/button";
import { DownloadDock } from "@/components/DownloadQueue";
import { LiveNotice, NoticeBar } from "@/components/common";
import type { Section } from "@/pages/SettingsPage";
import { scrollBehavior, useScrollRestoration } from "@/lib/page";
import { DEFAULT_FILTERS, type Filters, groupBySid, groupType, relativeTime, time } from "@/lib/shows";
import { cn } from "@/lib/utils";
import { isActive, useStore } from "@/store";

/** Browse state that survives a visit to a series page. */
export type BrowseState = {
  filters: Filters;
  setFilters: (f: Filters) => void;
  view: "poster" | "list";
  setView: (v: "poster" | "list") => void;
  page: number;
  setPage: (p: number) => void;
  /** Goes to the Settings page, at a section if given. */
  openSettings: (section?: Section) => void;
  /** Searches the catalogue; off a browse page it goes to the last one. */
  search: (query: string) => void;
  /** Empties the search and the filters and goes Home. */
  reset: () => void;
  /** The download panel at the bottom. */
  queueOpen: boolean;
  setQueueOpen: (open: boolean) => void;
};

const BrowseContext = createContext<BrowseState | null>(null);
export function useBrowse(): BrowseState {
  const state = useContext(BrowseContext);
  if (!state) throw new Error("useBrowse outside Layout");
  return state;
}

/** Each catalogue type's page. */
export const TYPE_PATH: Record<ContentType, string> = { show: "/shows", movie_or_docu: "/movies", sport: "/sports" };
export const TYPE_NAV: { type: ContentType; label: string }[] = [
  { type: "show", label: "Shows" },
  { type: "movie_or_docu", label: "Movies" },
  { type: "sport", label: "Sports" },
];

const QUEUE_KEY = "sarpur.queueOpen";
function loadQueueOpen(): boolean {
  try {
    return localStorage.getItem(QUEUE_KEY) === "1";
  } catch {
    return false;
  }
}

export function Layout() {
  const store = useStore();
  const navigate = useNavigate();
  const location = useLocation();
  useScrollRestoration();
  const [filters, setFiltersState] = useState<Filters>(DEFAULT_FILTERS);
  const [view, setView] = useState<"poster" | "list">("poster");
  const [page, setPage] = useState(1);
  const [queueOpen, setQueueOpenState] = useState(loadQueueOpen);
  const contentRef = useRef<HTMLDivElement>(null);
  const firstPath = useRef(true);
  const setFilters = (f: Filters) => {
    setFiltersState(f);
    setPage(1);
  };
  const setQueueOpen = (open: boolean) => {
    setQueueOpenState(open);
    try {
      localStorage.setItem(QUEUE_KEY, open ? "1" : "0");
    } catch {
      // Not remembered; fine.
    }
  };
  const openSettings = (section?: Section) => navigate(section ? `/settings#${section}` : "/settings");
  const onBrowse = Object.values(TYPE_PATH).includes(location.pathname);
  const search = (query: string) => {
    setPage(1);
    void store.loadShows(query);
    if (!onBrowse && query) navigate(TYPE_PATH[filters.contentType]);
  };
  const reset = () => {
    setFilters(DEFAULT_FILTERS);
    setView("poster");
    void store.loadShows("");
    navigate("/");
  };

  // After navigating, move focus to the new page's heading (or the heading
  // the address points at) so keyboard and screen-reader users start there
  // (each page sets its own title).
  useEffect(() => {
    const target = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    if (target) {
      target.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
      target.focus({ preventScroll: true });
      firstPath.current = false;
      return;
    }
    if (firstPath.current) {
      firstPath.current = false;
      return;
    }
    const heading = contentRef.current?.querySelector<HTMLElement>("h1");
    (heading ?? contentRef.current)?.focus({ preventScroll: true });
  }, [location.pathname, location.hash]);

  const followedCount = store.follows.reduce((n, f) => n + f.sids.length, 0);
  const catalogueFailed = store.catalogue?.state === "failed";
  const ruvWarning = store.runStatus?.lastRunState === "warning" && /RÚV/.test(store.runStatus.lastRunMessage ?? "");

  return (
    <BrowseContext.Provider value={{ filters, setFilters, view, setView, page, setPage, openSettings, search, reset, queueOpen, setQueueOpen }}>
      <div className="flex min-h-screen flex-col bg-ground text-slate-100 md:flex-row">
        <Sidebar />

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="mx-auto w-full max-w-[1440px] space-y-2 px-4 pt-4 empty:hidden md:px-7">
            {store.health?.dryRun ? (
              <p role="status" className="rounded-lg border border-violet-500/50 bg-violet-950 px-4 py-2 text-sm text-violet-100">
                Dry run: sarpur logs what it would download and downloads nothing.
              </p>
            ) : null}
            {store.health?.update?.available ? (
              <p role="status" className="rounded-lg border border-sky-500/50 bg-sky-950 px-4 py-2 text-sm text-slate-100">
                sarpur {store.health.update.available} is out (this is {store.health.version}).{" "}
                {store.health.update.url ? (
                  <a className="rounded text-accent underline underline-offset-2 hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" href={store.health.update.url} target="_blank" rel="noreferrer">
                    What’s new
                  </a>
                ) : null}
              </p>
            ) : null}
            {catalogueFailed || ruvWarning ? (
              <p role="alert" className="rounded-lg border border-rose-500/50 bg-rose-950 px-4 py-2 text-sm text-rose-100">
                Couldn’t get the catalogue from RÚV{store.catalogue?.error ? `: ${store.catalogue.error}` : ""}. The next refresh or follow run tries again.
              </p>
            ) : null}
            {store.catalogue?.state === "loading" || (store.catalogue?.state === "refreshing" && store.shows.length === 0) ? (
              <p role="status" className="rounded-lg border border-sky-500/50 bg-sky-950 px-4 py-2 text-sm text-slate-100">
                {store.catalogue.state === "refreshing" ? "Fetching the catalogue from RÚV. The first time takes a few minutes." : "Loading the catalogue…"}
              </p>
            ) : null}
            {store.settings && !store.settings.autoEnabled && followedCount > 0 ? (
              <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-500/50 bg-amber-950 px-4 py-2 text-sm text-amber-100">
                <span>Followed shows aren’t downloaded: automatic downloads are off.</span>
                <Button size="sm" className="h-8 px-3 text-xs" onClick={() => openSettings("automatic-downloads")}>
                  Turn on
                </Button>
              </div>
            ) : null}
          </div>

          <div ref={contentRef} tabIndex={-1} className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col focus:outline-none">
            <Outlet />
          </div>

          <DownloadDock />
        </div>

        {/* Notices are a toast at the top of the window. */}
        <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4 md:left-60">
          <NoticeBar className="pointer-events-auto w-full max-w-lg" onDismiss={() => contentRef.current?.focus({ preventScroll: true })} />
        </div>
        <LiveNotice />
      </div>
    </BrowseContext.Provider>
  );
}

const navItem = (active: boolean) =>
  cn(
    "flex min-h-10 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 text-left text-sm transition-colors",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
    active ? "bg-raised font-semibold text-slate-100" : "text-slate-200 hover:bg-panel hover:text-slate-50",
  );

function NavCount({ children, strong = false }: { children: ReactNode; strong?: boolean }) {
  if (children === null || children === undefined || children === "") return null;
  return strong ? (
    <span className="ml-auto rounded-full bg-accent px-1.5 font-mono text-[11px] font-medium leading-5 text-rail">{children}</span>
  ) : (
    <span className="ml-auto pl-2 font-mono text-xs font-normal text-slate-400">{children}</span>
  );
}

function NavHeading({ children }: { children: ReactNode }) {
  return <p className="mx-2 mb-1.5 mt-3.5 hidden text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400 md:block">{children}</p>;
}

const number = (n: number) => n.toLocaleString("is-IS");

function Sidebar() {
  const store = useStore();
  const { reset, queueOpen, setQueueOpen } = useBrowse();
  const groups = useMemo(() => groupBySid(store.shows), [store.shows]);
  const perType = useMemo(() => {
    const counts: Record<ContentType, number> = { show: 0, movie_or_docu: 0, sport: 0 };
    for (const g of groups) counts[groupType(g)] += 1;
    return counts;
  }, [groups]);
  const followed = store.follows.length;
  const active = store.jobs.filter(isActive).length;

  return (
    <aside className="z-30 flex shrink-0 flex-col gap-3 border-b border-line bg-rail px-3 py-3 md:sticky md:top-0 md:h-dvh md:w-60 md:gap-5 md:overflow-y-auto md:border-b-0 md:border-r md:px-3.5 md:py-5">
      <Link
        to="/"
        onClick={(e) => {
          // reset() goes Home itself, after emptying the search and filters.
          e.preventDefault();
          reset();
        }}
        aria-label="Sarpur: back to Home"
        className="flex items-center gap-2.5 rounded-lg px-2 text-left text-slate-100 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0 text-accent" aria-hidden>
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <path d="M3 9h18M8 4v5M16 4v5" />
        </svg>
        <span className="text-[17px] font-bold">Sarpur</span>
        {store.health?.version ? <span className="ml-auto font-mono text-[11px] text-slate-400">{store.health.version}</span> : null}
      </Link>

      <nav aria-label="Main" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 md:mx-0 md:flex-col md:gap-0.5 md:overflow-visible md:px-0 md:pb-0">
        <NavLink to="/" end className={({ isActive }) => cn(navItem(isActive), "font-semibold text-[15px]")}>
          <House className="h-[18px] w-[18px] shrink-0" aria-hidden />
          Home
        </NavLink>
        <NavHeading>Catalogue</NavHeading>
        {TYPE_NAV.map(({ type, label }) => (
          <NavLink key={type} to={TYPE_PATH[type]} className={({ isActive }) => navItem(isActive)}>
            {label}
            <NavCount>{store.shows.length > 0 ? number(perType[type]) : null}</NavCount>
          </NavLink>
        ))}
        <NavHeading>Mine</NavHeading>
        <NavLink to="/following" className={({ isActive }) => navItem(isActive)}>
          Following
          <NavCount>{followed > 0 ? followed : null}</NavCount>
        </NavLink>
        <button type="button" aria-expanded={queueOpen} className={navItem(false)} onClick={() => setQueueOpen(!queueOpen)}>
          Downloads
          <NavCount strong>{active > 0 ? active : null}</NavCount>
        </button>
        {/* On a phone the rail is one row: Settings stays in it. */}
        <NavLink to="/settings" className={({ isActive }) => cn(navItem(isActive), "md:hidden")}>
          Settings
        </NavLink>
      </nav>

      <StatusCard />
      <NavLink to="/settings" className={({ isActive }) => cn(navItem(isActive), "-mt-2 hidden md:flex")}>
        <Settings className="h-4 w-4" aria-hidden />
        Settings
      </NavLink>
    </aside>
  );
}

/** What sarpur does in the background: the catalogue, follow runs, Plex. */
function StatusCard() {
  const { catalogue, refreshCatalogue, runStatus, settings, lastPlex } = useStore();
  const refreshing = catalogue?.state === "refreshing";
  const lastRun = runStatus?.lastRunAt ?? null;
  const nextRun = settings?.autoEnabled && lastRun ? new Date(time(lastRun) + settings.autoIntervalMinutes * 60_000).toISOString() : null;
  const healthy = catalogue?.state !== "failed" && runStatus?.lastRunState !== "error" && lastPlex?.state !== "failed";
  const runText = runStatus?.running
    ? "running…"
    : lastRun
      ? `${relativeTime(lastRun)}${runStatus?.lastRunState && runStatus.lastRunState !== "ok" ? ` · ${runStatus.lastRunState}` : ""}`
      : "never";

  return (
    <section aria-labelledby="status-title" className="mt-auto hidden flex-col gap-3 rounded-[10px] border border-line bg-panel p-3.5 md:flex">
      <div className="flex items-center gap-2">
        <span className={cn("h-2 w-2 rounded-full", healthy ? "bg-accent" : "bg-missing")} aria-hidden />
        <h2 id="status-title" className="text-sm font-semibold">
          {healthy ? "All good" : "Needs a look"}
        </h2>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-2.5 gap-y-1.5 font-mono text-xs">
        <dt className="text-slate-400">Catalogue</dt>
        <dd className="text-slate-200">{catalogue ? `${number(catalogue.count)} eps` : "…"}</dd>
        {catalogue?.loadedAt ? (
          <>
            <dt className="text-slate-400">Updated</dt>
            <dd className="text-slate-200">{relativeTime(catalogue.loadedAt)}</dd>
          </>
        ) : null}
        <dt className="text-slate-400">Last run</dt>
        <dd className="text-slate-200">{runText}</dd>
        <dt className="text-slate-400">Next run</dt>
        <dd className="text-slate-200">{settings && !settings.autoEnabled ? "off" : (relativeTime(nextRun) ?? "—")}</dd>
        {lastPlex ? (
          <>
            <dt className="text-slate-400">Plex</dt>
            <dd className={lastPlex.state === "failed" ? "text-missing" : "text-slate-200"}>{lastPlex.state === "ok" ? "refreshed" : lastPlex.state}</dd>
          </>
        ) : null}
      </dl>
      <Button size="sm" variant="secondary" className="h-8 text-xs" aria-disabled={refreshing} onClick={() => !refreshing && void refreshCatalogue()}>
        <RefreshCw className={cn("mr-2 h-3.5 w-3.5", refreshing && "motion-safe:animate-spin")} aria-hidden />
        {refreshing ? "Refreshing…" : "Refresh catalogue"}
      </Button>
    </section>
  );
}

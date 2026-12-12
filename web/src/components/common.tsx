import { cloneElement, isValidElement, type ReactElement, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { Check, Download, Library, Plus, RotateCcw, Search, X, XCircle } from "lucide-react";
import type { DownloadMode, Job, Show } from "@/api/types";
import { Button } from "@/components/ui/button";
import { useBrowse } from "@/components/Layout";
import { cn } from "@/lib/utils";
import { isActive, useStore } from "@/store";

/** A native modal <dialog>: Escape and a click on the backdrop close it, and
 * focus returns to whatever opened it. */
export function ModalDialog({
  onClose,
  className,
  labelledBy,
  children,
}: {
  onClose: () => void;
  className: string;
  labelledBy: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      className={cn("m-auto p-0 text-slate-100 backdrop:bg-black/70 backdrop:backdrop-blur-sm", className)}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {children}
    </dialog>
  );
}

export function SubtitleBadges({ show }: { show: Show }) {
  const is = show.subtitleLanguages.includes("is");
  const en = show.subtitleLanguages.includes("en");
  if (!is && !en && !show.englishSubtitled && show.downloadState !== "recorded") return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {show.downloadState === "recorded" ? (
        <span className="rounded bg-accent-soft px-1.5 py-0.5 font-mono text-[11px] text-slate-200">Downloaded before</span>
      ) : null}
      {is ? <span className="rounded bg-track px-1.5 py-0.5 font-mono text-[11px] text-slate-200">IS subtitles</span> : null}
      {en ? <span className="rounded bg-track px-1.5 py-0.5 font-mono text-[11px] text-slate-200">EN subtitles</span> : null}
      {show.englishSubtitled ? (
        <span className="rounded border border-line-strong px-1.5 py-0.5 font-mono text-[11px] text-slate-200">English video version</span>
      ) : null}
    </div>
  );
}

export function FollowButton({ sid, followed, label, compact = false }: { sid: string; followed: boolean; label: string; compact?: boolean }) {
  const { setFollowed } = useStore();
  return (
    // The name stays "Follow …" with aria-pressed; on hover and keyboard focus
    // a followed button says what a click does: Unfollow.
    <Button
      size="sm"
      variant={followed ? "default" : "secondary"}
      aria-pressed={followed}
      aria-label={`Follow ${label}`}
      onClick={() => void setFollowed(sid, !followed)}
      className={cn("group/follow", compact && "w-full text-xs")}
    >
      {followed ? (
        <>
          <span className="inline-flex items-center group-hover/follow:hidden group-focus-visible/follow:hidden">
            <Check className="mr-1.5 h-4 w-4" aria-hidden />
            Following
          </span>
          <span className="hidden items-center group-hover/follow:inline-flex group-focus-visible/follow:inline-flex">
            <X className="mr-1.5 h-4 w-4" aria-hidden />
            Unfollow
          </span>
        </>
      ) : (
        <>
          <Plus className="mr-1.5 h-4 w-4" aria-hidden />
          Follow
        </>
      )}
    </Button>
  );
}

/** Download and Library buttons; the browser's main action comes first and
 * is the primary button, the other shows only its icon. Shows progress while
 * a job for the pid runs. */
export function EpisodeActions({ show, onChoose }: { show: Show; onChoose: (mode: DownloadMode) => void }) {
  const { mainAction, jobs, allowRedownload } = useStore();
  const job = jobs.find((j) => j.pid === show.pid && isActive(j));
  const order: DownloadMode[] = mainAction === "library" ? ["library", "web"] : ["web", "library"];
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {show.downloadState === "recorded" ? (
        <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" onClick={() => void allowRedownload(show)}>
          <RotateCcw className="mr-1 h-3.5 w-3.5" aria-hidden />
          Include in follow runs
        </Button>
      ) : null}
      {order.map((mode, index) =>
        mode === "library" && show.downloadState === "library" ? (
          // In the library already: an inactive check the size of the Library button.
          <Button
            key={mode}
            size="sm"
            variant="secondary"
            aria-disabled
            aria-label={`${show.displayTitle} is in the library`}
            title="In the library"
            className={cn("relative h-8 cursor-default border-accent text-accent hover:bg-transparent", index > 0 && "w-8 px-0")}
          >
            {index === 0 ? (
              <span className="invisible flex items-center" aria-hidden>
                <Library className="mr-1.5 h-4 w-4" />
                Library
              </span>
            ) : null}
            <Check className={cn("h-4 w-4", index === 0 && "absolute inset-0 m-auto")} aria-hidden />
          </Button>
        ) : (
        <Button
          key={mode}
          size="sm"
          onClick={() => onChoose(mode)}
          aria-label={`${mode === "web" ? "Download" : "Library"}: ${show.displayTitle}`}
          title={index === 0 ? undefined : mode === "web" ? "Download to this computer" : "Download to library"}
          variant={index === 0 ? "default" : "secondary"}
          className={cn("relative h-8 overflow-hidden", index > 0 && "w-8 px-0")}
        >
          {job && job.mode === mode ? (
            <span
              className="absolute bottom-0 left-0 h-1 bg-rail/60 transition-[width] duration-200"
              style={{ width: `${Math.max(4, job.progress)}%` }}
            />
          ) : null}
          {mode === "web" ? <Download className={cn("h-4 w-4", index === 0 && "mr-1.5")} aria-hidden /> : <Library className={cn("h-4 w-4", index === 0 && "mr-1.5")} aria-hidden />}
          {index === 0 ? (mode === "web" ? "Download" : "Library") : null}
        </Button>
        ),
      )}
    </div>
  );
}

/** A labelled form control; the hint is its description, not part of its name. */
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const hintId = useId();
  const control =
    hint && isValidElement(children) ? cloneElement(children as ReactElement<{ "aria-describedby"?: string }>, { "aria-describedby": hintId }) : children;
  return (
    <div className="text-sm">
      <label className="block">
        <span className="mb-1 block font-medium text-slate-200">{label}</span>
        {control}
      </label>
      {hint ? (
        <p id={hintId} className="mt-1 text-xs text-slate-400">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Screen-reader announcements of the current notice. Always mounted, so a new
 * text is announced (a region inserted together with its text often isn't). */
export function LiveNotice() {
  const { notice } = useStore();
  return (
    <>
      <div role="status" className="sr-only">
        {notice?.kind === "status" ? notice.text : ""}
      </div>
      <div role="alert" className="sr-only">
        {notice?.kind === "error" ? notice.text : ""}
      </div>
    </>
  );
}

/** The current notice, with its action (Undo, mostly) when it has one. */
export function NoticeBar({ onDismiss, className }: { onDismiss?: () => void; className?: string }) {
  const { notice, clearNotice, fail } = useStore();
  const [undoing, setUndoing] = useState(false);
  const [held, setHeld] = useState(false);
  // A status goes by itself (later when it has an action, such as Undo), but
  // not while the pointer or focus is on it; an error stays until dismissed.
  useEffect(() => {
    if (!notice || notice.kind === "error" || held) return;
    const timer = window.setTimeout(clearNotice, notice.action ? 10_000 : 4_000);
    return () => window.clearTimeout(timer);
  }, [notice, held, clearNotice]);
  if (!notice) return null;
  const action = notice.action;
  return (
    <div
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHeld(false);
      }}
      className={cn(
        "flex items-center gap-x-3 rounded-lg border px-3.5 py-2.5 text-sm shadow-[0_12px_32px_rgba(0,0,0,0.6)]",
        notice.kind === "error" ? "border-rose-500/50 bg-rose-950 text-rose-100" : "border-accent/40 bg-panel text-slate-100",
        className,
      )}
    >
      <span className="min-w-0 flex-1 break-words">{notice.text}</span>
      {action ? (
        <Button
          variant="secondary"
          size="sm"
          className="h-7 px-2 text-xs"
          aria-disabled={undoing}
          onClick={async () => {
            if (undoing) return;
            setUndoing(true);
            try {
              await action.run();
              clearNotice();
            } catch (error) {
              fail(error, action.label === "Undo" ? "Couldn't undo" : "That didn't work");
            } finally {
              setUndoing(false);
            }
          }}
        >
          {action.label}
        </Button>
      ) : null}
      <button
        type="button"
        aria-label="Dismiss"
        className="rounded p-0.5 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        onClick={() => {
          clearNotice();
          onDismiss?.();
        }}
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}

/** A page's top bar: its heading, then its controls. */
export function PageHeader({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line px-4 py-4 md:px-7 md:py-[18px]">
      <div className="mr-2 flex min-w-0 flex-col gap-0.5">
        <h1 tabIndex={-1} className="wrap-anywhere text-[22px] font-bold leading-tight focus:outline-none">
          {title}
        </h1>
        {sub ? <p className="font-mono text-xs text-slate-400">{sub}</p> : null}
      </div>
      {children}
    </header>
  );
}

/** The catalogue search, in a page's top bar. */
export function SearchField() {
  const { query, showsLoading } = useStore();
  const { search } = useBrowse();
  const [text, setText] = useState(query);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => setText(query), [query]);
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        if (!showsLoading) search(text.trim());
      }}
      className="flex h-10 min-w-0 flex-1 basis-56 items-center gap-2 rounded-lg border border-line-strong bg-field pl-3 pr-1 focus-within:ring-2 focus-within:ring-accent"
    >
      <Search className="h-4 w-4 shrink-0 text-slate-300" aria-hidden />
      <input
        ref={ref}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Search by title"
        aria-label="Search by title"
        className="h-full min-w-0 flex-1 bg-transparent text-base text-slate-100 placeholder:text-slate-400 focus:outline-none sm:text-sm"
      />
      {text || query ? (
        <button
          type="button"
          aria-label="Clear the search"
          className="rounded-full p-1 text-slate-300 hover:bg-raised hover:text-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          onClick={() => {
            ref.current?.focus();
            setText("");
            if (query) search("");
          }}
        >
          <XCircle className="h-4 w-4" aria-hidden />
        </button>
      ) : null}
      <button
        type="submit"
        aria-disabled={showsLoading}
        className="h-8 rounded-md bg-raised px-3 text-xs font-medium text-slate-100 hover:bg-track focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        Search
      </button>
    </form>
  );
}

/** A two-or-more-way switch, as a group of pressed buttons. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  size = "md",
}: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
  size?: "sm" | "md";
}) {
  return (
    <div role="group" aria-label={label} className="flex shrink-0 overflow-hidden rounded-lg border border-line-strong">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "px-3.5 text-sm transition-colors focus-visible:relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent",
            size === "sm" ? "h-9 px-3" : "h-10",
            value === o.value ? "bg-slate-100 font-semibold text-rail" : "text-slate-200 hover:bg-raised",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export type Tone = "done" | "partial" | "busy" | "missing" | "idle";
const DOT: Record<Tone, string> = { done: "bg-accent", partial: "bg-partial", busy: "bg-busy", missing: "bg-missing", idle: "bg-idle" };

/** A coloured dot and its words. */
export function StatusDot({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 font-mono text-xs text-slate-300", className)}>
      <span className={cn("h-2 w-2 shrink-0 rounded-full", DOT[tone])} aria-hidden />
      {children}
    </span>
  );
}

/** Where an episode stands: in the library, being downloaded, or neither. */
export function episodeStatus(show: Show, jobs: Job[]): { tone: Tone; label: string } {
  const job = jobs.find((j) => j.pid === show.pid && isActive(j));
  if (job) return job.state === "running" ? { tone: "busy", label: `Downloading ${Math.round(job.progress)}%` } : { tone: "busy", label: "Waiting" };
  if (show.downloadState === "library") return { tone: "done", label: "In library" };
  if (show.downloadState === "recorded") return { tone: "partial", label: "Downloaded before" };
  return { tone: "idle", label: "Not downloaded" };
}

/** A thin bar for "how much". */
export function Meter({ value, tone = "done", label }: { value: number; tone?: Tone; label?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div
      className="h-1.5 overflow-hidden rounded-full bg-track"
      role={label ? "progressbar" : undefined}
      aria-label={label}
      aria-valuenow={label ? Math.round(pct) : undefined}
      aria-valuemin={label ? 0 : undefined}
      aria-valuemax={label ? 100 : undefined}
      aria-hidden={label ? undefined : true}
    >
      <div className={cn("h-full rounded-full transition-[width] duration-300", DOT[tone])} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** A poster image, or the title on a tint when there is none. */
export function Poster({ src, title, className, alt = "" }: { src: string | null; title: string; className?: string; alt?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={cn("relative overflow-hidden bg-raised", className)}>
      {src && !failed ? (
        <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-cover" />
      ) : (
        <div lang="is" aria-hidden className="flex h-full w-full items-end p-3 text-left text-sm font-bold leading-tight text-slate-200 wrap-anywhere hyphens-auto">
          {title}
        </div>
      )}
    </div>
  );
}

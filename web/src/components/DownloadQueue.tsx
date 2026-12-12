import { useEffect, useRef, useState } from "react";
import { ChevronUp, RotateCcw, X } from "lucide-react";
import type { Job } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Meter, Segmented, type Tone } from "@/components/common";
import { useBrowse } from "@/components/Layout";
import { cn } from "@/lib/utils";
import { isActive, useStore } from "@/store";

const STATE_LABEL: Record<Job["state"], string> = {
  queued: "Waiting",
  running: "Downloading",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
};
const STATE_TONE: Record<Job["state"], Tone> = {
  queued: "idle",
  running: "busy",
  completed: "done",
  failed: "missing",
  cancelled: "idle",
};

type Tab = "all" | "active" | "done" | "failed";
const IN_TAB: Record<Tab, (job: Job) => boolean> = {
  all: () => true,
  active: isActive,
  done: (job) => job.state === "completed",
  failed: (job) => job.state === "failed" || job.state === "cancelled",
};

/**
 * The downloads, docked at the bottom of the page. Closed, it shows a line
 * with what is downloading now (nothing when nothing is); open, every job.
 */
export function DownloadDock() {
  const { jobs, removeJob, retryJob, clearJobs } = useStore();
  const { queueOpen: open, setQueueOpen } = useBrowse();
  const [tab, setTab] = useState<Tab>("all");
  const openRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const toggled = useRef(false);
  const setOpen = (value: boolean) => {
    toggled.current = true;
    setQueueOpen(value);
  };
  // Opening moves focus into the panel; closing back to the line's button.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (open) closeRef.current?.focus();
    else if (toggled.current) openRef.current?.focus();
    toggled.current = false;
  }, [open]);

  const active = jobs.filter(isActive);
  const running = jobs.filter((j) => j.state === "running");
  const completed = jobs.filter((j) => j.state === "completed").length;
  const cancelled = jobs.filter((j) => j.state === "cancelled").length;
  const counts: Record<Tab, number> = {
    all: jobs.length,
    active: active.length,
    done: completed,
    failed: jobs.filter(IN_TAB.failed).length,
  };
  const shown = jobs.filter(IN_TAB[tab]);

  if (!open) {
    if (active.length === 0) return null;
    return (
      <section
        aria-label="Downloading"
        className="sticky bottom-0 z-20 mx-0 flex flex-wrap items-center gap-x-5 gap-y-2.5 border border-b-0 border-line-strong bg-panel px-4 py-3 shadow-[0_-12px_32px_rgba(0,0,0,0.35)] md:mx-7 md:rounded-t-xl"
      >
        <h2 className="text-sm font-semibold tabular-nums">Downloading {active.length}</h2>
        {(running.length ? running : active).slice(0, 2).map((job) => (
          <div key={job.id} className="flex min-w-0 flex-1 basis-60 items-center gap-2.5">
            <span lang="is" className="truncate text-sm">
              {job.title}
            </span>
            <div className="min-w-16 flex-1">
              <Meter value={job.progress} tone="done" />
            </div>
            <span className="font-mono text-xs text-slate-300">{job.state === "queued" ? "waiting" : `${Math.round(job.progress)}%`}</span>
          </div>
        ))}
        <Button ref={openRef} size="sm" variant="ghost" aria-expanded={false} className="ml-auto h-8 text-accent hover:text-accent-hover" onClick={() => setOpen(true)}>
          <ChevronUp className="mr-1.5 h-4 w-4" aria-hidden />
          Open downloads
        </Button>
      </section>
    );
  }

  return (
    <aside
      aria-label="Download queue"
      className="sticky bottom-0 z-20 mx-0 flex max-h-[70dvh] flex-col border border-b-0 border-line-strong bg-panel shadow-[0_-12px_32px_rgba(0,0,0,0.35)] md:mx-7 md:rounded-t-xl"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line-strong px-4 py-2.5">
        <h2 ref={headingRef} tabIndex={-1} className="rounded text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          Downloads
        </h2>
        <Segmented
          label="Show downloads"
          size="sm"
          value={tab}
          onChange={setTab}
          options={[
            { value: "all", label: `All ${counts.all}` },
            { value: "active", label: `Active ${counts.active}` },
            { value: "done", label: `Done ${counts.done}` },
            { value: "failed", label: `Stopped ${counts.failed}` },
          ]}
        />
        <div className="ml-auto flex items-center gap-1">
          {completed > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-xs"
              onClick={async () => {
                headingRef.current?.focus();
                await clearJobs("completed");
              }}
            >
              Clear completed
            </Button>
          ) : null}
          {cancelled > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-xs"
              onClick={async () => {
                headingRef.current?.focus();
                await clearJobs("cancelled");
              }}
            >
              Clear cancelled
            </Button>
          ) : null}
          <Button
            ref={closeRef}
            variant="ghost"
            size="sm"
            aria-expanded
            aria-label="Close the download queue"
            title="Close; downloads continue in the background"
            className="h-8 w-8 p-0"
            onClick={() => setOpen(false)}
          >
            <X className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      </div>
      {shown.length === 0 ? (
        <p className="px-4 py-4 text-sm text-slate-300">{jobs.length === 0 ? "Nothing downloaded yet. Use Library or Download on an episode." : "Nothing here."}</p>
      ) : (
        <ul className="overflow-y-auto overscroll-contain px-4 pb-2.5 pt-1">
          {shown.map((job) => (
            <li key={job.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-line py-2.5 last:border-b-0">
              <div className="min-w-0 flex-1 basis-56">
                <p lang="is" className="wrap-anywhere hyphens-auto text-sm font-medium">
                  {job.title}
                </p>
                <p className="font-mono text-xs text-slate-300">
                  {job.mode === "library" ? "Library" : "This computer"}
                  {job.priority === "scheduled" ? " · followed" : ""}
                </p>
              </div>
              <div className="min-w-24 flex-1 basis-40">
                <Meter value={job.progress} tone={STATE_TONE[job.state]} label={`${job.title} progress`} />
              </div>
              <span className={cn("w-28 text-right font-mono text-xs", job.state === "failed" ? "text-missing" : "text-slate-200")}>
                {STATE_LABEL[job.state]}
                {job.state === "running" ? ` ${Math.round(job.progress)}%` : ""}
              </span>
              <div className="flex shrink-0 items-center gap-1">
                {job.state === "failed" || job.state === "cancelled" ? (
                  <Button variant="secondary" size="sm" className="h-8 px-2.5 text-xs" onClick={() => void retryJob(job)}>
                    <RotateCcw className="mr-1 h-3.5 w-3.5" aria-hidden />
                    Retry
                  </Button>
                ) : null}
                {isActive(job) ? (
                  <Button variant="ghost" size="sm" aria-label={`Stop ${job.title}`} title="Stop" className="h-8 w-8 p-0" onClick={() => void removeJob(job)}>
                    <X className="h-4 w-4" aria-hidden />
                  </Button>
                ) : null}
              </div>
              <JobNote job={job} />
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}

function JobNote({ job }: { job: Job }) {
  const note = (text: string, className = "text-slate-300") => <p className={cn("basis-full text-xs", className)}>{text}</p>;
  if (job.mode === "web" && isActive(job)) return note("Keep this tab open; the file is saved when the download finishes.");
  if (job.state === "running" && job.message && job.message !== "Downloading") return note(job.message);
  if (job.state === "failed")
    return (
      <div className="basis-full text-xs">
        <p className="text-missing">The download failed. Retry, or check that the episode is still on RÚV.</p>
        {job.error || job.message ? <p className="mt-0.5 break-words text-slate-400">{job.error || job.message}</p> : null}
      </div>
    );
  if (job.state === "cancelled") return note("Stopped before it finished.");
  if (job.state === "completed")
    return (
      <p className="basis-full text-xs text-accent">
        {job.message === "Already in the library" ? "Already in the library." : "Done."}
        {job.mode === "web"
          ? job.files.map((file) => (
              <a key={file.url} href={file.url} download={file.name} className="ml-2 rounded underline hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                Save again{job.files.length > 1 ? `: ${file.name}` : ""}
              </a>
            ))
          : null}
      </p>
    );
  return null;
}

import { useEffect, useRef, useState } from "react";
import { ChevronUp, RotateCcw, X } from "lucide-react";
import type { Job } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Meter, ModalDialog, type Tone } from "@/components/common";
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

/**
 * The downloads, docked at the bottom of the page. Closed, it shows a line
 * with what is downloading now (nothing when nothing is); open, every job.
 */
export function DownloadDock() {
  const { jobs, removeJob, retryJob, clearJobs } = useStore();
  const { queueOpen: open, setQueueOpen } = useBrowse();
  const [confirming, setConfirming] = useState(false);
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
  const clear = async (stopActive: boolean) => {
    setConfirming(false);
    headingRef.current?.focus();
    await clearJobs(stopActive);
  };

  if (!open) {
    if (active.length === 0) return null;
    return (
      <section
        aria-label="Downloading"
        className="sticky bottom-0 z-20 mx-0 flex flex-wrap items-center gap-x-5 gap-y-2.5 border border-b-0 border-line-strong bg-panel px-4 py-2.5 shadow-[0_-12px_32px_rgba(0,0,0,0.5)] md:ml-auto md:mr-7 md:w-[560px] md:max-w-[calc(100%-3.5rem)] md:rounded-t-xl"
      >
        <h2 className="text-sm font-semibold tabular-nums">Downloading {active.length}</h2>
        {(running.length ? running : active).slice(0, 1).map((job) => (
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
        <Button ref={openRef} size="sm" variant="ghost" aria-expanded={false} aria-label="Open downloads" className="ml-auto h-8 text-accent hover:text-accent-hover" onClick={() => setOpen(true)}>
          <ChevronUp className="mr-1.5 h-4 w-4" aria-hidden />
          Open
        </Button>
      </section>
    );
  }

  return (
    <aside
      aria-label="Download queue"
      className="sticky bottom-0 z-20 mx-0 flex max-h-[50dvh] flex-col border border-b-0 border-line-strong bg-panel shadow-[0_-12px_32px_rgba(0,0,0,0.5)] md:ml-auto md:mr-7 md:w-[560px] md:max-w-[calc(100%-3.5rem)] md:rounded-t-xl"
    >
      <div className="flex items-center gap-3 border-b border-line-strong py-1.5 pl-4 pr-2">
        <h2 ref={headingRef} tabIndex={-1} className="rounded text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          Downloads
          {jobs.length > 0 ? <span className="ml-2 font-mono text-xs font-normal text-slate-400">{active.length > 0 ? `${active.length} active · ${jobs.length}` : jobs.length}</span> : null}
        </h2>
        <div className="ml-auto flex items-center gap-1">
          {jobs.length > 0 ? (
            <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => (active.length > 0 ? setConfirming(true) : void clear(false))}>
              Clear
            </Button>
          ) : null}
          <Button
            ref={closeRef}
            variant="ghost"
            size="sm"
            aria-expanded
            aria-label="Close the download queue"
            title="Close; downloads continue in the background"
            className="h-7 w-7 p-0"
            onClick={() => setOpen(false)}
          >
            <X className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      </div>
      {jobs.length === 0 ? (
        <p className="px-4 py-3 text-sm text-slate-300">Nothing downloaded yet. Use Library or Download on an episode.</p>
      ) : (
        <ul className="overflow-y-auto overscroll-contain px-4">
          {jobs.map((job) => (
            <li key={job.id} className="flex items-center gap-3 border-b border-line py-1.5 last:border-b-0">
              <div className="min-w-0 flex-1">
                <p lang="is" className="truncate text-sm" title={job.title}>
                  {job.title}
                  <span className="ml-2 font-mono text-[11px] text-slate-400">
                    {job.mode === "library" ? "Library" : "This computer"}
                    {job.priority === "scheduled" ? " · followed" : ""}
                  </span>
                </p>
                <JobNote job={job} />
              </div>
              {isActive(job) ? (
                <div className="hidden w-28 sm:block">
                  <Meter value={job.progress} tone={STATE_TONE[job.state]} label={`${job.title} progress`} />
                </div>
              ) : null}
              <span className={cn("w-24 shrink-0 text-right font-mono text-xs", job.state === "failed" ? "font-semibold text-missing" : job.state === "completed" ? "text-accent" : "text-slate-300")}>
                {STATE_LABEL[job.state]}
                {job.state === "running" ? ` ${Math.round(job.progress)}%` : ""}
              </span>
              <div className="flex shrink-0 items-center">
                {job.state === "failed" || job.state === "cancelled" ? (
                  <Button variant="ghost" size="sm" aria-label={`Retry ${job.title}`} title="Retry" className="h-7 w-7 p-0" onClick={() => void retryJob(job)}>
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={isActive(job) ? `Stop ${job.title}` : `Remove ${job.title}`}
                  title={isActive(job) ? "Stop" : "Remove from the list"}
                  className="h-7 w-7 p-0"
                  onClick={() => void removeJob(job)}
                >
                  <X className="h-4 w-4" aria-hidden />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {confirming ? (
        <ModalDialog onClose={() => setConfirming(false)} labelledBy="clear-title" className="w-[calc(100%-2rem)] max-w-md rounded-xl border border-line-strong bg-panel shadow-2xl">
          <div className="space-y-3 p-5">
            <h2 id="clear-title" className="text-base font-semibold">
              {active.length === 1 ? "1 download is still in progress" : `${active.length} downloads are still in progress`}
            </h2>
            <p className="text-sm text-slate-300">Stop them and clear the whole list, or clear only the finished ones?</p>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
                Cancel
              </Button>
              <Button variant="secondary" size="sm" onClick={() => void clear(false)}>
                Clear finished
              </Button>
              <Button size="sm" onClick={() => void clear(true)}>
                Stop and clear all
              </Button>
            </div>
          </div>
        </ModalDialog>
      ) : null}
    </aside>
  );
}

function JobNote({ job }: { job: Job }) {
  const note = (text: string, className = "text-slate-400") => <p className={cn("truncate text-xs", className)} title={text}>{text}</p>;
  if (job.mode === "web" && isActive(job)) return note("Keep this tab open; the file is saved when the download finishes.");
  if (job.state === "running" && job.message && job.message !== "Downloading") return note(job.message);
  if (job.state === "failed") return note(job.error || job.message || "Check that the episode is still on RÚV.", "text-slate-300");
  if (job.state === "completed" && job.message === "Already in the library") return note("Already in the library.");
  if (job.state === "completed" && job.mode === "web" && job.files.length > 0)
    return (
      <p className="text-xs">
        {job.files.map((file) => (
          <a key={file.url} href={file.url} download={file.name} className="mr-2 rounded text-accent underline hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            Save again{job.files.length > 1 ? `: ${file.name}` : ""}
          </a>
        ))}
      </p>
    );
  return null;
}

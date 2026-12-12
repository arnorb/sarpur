import { useEffect, useState } from "react";
import { FolderOpen, Languages } from "lucide-react";
import type { DownloadMode, Show } from "@/api/types";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/common";
import { type DirectoryHandle, ensureWritable, folderPickerAvailable, loadDefaultFolder, pickFolder } from "@/lib/browser";
import { useStore } from "@/store";

const LANGUAGES = [
  { code: "is", label: "Icelandic" },
  { code: "en", label: "English" },
];

/**
 * What the episode buttons do: a library download is queued at once with
 * every subtitle language the episode has; a download to this computer asks
 * first (subtitles, folder) in the dialog this returns.
 */
export function useDownloadChoice() {
  const { download } = useStore();
  const [shows, setShows] = useState<Show[] | null>(null);
  const choose = (list: Show[], mode: DownloadMode) => {
    if (mode === "library") void download(list, "library", LANGUAGES.map((l) => l.code));
    else setShows(list);
  };
  const dialog = shows ? <DownloadDialog shows={shows} onClose={() => setShows(null)} /> : null;
  return { choose, dialog };
}

/** Download to this computer: subtitle files and the folder. */
function DownloadDialog({ shows, onClose }: { shows: Show[]; onClose: () => void }) {
  const { download, fail } = useStore();
  const has = (code: string) => shows.some((s) => s.subtitleLanguages.includes(code));
  const [languages, setLanguages] = useState<string[]>(() => (has("is") ? ["is"] : []));
  const [defaultFolder, setDefaultFolder] = useState<DirectoryHandle | null>(null);
  const picker = folderPickerAvailable();

  useEffect(() => {
    if (picker) loadDefaultFolder().then(setDefaultFolder, () => undefined);
  }, [picker]);

  const start = async (folder?: DirectoryHandle) => {
    onClose();
    await download(shows, "web", languages, folder);
  };
  const withFolder = async (get: () => Promise<DirectoryHandle>) => {
    try {
      // Ask for access while the click still counts as a user action; when
      // the download finishes it's too late to prompt.
      await start(await get());
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      fail(error, "Couldn't use that folder");
    }
  };

  return (
    <ModalDialog onClose={onClose} labelledBy="download-title" className="w-[calc(100%-2rem)] max-w-lg rounded-xl border border-slate-700 bg-slate-900 shadow-2xl">
      <div className="border-b border-slate-800 p-4">
        <h2 id="download-title" className="text-lg font-semibold text-slate-100">
          Download to this computer
        </h2>
        <p lang="is" className="mt-1 wrap-anywhere hyphens-auto text-sm text-slate-300">
          {shows.length === 1 ? shows[0].displayTitle : `${shows.length} episodes selected`}
        </p>
      </div>
      <div className="space-y-4 p-4">
        <fieldset>
          <legend className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-200">
            <Languages className="h-4 w-4 text-sky-400" aria-hidden />
            Subtitle files
          </legend>
          <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/50 p-3">
            {LANGUAGES.map(({ code, label }) => (
              <label key={code} className={`flex items-center gap-2 text-sm ${has(code) ? "text-slate-100" : "text-slate-400"}`}>
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-sky-500"
                  checked={languages.includes(code)}
                  disabled={!has(code)}
                  onChange={(e) =>
                    setLanguages((current) => (e.target.checked ? [...current.filter((l) => l !== code), code] : current.filter((l) => l !== code)))
                  }
                />
                {label}
                {has(code) ? "" : " (not available)"}
              </label>
            ))}
          </div>
          {shows.some((s) => s.englishSubtitled) ? (
            <p className="mt-2 rounded-md border border-slate-600 bg-slate-800 px-3 py-2 text-xs text-slate-100">
              This is RÚV’s English-subtitled video version; its English subtitles are part of the picture.
            </p>
          ) : null}
        </fieldset>

        <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3">
          <p className="mb-1 flex items-center gap-2 text-sm font-medium text-slate-200">
            <FolderOpen className="h-4 w-4 text-sky-400" aria-hidden />
            Save on this computer
          </p>
          <p className="text-xs leading-relaxed text-slate-300">
            {picker
              ? defaultFolder
                ? `Your default is “${defaultFolder.name}”. You can also use the browser’s download folder or choose another folder just this once.`
                : "Use the browser’s download folder, or choose a folder for this download. You can set a default under Settings."
              : "This browser can’t save into a chosen folder. The file goes to the browser’s download folder."}
          </p>
          <p className="mt-2 text-xs text-slate-300">Keep this tab open; the file is saved when the download finishes.</p>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {defaultFolder ? (
            <Button
              onClick={() =>
                void withFolder(async () => {
                  await ensureWritable(defaultFolder);
                  return defaultFolder;
                })
              }
            >
              <FolderOpen className="mr-2 h-4 w-4" aria-hidden />
              Use {defaultFolder.name}
            </Button>
          ) : null}
          <Button variant={defaultFolder || picker ? "secondary" : "default"} onClick={() => void start()}>
            Use browser folder
          </Button>
          {picker ? (
            <Button variant={defaultFolder ? "secondary" : "default"} onClick={() => void withFolder(pickFolder)}>
              <FolderOpen className="mr-2 h-4 w-4" aria-hidden />
              Choose a folder
            </Button>
          ) : null}
        </div>
      </div>
    </ModalDialog>
  );
}

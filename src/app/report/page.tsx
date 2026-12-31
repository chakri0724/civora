"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useCivora } from "@/lib/store";
import { requestAuth } from "@/components/AppShell";
import { CATEGORIES, SEV_CADENCE_DAYS, SEV_NAME } from "@/domain/ladder";
import { medianDays, HISTORY } from "@/domain/severity";
import type { Severity } from "@/domain/types";
import { CreateIssueSchema } from "@/domain/schemas";
import { ALLOWED_IMAGE_TYPES, MAX_INPUT_PHOTO_BYTES, compressPhoto } from "@/utils/photo";

const MAX_PHOTOS = 4;
const MIN_TITLE_LENGTH = 5;
const MAX_TITLE_LENGTH = 120;
const MAX_DESCRIPTION_LENGTH = 2000;

interface PhotoAttachment {
  src: string;
  metadataKey: string;
  name: string;
}

export default function ReportPage() {
  const router = useRouter();
  const user = useCivora((s) => s.user);
  const fileIssue = useCivora((s) => s.fileIssue);
  const setDatabaseIssues = useCivora((s) => s.setDatabaseIssues);

  const [title, setTitle] = useState("");
  const [cat, setCat] = useState<string>(CATEGORIES[0]);
  const [sev, setSev] = useState<Severity>(2);
  const [desc, setDesc] = useState("");
  const [photos, setPhotos] = useState<PhotoAttachment[]>([]);
  const [photoError, setPhotoError] = useState("");
  const [titleError, setTitleError] = useState("");
  const [processingPhotos, setProcessingPhotos] = useState(0);
  const [areas, setAreas] = useState<Array<{ id: string; name: string }>>([]);
  const [areaId, setAreaId] = useState("");
  const [databaseConfigured, setDatabaseConfigured] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const pendingPhotoKeys = useRef(new Set<string>());

  useEffect(() => {
    void fetch("/api/areas")
      .then((response) => response.ok ? response.json() : null)
      .then((payload) => {
        if (!payload?.configured || !Array.isArray(payload.areas)) return;
        setDatabaseConfigured(true);
        setAreas(payload.areas);
        setAreaId((current) => current || payload.areas[0]?.id || "");
      })
      .catch(() => {});
  }, []);

  function handleFiles(files: FileList | null) {
    if (!files) return;
    const errors: string[] = [];
    const batchKeys = new Set<string>();
    setPhotoError("");
    Array.from(files).forEach((f) => {
      if (!ALLOWED_IMAGE_TYPES.has(f.type)) {
        errors.push(`${f.name}: choose a JPEG, PNG, or WebP image.`);
        return;
      }
      if (f.size > MAX_INPUT_PHOTO_BYTES) {
        errors.push(`${f.name}: the original photo must be 20 MB or smaller.`);
        return;
      }
      const metadataKey = `${f.name}\u0000${f.type}\u0000${f.size}\u0000${f.lastModified}`;
      if (batchKeys.has(metadataKey) || pendingPhotoKeys.current.has(metadataKey)) return;
      const isReplacement = photos.some((photo) => photo.metadataKey === metadataKey);
      const pendingNewPhotos = [...pendingPhotoKeys.current].filter(
        (key) => !photos.some((photo) => photo.metadataKey === key)
      ).length;
      if (!isReplacement && photos.length + pendingNewPhotos >= MAX_PHOTOS) {
        errors.push(`You can attach up to ${MAX_PHOTOS} photos per issue.`);
        return;
      }
      batchKeys.add(metadataKey);
      pendingPhotoKeys.current.add(metadataKey);
      setProcessingPhotos((count) => count + 1);
      void compressPhoto(f)
        .then((src) =>
          setPhotos((current) => {
            // The compressed image is a stable content fingerprint for repeated selections,
            // including when camera/file-picker metadata differs between selections.
            const existingIndex = current.findIndex(
              (photo) => photo.metadataKey === metadataKey || photo.src === src
            );
            const attachment = { src, metadataKey, name: f.name };
            if (existingIndex < 0) return [...current, attachment];
            const next = [...current];
            next[existingIndex] = attachment;
            return next;
          })
        )
        .catch((error: unknown) => {
          const message = error instanceof Error ? error.message : "the image could not be processed.";
          setPhotoError((current) => [current, `${f.name}: ${message}`].filter(Boolean).join(" "));
        })
        .finally(() => {
          pendingPhotoKeys.current.delete(metadataKey);
          setProcessingPhotos((count) => Math.max(0, count - 1));
        });
    });
    if (errors.length) setPhotoError(errors.join(" "));
  }

  async function submit() {
    if (processingPhotos > 0) {
      setPhotoError("Please wait for photo compression to finish before filing.");
      return;
    }
    const result = CreateIssueSchema.safeParse({
      title,
      cat,
      declaredSev: sev,
      desc,
      photos: photos.map((photo) => photo.src),
    });
    if (!result.success) {
      const issue = result.error.issues[0];
      if (issue?.path[0] === "title") setTitleError(issue.message);
      else setPhotoError(issue?.message ?? "Please check the issue details and try again.");
      return;
    }
    setTitleError("");
    setPhotoError("");
    if (!user.verified) {
      requestAuth();
      return;
    }
    if (databaseConfigured) {
      if (!areaId) {
        setPhotoError("Choose a reporting area before filing.");
        return;
      }
      setSubmitting(true);
      try {
        const response = await fetch("/api/issues", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ title: result.data.title, cat: result.data.cat, declaredSev: result.data.declaredSev, desc: result.data.desc, areaId }),
        });
        if (!response.ok) {
          const payload = await response.json().catch(() => null);
          setPhotoError(payload?.error ?? "The report could not be saved. Please try again.");
          return;
        }
        const feedResponse = await fetch("/api/issues");
        if (feedResponse.ok) {
          const payload = await feedResponse.json();
          if (Array.isArray(payload.issues)) setDatabaseIssues(payload.issues);
        }
      } catch {
        setPhotoError("Could not reach the server. Your report has not been saved.");
        return;
      } finally {
        setSubmitting(false);
      }
    } else {
      fileIssue(result.data);
    }
    setTitle("");
    setDesc("");
    setPhotos([]);
    pendingPhotoKeys.current.clear();
    setSev(2);
    setPhotoError("");
    router.push("/feed");
  }

  const days = SEV_CADENCE_DAYS[sev];
  const med = medianDays(cat);
  const n = (HISTORY[cat] ?? []).length;

  return (
    <div className="bg-card border border-line rounded-2xl p-[15px] shadow-sm">
      <div className="flex items-center gap-2.5 bg-ladder/[0.07] border border-dashed border-ladder rounded-xl px-3.5 py-3 mb-3.5 text-[13px] text-ladder font-semibold">
        <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={2}>
          <path d="M12 21s-7-6.3-7-11a7 7 0 1 1 14 0c0 4.7-7 11-7 11z" />
          <circle cx="12" cy="10" r="2.5" />
        </svg>
        {databaseConfigured ? "Select your reporting area" : "Local area"}
      </div>

      {databaseConfigured && (
        <div className="mb-3.5">
          <label htmlFor="report-area" className="block text-[11px] uppercase tracking-wide text-muted font-bold mb-1.5">Ward or local area</label>
          <select id="report-area" value={areaId} onChange={(event) => setAreaId(event.target.value)} className="w-full text-base bg-paper border border-line rounded-xl px-3 py-3 outline-none focus:border-ladder">
            {areas.length === 0 && <option value="">No reporting areas configured</option>}
            {areas.map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
          </select>
        </div>
      )}

      <label className="block text-[11px] uppercase tracking-wide text-muted font-bold mb-1.5">Photo evidence — needed to escalate</label>
      <div className="flex gap-2.5 mb-1">
        <label className="flex-1 border-[1.5px] border-dashed border-line bg-paper rounded-xl py-4 px-2.5 flex flex-col items-center gap-1.5 text-muted text-xs font-semibold active:border-ladder cursor-pointer">
          <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={1.9}>
            <path d="M4 8h3l1.5-2h7L17 8h3v11H4z" />
            <circle cx="12" cy="13" r="3.2" />
          </svg>
          Take photo
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            multiple
            className="hidden"
            onChange={(e) => {
              handleFiles(e.currentTarget.files);
              e.currentTarget.value = "";
            }}
          />
        </label>
        <label className="flex-1 border-[1.5px] border-dashed border-line bg-paper rounded-xl py-4 px-2.5 flex flex-col items-center gap-1.5 text-muted text-xs font-semibold active:border-ladder cursor-pointer">
          <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={1.9}>
            <rect x="4" y="5" width="16" height="14" rx="2" />
            <path d="M4 15l4-4 3 3 4-5 5 6" />
          </svg>
          Upload
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={(e) => {
              handleFiles(e.currentTarget.files);
              e.currentTarget.value = "";
            }}
          />
        </label>
      </div>
      <div className="text-[10.5px] text-muted mb-1" aria-live="polite">
        JPEG, PNG, or WebP · up to {MAX_PHOTOS} photos · originals up to {MAX_INPUT_PHOTO_BYTES / (1024 * 1024)} MB; compressed before storing
      </div>
      <div className="text-[10.5px] text-muted mb-1">Selecting the same file again replaces its existing attachment.</div>
      {databaseConfigured && <div className="text-[10.5px] text-muted mb-2">Photo upload is not connected yet. Attached previews stay on this device and will not be included with the saved report.</div>}
      {photoError && <div role="alert" className="text-[11px] text-red-700 dark:text-red-300 mb-2">{photoError}</div>}
      {photos.length > 0 && (
        <div className="flex gap-2 flex-wrap mt-2.5">
          {photos.map(({ src, metadataKey, name }, i) => (
            <div key={metadataKey} className="relative w-[70px] h-[70px] rounded-xl overflow-hidden border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`attachment ${i + 1}: ${name}`} className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))}
                aria-label={`Remove photo ${name}`}
                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-ink/70 text-white text-[13px] flex items-center justify-center"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3.5">
        <label className="block text-[11px] uppercase tracking-wide text-muted font-bold mb-1.5">What&apos;s wrong</label>
        <input
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (titleError) setTitleError("");
          }}
          maxLength={MAX_TITLE_LENGTH}
          aria-invalid={Boolean(titleError)}
          aria-describedby={titleError ? "issue-title-error" : undefined}
          placeholder="e.g. Streetlight out on 4th Cross"
          className="w-full text-base bg-paper border border-line rounded-xl px-3 py-3 outline-none focus:border-ladder"
        />
        <div className="flex justify-between text-[10.5px] text-muted mt-1">
          {titleError ? <span id="issue-title-error" role="alert" className="text-red-700">{titleError}</span> : <span>Enter {MIN_TITLE_LENGTH}–{MAX_TITLE_LENGTH} characters.</span>}
          <span>{title.length}/{MAX_TITLE_LENGTH}</span>
        </div>
      </div>

      <div className="mt-3.5">
        <label className="block text-[11px] uppercase tracking-wide text-muted font-bold mb-1.5">Category</label>
        <select value={cat} onChange={(e) => setCat(e.target.value)} className="w-full text-base bg-paper border border-line rounded-xl px-3 py-3 outline-none focus:border-ladder">
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>

      <div className="mt-3.5">
        <label className="block text-[11px] uppercase tracking-wide text-muted font-bold mb-1.5">How severe is it? (your view)</label>
        <select
          value={sev}
          onChange={(e) => setSev(Number(e.target.value) as Severity)}
          className="w-full text-base bg-paper border border-line rounded-xl px-3 py-3 outline-none focus:border-ladder"
        >
          <option value={1}>Low — minor, no urgency</option>
          <option value={2}>Moderate — affects daily life</option>
          <option value={3}>High — unsafe or many affected</option>
          <option value={4}>Critical — danger to life / large-scale</option>
        </select>
      </div>

      <div className="mt-3.5">
        <label className="block text-[11px] uppercase tracking-wide text-muted font-bold mb-1.5">Details</label>
        <textarea
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          maxLength={MAX_DESCRIPTION_LENGTH}
          placeholder="What's wrong and since when?"
          className="w-full text-base bg-paper border border-line rounded-xl px-3 py-3 outline-none focus:border-ladder resize-none min-h-[66px]"
        />
        <div className="text-[10.5px] text-muted text-right mt-1">{desc.length}/{MAX_DESCRIPTION_LENGTH}</div>
      </div>

      <div className="my-3.5 p-3 rounded-xl bg-paper border border-line">
        <div className="text-[11px] font-bold uppercase tracking-wide text-muted mb-2.5">What happens after you file</div>
        <div className="text-[11.5px] text-muted leading-relaxed mb-2">
          At <b className="text-ink">{SEV_NAME[sev]}</b> severity, if nobody acts it moves up to the next authority about every{" "}
          <b className="text-ink">
            {days} day{days > 1 ? "s" : ""}
          </b>
          . That&apos;s the escalation schedule — something we control and keep.
        </div>
        {med != null && (
          <div className="text-[11.5px] text-muted leading-relaxed">
            For reference, past <b className="text-ink">{cat}</b> issues in this area were resolved in a{" "}
            <b className="text-ink">median of ~{med} days</b> (from {n} resolved cases). Historical — <b>not a guarantee</b>.
          </div>
        )}
      </div>

      <button
        onClick={submit}
        disabled={processingPhotos > 0 || submitting}
        className="w-full bg-ink text-paper text-[15px] font-bold py-3.5 rounded-[14px] active:scale-[0.985] active:bg-escalate disabled:opacity-60 disabled:cursor-wait"
      >
        {processingPhotos > 0 ? "Preparing photos…" : submitting ? "Saving report…" : user.verified ? "File issue" : "Verify your number to file"}
      </button>

      <div className="text-[11px] text-[#8a6a1f] dark:text-amber mt-3 px-3 py-2.5 bg-amber/10 rounded-[10px] leading-snug">
        <b>Anti-abuse:</b> an issue is filed right away, but it won&apos;t escalate until it clears the credibility check —
        verified reporter + a photo + at least 3 “me too” confirmations. Higher severity → shorter deadline per rung.
      </div>
    </div>
  );
}

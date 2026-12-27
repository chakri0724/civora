"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useCivora } from "@/lib/store";
import { requestAuth } from "@/components/AppShell";
import { CATEGORIES, SEV_CADENCE_DAYS, SEV_NAME } from "@/lib/ladder";
import { medianDays, HISTORY } from "@/lib/severity";
import type { Severity } from "@/lib/types";

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_INPUT_PHOTO_BYTES = 20 * 1024 * 1024;
const MAX_STORED_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_PHOTO_DIMENSION = 1600;
const MAX_PHOTOS = 4;
const MIN_TITLE_LENGTH = 5;
const MAX_TITLE_LENGTH = 120;
const MAX_DESCRIPTION_LENGTH = 2000;

interface PhotoAttachment {
  src: string;
  metadataKey: string;
  name: string;
}

async function compressPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_PHOTO_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));

    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image processing is unavailable in this browser.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    let compressed: Blob | null = null;
    for (const quality of [0.86, 0.78, 0.7, 0.62, 0.54]) {
      compressed = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (compressed && compressed.size <= MAX_STORED_PHOTO_BYTES) break;
    }
    if (!compressed || compressed.size > MAX_STORED_PHOTO_BYTES) {
      throw new Error("This photo could not be compressed below 5 MB. Please choose a smaller image.");
    }

    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => (typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read the compressed photo.")));
      reader.onerror = () => reject(new Error("Could not read the compressed photo."));
      reader.readAsDataURL(compressed);
    });
  } finally {
    bitmap.close();
  }
}

export default function ReportPage() {
  const router = useRouter();
  const user = useCivora((s) => s.user);
  const fileIssue = useCivora((s) => s.fileIssue);

  const [title, setTitle] = useState("");
  const [cat, setCat] = useState<string>(CATEGORIES[0]);
  const [sev, setSev] = useState<Severity>(2);
  const [desc, setDesc] = useState("");
  const [photos, setPhotos] = useState<PhotoAttachment[]>([]);
  const [photoError, setPhotoError] = useState("");
  const [titleError, setTitleError] = useState("");
  const [processingPhotos, setProcessingPhotos] = useState(0);
  const pendingPhotoKeys = useRef(new Set<string>());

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

  function submit() {
    if (processingPhotos > 0) {
      setPhotoError("Please wait for photo compression to finish before filing.");
      return;
    }
    const trimmedTitle = title.trim();
    if (trimmedTitle.length < MIN_TITLE_LENGTH || trimmedTitle.length > MAX_TITLE_LENGTH) {
      setTitleError(`Title must be ${MIN_TITLE_LENGTH}–${MAX_TITLE_LENGTH} characters after trimming.`);
      return;
    }
    setTitleError("");
    if (!user.verified) {
      requestAuth();
      return;
    }
    fileIssue({ title: trimmedTitle, cat, declaredSev: sev, desc: desc.trim(), photos: photos.map((photo) => photo.src) });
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
        Ward 42, Indiranagar · Bengaluru
      </div>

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
      {photoError && <div role="alert" className="text-[11px] text-red-700 mb-2">{photoError}</div>}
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
        disabled={processingPhotos > 0}
        className="w-full bg-ink text-paper text-[15px] font-bold py-3.5 rounded-[14px] active:scale-[0.985] active:bg-escalate disabled:opacity-60 disabled:cursor-wait"
      >
        {processingPhotos > 0 ? "Preparing photos…" : user.verified ? "File issue" : "Verify your number to file"}
      </button>

      <div className="text-[11px] text-[#8a6a1f] mt-3 px-3 py-2.5 bg-amber/10 rounded-[10px] leading-snug">
        <b>Anti-abuse:</b> an issue is filed right away, but it won&apos;t escalate until it clears the credibility check —
        verified reporter + a photo + at least 3 “me too” confirmations. Higher severity → shorter deadline per rung.
      </div>
    </div>
  );
}

"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  FLAT_NUMBERS,
  FLOORS,
  getFloorFromFlat,
  type PublicUser,
} from "@/lib/demo-credentials";
import {
  VISITOR_TYPES,
  type VisitorRecord,
  type VisitorType,
} from "@/lib/visitor-types";

interface VisitorPanelProps {
  currentUser: PublicUser;
  users: PublicUser[];
  visitors: VisitorRecord[];
  onVisitorsChange: (visitors: VisitorRecord[]) => void;
}

interface FlatOption {
  flatNumber: string;
  floorNumber: number;
  residentName: string;
  residentPhone: string;
}

const VISITOR_TYPE_STYLES: Record<VisitorType, string> = {
  "Relative/Friend": "border-indigo-200 bg-indigo-50 text-indigo-700",
  Zepto: "border-purple-200 bg-purple-50 text-purple-700",
  Blinkit: "border-amber-200 bg-amber-50 text-amber-800",
  Zomato: "border-rose-200 bg-rose-50 text-rose-700",
  Amazon: "border-orange-200 bg-orange-50 text-orange-800",
  Flipkart: "border-sky-200 bg-sky-50 text-sky-700",
  Meesho: "border-pink-200 bg-pink-50 text-pink-700",
  Other: "border-slate-200 bg-slate-100 text-slate-700",
};

const VISITOR_DRAFT_KEY = "bh12_visitor_draft";
const DEFAULT_DRAFT_JSON = JSON.stringify({
  selectedFlatNumber: "",
  visitorType: "Relative/Friend",
  visitorName: "",
});
const draftListeners = new Set<() => void>();

function subscribeDraft(listener: () => void): () => void {
  draftListeners.add(listener);
  return () => draftListeners.delete(listener);
}

function getDraftSnapshot(): string {
  if (typeof window === "undefined") return DEFAULT_DRAFT_JSON;
  try {
    return sessionStorage.getItem(VISITOR_DRAFT_KEY) ?? DEFAULT_DRAFT_JSON;
  } catch {
    return DEFAULT_DRAFT_JSON;
  }
}

function writeDraftSnapshot(next: {
  selectedFlatNumber: string;
  visitorType: VisitorType;
  visitorName: string;
}) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(VISITOR_DRAFT_KEY, JSON.stringify(next));
    for (const listener of draftListeners) listener();
  } catch {
    // Ignore storage quota errors
  }
}

const emptySubscribe = () => () => {};
const getCanUseLiveCamera = () =>
  typeof window !== "undefined" &&
  window.isSecureContext &&
  Boolean(navigator.mediaDevices?.getUserMedia);

async function compressImageFile(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size <= 250 * 1024) {
    return file;
  }

  // Prefer native createImageBitmap with resizeWidth so 12MP–50MP phone photos
  // are downscaled during decode without allocating a massive full-res bitmap in RAM.
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, {
        resizeWidth: 720,
        resizeQuality: "medium",
      });
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", 0.75)
        );
        canvas.width = 0;
        canvas.height = 0;
        if (blob) {
          return new File([blob], "visitor-photo.jpg", { type: "image/jpeg" });
        }
      } else {
        bitmap.close();
      }
    } catch {
      // Fall back to standard Image decode below if resize options are unsupported
    }
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 720;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          canvas.width = 0;
          canvas.height = 0;
          if (!blob) {
            resolve(file);
            return;
          }
          resolve(
            new File([blob], "visitor-photo.jpg", { type: "image/jpeg" })
          );
        },
        "image/jpeg",
        0.75
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

function formatVisitTime(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

export function VisitorPanel({
  currentUser,
  users,
  visitors,
  onVisitorsChange,
}: VisitorPanelProps) {
  const isGuard = currentUser.role === "guard";
  const canViewAll =
    currentUser.role === "guard" || currentUser.role === "super_admin";

  // Flat lookup list (all 28 flats mapped to primary resident name & phone)
  const flatOptions = useMemo<FlatOption[]>(() => {
    const byFlat = new Map<string, PublicUser>();
    for (const u of users) {
      if (!u.flatNumber) continue;
      const existing = byFlat.get(u.flatNumber);
      if (!existing || (existing.status !== "active" && u.status === "active")) {
        byFlat.set(u.flatNumber, u);
      } else if (u.role === "admin" && existing.role !== "admin") {
        byFlat.set(u.flatNumber, u);
      }
    }

    return FLAT_NUMBERS.map((flatNumber) => {
      const resident = byFlat.get(flatNumber);
      return {
        flatNumber,
        floorNumber: getFloorFromFlat(flatNumber) ?? 1,
        residentName: resident?.name ?? `Flat ${flatNumber}`,
        residentPhone: resident?.phone ?? "",
      };
    });
  }, [users]);

  // Guard entry form state
  const [flatSearch, setFlatSearch] = useState("");
  const [floorFilter, setFloorFilter] = useState<"all" | number>("all");
  const draftJson = useSyncExternalStore(
    subscribeDraft,
    getDraftSnapshot,
    () => DEFAULT_DRAFT_JSON
  );
  const draft = useMemo(() => {
    try {
      const parsed = JSON.parse(draftJson) as {
        selectedFlatNumber?: string;
        visitorType?: VisitorType;
        visitorName?: string;
      };
      return {
        selectedFlatNumber: parsed.selectedFlatNumber ?? "",
        visitorType:
          parsed.visitorType && VISITOR_TYPES.includes(parsed.visitorType)
            ? parsed.visitorType
            : ("Relative/Friend" as VisitorType),
        visitorName: parsed.visitorName ?? "",
      };
    } catch {
      return {
        selectedFlatNumber: "",
        visitorType: "Relative/Friend" as VisitorType,
        visitorName: "",
      };
    }
  }, [draftJson]);

  const { selectedFlatNumber, visitorType, visitorName } = draft;

  function setSelectedFlatNumber(nextFlat: string) {
    writeDraftSnapshot({ ...draft, selectedFlatNumber: nextFlat });
  }

  function setVisitorType(nextType: VisitorType) {
    writeDraftSnapshot({ ...draft, visitorType: nextType });
  }

  function setVisitorName(nextName: string) {
    writeDraftSnapshot({ ...draft, visitorName: nextName });
  }

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [liveCameraOpen, setLiveCameraOpen] = useState(false);
  const canUseLiveCamera = useSyncExternalStore(
    emptySubscribe,
    getCanUseLiveCamera,
    () => false
  );
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) track.stop();
      }
    };
  }, []);

  // Visitor log filters & photo lightbox
  const [logSearch, setLogSearch] = useState("");
  const [logTypeFilter, setLogTypeFilter] = useState<"all" | VisitorType>(
    "all"
  );
  const [previewRecord, setPreviewRecord] = useState<VisitorRecord | null>(null);

  const matchingFlats = useMemo(() => {
    const q = flatSearch.trim().toLowerCase();
    return flatOptions.filter((flat) => {
      if (floorFilter !== "all" && flat.floorNumber !== floorFilter) {
        return false;
      }
      if (!q) return true;
      return (
        flat.flatNumber.toLowerCase().includes(q) ||
        flat.residentName.toLowerCase().includes(q) ||
        flat.residentPhone.toLowerCase().includes(q)
      );
    });
  }, [flatOptions, flatSearch, floorFilter]);

  const selectedFlatInfo = useMemo(
    () => flatOptions.find((f) => f.flatNumber === selectedFlatNumber) ?? null,
    [flatOptions, selectedFlatNumber]
  );

  const filteredVisitors = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return visitors.filter((v) => {
      if (logTypeFilter !== "all" && v.visitorType !== logTypeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        v.visitorName.toLowerCase().includes(q) ||
        v.flatNumber.toLowerCase().includes(q) ||
        v.residentName.toLowerCase().includes(q) ||
        v.visitorType.toLowerCase().includes(q)
      );
    });
  }, [visitors, logSearch, logTypeFilter]);

  async function handlePhotoSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setFormError(null);
    setProcessingPhoto(true);
    try {
      const compressed = await compressImageFile(file);
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);

      setPhotoFile(compressed);
      setPhotoPreviewUrl(URL.createObjectURL(compressed));
    } catch {
      setFormError(
        "Could not process photo due to low phone memory. Try Gallery or submit without photo."
      );
    } finally {
      setProcessingPhoto(false);
    }
  }

  function stopLiveCamera() {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    setLiveCameraOpen(false);
  }

  async function openLiveCamera() {
    setFormError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 720 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setLiveCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setFormError(
        "Camera permission blocked or unavailable. Use Take Photo or Gallery below."
      );
    }
  }

  async function captureLiveFrame() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;

    const maxDim = 720;
    let width = video.videoWidth;
    let height = video.videoHeight;
    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.78)
    );
    canvas.width = 0;
    canvas.height = 0;

    if (blob) {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
      const captured = new File([blob], "visitor-photo.jpg", {
        type: "image/jpeg",
      });
      setPhotoFile(captured);
      setPhotoPreviewUrl(URL.createObjectURL(captured));
    }
    stopLiveCamera();
  }

  function clearPhoto() {
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    setPhotoFile(null);
    setPhotoPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (galleryInputRef.current) galleryInputRef.current.value = "";
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSavedBanner(null);

    if (!selectedFlatNumber) {
      setFormError("Please select a flat number first.");
      return;
    }
    if (!visitorName.trim()) {
      setFormError("Please enter the visitor's name.");
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("visitorName", visitorName.trim());
      formData.append("visitorType", visitorType);
      formData.append("flatNumber", selectedFlatNumber);
      if (photoFile) {
        formData.append("photo", photoFile);
      }

      const res = await fetch("/api/visitors", {
        method: "POST",
        body: formData,
      });

      const data = (await res.json()) as {
        visitor?: VisitorRecord;
        visitors?: VisitorRecord[];
        error?: string;
      };

      if (!res.ok || !data.visitors) {
        setFormError(data.error ?? "Could not save visitor entry.");
        return;
      }

      onVisitorsChange(data.visitors);
      setSavedBanner(
        `Visitor "${visitorName.trim()}" saved for Flat ${selectedFlatNumber}.`
      );
      setFlatSearch("");
      clearPhoto();
      try {
        sessionStorage.removeItem(VISITOR_DRAFT_KEY);
        for (const listener of draftListeners) listener();
      } catch {
        // Ignore
      }
    } catch {
      setFormError("Network error while saving visitor entry.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Guard Instant Visitor Entry Card (no modal, minimal taps on phone) */}
      {isGuard && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                New Visitor Entry
              </h2>
              <p className="text-xs text-slate-500">
                Tap flat, choose visitor type, snap photo & save.
              </p>
            </div>
            <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700">
              Main Gate Entry
            </span>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {/* Step 1: Search & Select Flat + Show Flat Person Name & Click-to-Call */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <input
                  type="search"
                  value={flatSearch}
                  onChange={(e) => setFlatSearch(e.target.value)}
                  placeholder="Search flat (e.g. 204) or resident name..."
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />

                <div className="flex items-center gap-1 overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setFloorFilter("all")}
                    className={`rounded-lg px-2.5 py-2 text-xs font-semibold whitespace-nowrap ${
                      floorFilter === "all"
                        ? "bg-indigo-600 text-white"
                        : "bg-white text-slate-600 border border-slate-200"
                    }`}
                  >
                    All
                  </button>
                  {FLOORS.map((f) => (
                    <button
                      key={f.floorNumber}
                      type="button"
                      onClick={() => setFloorFilter(f.floorNumber)}
                      className={`rounded-lg px-2.5 py-2 text-xs font-semibold whitespace-nowrap ${
                        floorFilter === f.floorNumber
                          ? "bg-indigo-600 text-white"
                          : "bg-white text-slate-600 border border-slate-200"
                      }`}
                    >
                      F{f.floorNumber}
                    </button>
                  ))}
                </div>
              </div>

              {/* 1-tap flat picker grid */}
              <div className="max-h-40 overflow-y-auto grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-1.5 pr-0.5">
                {matchingFlats.length === 0 ? (
                  <div className="col-span-full py-4 text-center text-xs text-slate-500">
                    No matching flat or resident found.
                  </div>
                ) : (
                  matchingFlats.map((flat) => {
                    const active = selectedFlatNumber === flat.flatNumber;
                    return (
                      <button
                        key={flat.flatNumber}
                        type="button"
                        onClick={() => {
                          setSelectedFlatNumber(flat.flatNumber);
                          setFormError(null);
                        }}
                        className={`rounded-xl border px-2.5 py-2 text-left transition-all ${
                          active
                            ? "border-indigo-600 bg-indigo-600 text-white shadow-xs"
                            : "border-slate-200 bg-white text-slate-800 hover:border-indigo-300"
                        }`}
                      >
                        <div className="text-xs font-bold">
                          Flat {flat.flatNumber}
                        </div>
                        <div
                          className={`text-[11px] truncate ${
                            active ? "text-indigo-100" : "text-slate-500"
                          }`}
                        >
                          {flat.residentName}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Selected Flat Resident Card with Click-to-Call Dial Pad */}
              {selectedFlatInfo ? (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-indigo-200 bg-white p-3.5 shadow-xs">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-indigo-600">
                      Flat {selectedFlatInfo.flatNumber} • Floor{" "}
                      {selectedFlatInfo.floorNumber}
                    </div>
                    <div className="mt-0.5 text-base font-bold text-slate-900">
                      {selectedFlatInfo.residentName}
                    </div>
                  </div>

                  {selectedFlatInfo.residentPhone && (
                    <a
                      href={`tel:${selectedFlatInfo.residentPhone}`}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 active:scale-[0.99]"
                    >
                      <span>Call</span>
                      <span className="font-mono">
                        {selectedFlatInfo.residentPhone}
                      </span>
                    </a>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-500">
                  Select a flat above to see the resident&apos;s name and
                  tap-to-call phone number.
                </div>
              )}
            </div>

            {/* Step 2: Visitor Type (1-tap chips) */}
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Who is this person?
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {VISITOR_TYPES.map((type) => {
                  const active = visitorType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setVisitorType(type)}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                        active
                          ? "border-indigo-600 bg-indigo-600 text-white shadow-xs"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-white"
                      }`}
                    >
                      {type}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 3: Visitor Name + Click Photo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="visitor-name"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Visitor Name
                </label>
                <input
                  id="visitor-name"
                  type="text"
                  value={visitorName}
                  onChange={(e) => setVisitorName(e.target.value)}
                  placeholder="Enter visitor full name"
                  required
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <div className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Visitor Photo (Camera)
                </div>

                {liveCameraOpen ? (
                  <div className="mt-1.5 space-y-2 rounded-xl border border-indigo-200 bg-slate-900 p-2">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="w-full max-h-56 rounded-lg object-cover"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={captureLiveFrame}
                        className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                      >
                        Capture Photo
                      </button>
                      <button
                        type="button"
                        onClick={stopLiveCamera}
                        className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : photoPreviewUrl ? (
                  <div className="mt-1.5 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2">
                    <img
                      src={photoPreviewUrl}
                      alt="Visitor preview"
                      className="h-12 w-12 rounded-lg object-cover border border-slate-200"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-slate-800 truncate">
                        Photo ready ({Math.max(1, Math.round((photoFile?.size ?? 0) / 1024))} KB)
                      </div>
                      <div className="mt-1 flex items-center gap-3">
                        <label className="cursor-pointer text-xs font-semibold text-indigo-600 hover:text-indigo-700">
                          Retake
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={handlePhotoSelected}
                            className="sr-only"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={clearPhoto}
                          className="text-xs font-medium text-red-600 hover:text-red-700"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {canUseLiveCamera && (
                      <button
                        type="button"
                        onClick={openLiveCamera}
                        className="flex-1 rounded-xl border-2 border-indigo-500 bg-indigo-600 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
                      >
                        Live Camera
                      </button>
                    )}

                    <label className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-indigo-300 bg-indigo-50/50 px-3 py-2.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50">
                      <span>{processingPhoto ? "Compressing..." : "Take Photo"}</span>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handlePhotoSelected}
                        className="sr-only"
                      />
                    </label>

                    <label className="flex cursor-pointer items-center justify-center rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50">
                      <span>Gallery</span>
                      <input
                        ref={galleryInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoSelected}
                        className="sr-only"
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>

            {formError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs sm:text-sm text-red-700">
                {formError}
              </div>
            )}

            {savedBanner && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-emerald-800">
                {savedBanner}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting
                ? "Uploading Photo & Saving..."
                : "Save Visitor Entry"}
            </button>
          </form>
        </section>
      )}

      {/* Visitor Management Records Table / Cards */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-200 p-4 sm:p-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {canViewAll
                  ? "Visitor Management Records (All 28 Flats)"
                  : `My Flat Visitor Records (Flat ${
                      currentUser.flatNumber ?? "—"
                    })`}
              </h2>
              <p className="text-xs text-slate-500">
                Showing {filteredVisitors.length} of {visitors.length} visitor{" "}
                {visitors.length === 1 ? "entry" : "entries"}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <input
                type="search"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Search visitor, flat, or resident..."
                className="w-full sm:w-60 rounded-xl border border-slate-300 bg-white px-3 py-2 sm:py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />

              <select
                value={logTypeFilter}
                onChange={(e) =>
                  setLogTypeFilter(e.target.value as "all" | VisitorType)
                }
                aria-label="Filter visitors by type"
                className="w-full sm:w-auto rounded-xl border border-slate-300 bg-white px-3 py-2 sm:py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="all">All Visitor Types</option>
                {VISITOR_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Mobile Card View (< md) */}
        <div className="divide-y divide-slate-100 md:hidden">
          {filteredVisitors.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-slate-500">
              No visitor records found.
            </div>
          ) : (
            filteredVisitors.map((v) => (
              <div key={v.id} className="p-4 space-y-3 bg-white">
                <div className="flex items-start gap-3">
                  {v.imageUrl ? (
                    <button
                      type="button"
                      onClick={() => setPreviewRecord(v)}
                      className="shrink-0"
                    >
                      <img
                        src={v.imageUrl}
                        alt={v.visitorName}
                        loading="lazy"
                        className="h-14 w-14 rounded-xl object-cover border border-slate-200"
                      />
                    </button>
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-xs font-bold text-slate-500">
                      No Photo
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-bold text-slate-900 truncate">
                        {v.visitorName}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                          VISITOR_TYPE_STYLES[v.visitorType]
                        }`}
                      >
                        {v.visitorType}
                      </span>
                    </div>

                    <div className="mt-1 text-xs text-slate-700">
                      <span className="font-semibold">
                        Flat {v.flatNumber}
                      </span>{" "}
                      • {v.residentName}
                    </div>

                    <div className="mt-1 text-[11px] text-slate-500">
                      {formatVisitTime(v.createdAt)} • By {v.recordedByName}
                    </div>
                  </div>
                </div>

                {v.residentPhone && (
                  <a
                    href={`tel:${v.residentPhone}`}
                    className="flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <span>Call Resident:</span>
                    <span className="font-mono">{v.residentPhone}</span>
                  </a>
                )}
              </div>
            ))
          )}
        </div>

        {/* Desktop Table View (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Photo</th>
                <th className="px-5 py-3">Visitor Name</th>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">Flat & Resident</th>
                <th className="px-5 py-3">Resident Phone</th>
                <th className="px-5 py-3">Time</th>
                <th className="px-5 py-3">Logged By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredVisitors.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center text-sm text-slate-500"
                  >
                    No visitor records found.
                  </td>
                </tr>
              ) : (
                filteredVisitors.map((v) => (
                  <tr
                    key={v.id}
                    className="bg-white transition-colors hover:bg-slate-50/80"
                  >
                    <td className="px-5 py-3 whitespace-nowrap">
                      {v.imageUrl ? (
                        <button
                          type="button"
                          onClick={() => setPreviewRecord(v)}
                          className="group relative block"
                        >
                          <img
                            src={v.imageUrl}
                            alt={v.visitorName}
                            loading="lazy"
                            className="h-11 w-11 rounded-xl object-cover border border-slate-200 transition group-hover:scale-105"
                          />
                        </button>
                      ) : (
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-[10px] font-medium text-slate-400">
                          None
                        </div>
                      )}
                    </td>

                    <td className="px-5 py-3 font-semibold text-slate-900">
                      {v.visitorName}
                    </td>

                    <td className="px-5 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          VISITOR_TYPE_STYLES[v.visitorType]
                        }`}
                      >
                        {v.visitorType}
                      </span>
                    </td>

                    <td className="px-5 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-800">
                          Flat {v.flatNumber}
                        </span>
                        <span className="text-xs font-medium text-slate-700">
                          {v.residentName}
                        </span>
                      </div>
                    </td>

                    <td className="px-5 py-3 whitespace-nowrap">
                      {v.residentPhone ? (
                        <a
                          href={`tel:${v.residentPhone}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          {v.residentPhone}
                        </a>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>

                    <td className="px-5 py-3 whitespace-nowrap text-xs text-slate-600">
                      {formatVisitTime(v.createdAt)}
                    </td>

                    <td className="px-5 py-3 whitespace-nowrap text-xs text-slate-600">
                      {v.recordedByName}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Full-size Photo Lightbox Modal */}
      {previewRecord && previewRecord.imageUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4"
          onClick={() => setPreviewRecord(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-3">
              <div>
                <div className="font-bold text-slate-900">
                  {previewRecord.visitorName}
                </div>
                <div className="text-xs text-slate-500">
                  {previewRecord.visitorType} • Flat {previewRecord.flatNumber}{" "}
                  ({previewRecord.residentName})
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRecord(null)}
                className="rounded-lg px-2 py-1 text-sm font-medium text-slate-500 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>
            <img
              src={previewRecord.imageUrl}
              alt={previewRecord.visitorName}
              className="max-h-[70vh] w-full rounded-xl object-contain bg-slate-100"
            />
          </div>
        </div>
      )}
    </div>
  );
}

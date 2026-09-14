"use client";

import Image from "next/image";
import Navbar from "../../components/Navbar";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/* ─── Types ─────────────────────────────────────────── */
interface Top3Item {
  mst: number;
  name: string;
  probability: number;
}

interface AnalyzeResult {
  file: string;
  status: string;
  mst: number;
  name: string;
  description: string;
  hex: string;
  confidence: number;
  top3: Top3Item[];
  extraction: string;
  undertone: "warm" | "cool" | "neutral";
  all_probs: number[];
  lab_stats: { l_mean: number; a_mean: number; b_mean: number };
  palette: {
    season: string;
    season_label: string;
    season_description: string;
    primary: string[];
    secondary: string[];
    accent: string[];
    full_palette: string[];
  };
}

interface UnsplashPhoto {
  id: string;
  urls: { small: string; regular: string };
  alt_description: string | null;
  user: { name: string };
  links: { html: string };
}

const UNDERTONE_LABEL: Record<string, string> = {
  warm: "Warm Tone",
  cool: "Cool Tone",
  neutral: "Neutral Tone",
};

const SEASON_CONFIG: Record<string, { emoji: string; color: string }> = {
  spring: { emoji: "🌸", color: "text-orange-300" },
  summer: { emoji: "☀️", color: "text-blue-300" },
  autumn: { emoji: "🍂", color: "text-amber-400" },
  winter: { emoji: "❄️", color: "text-cyan-300" },
};

function Swatch({ hex, size = "md" }: { hex: string; size?: "sm" | "md" }) {
  const dim = size === "sm" ? "w-4 h-4" : "w-5 h-5";
  return (
    <div
      className={`${dim} rounded-full border border-black/10 shadow-sm flex-shrink-0`}
      style={{ backgroundColor: hex }}
      title={hex}
    />
  );
}

function SwatchWhite({ hex, size = "md" }: { hex: string; size?: "sm" | "md" }) {
  const dim = size === "sm" ? "w-4 h-4" : "w-5 h-5";
  return (
    <div
      className={`${dim} rounded-full border border-white/30 shadow-sm flex-shrink-0`}
      style={{ backgroundColor: hex }}
      title={hex}
    />
  );
}

function ClothingGrid({
  photos,
  isLoading,
}: {
  photos: UnsplashPhoto[];
  isLoading: boolean;
}) {
  const slots = Array.from({ length: 10 });

  return (
    <div className="grid grid-cols-5 gap-1.5">
      {slots.map((_, i) => {
        const photo = photos[i];

        if (isLoading || !photo) {
          return (
            <div
              key={i}
              className="aspect-[3/4] rounded-lg bg-black/5 border border-black/10 flex items-center justify-center overflow-hidden"
            >
              {isLoading ? (
                <div className="w-full h-full bg-gradient-to-r from-black/5 via-black/10 to-black/5 animate-pulse" />
              ) : (
                <div className="flex flex-col items-center gap-1 opacity-30">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="black" strokeWidth="1.5">
                    <rect x="3" y="3" width="18" height="18" rx="2" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <path d="M21 15l-5-5L5 21" />
                  </svg>
                  <span className="text-[8px] text-black/50">foto</span>
                </div>
              )}
            </div>
          );
        }

        return (
          <a
            key={photo.id}
            href={photo.links.html}
            target="_blank"
            rel="noopener noreferrer"
            className="aspect-[3/4] rounded-lg overflow-hidden border border-black/10 relative group block"
          >
            <img
              src={photo.urls.small}
              alt={photo.alt_description ?? "outfit"}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-1 py-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
              <p className="text-white text-[7px] truncate">{photo.user.name}</p>
            </div>
          </a>
        );
      })}
    </div>
  );
}

/* ─── Main Page ─────────────────────────────────────── */
export default function ResultPage() {
  const router = useRouter();
  const [result, setResult] = useState<AnalyzeResult | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [clothingPhotos, setClothingPhotos] = useState<UnsplashPhoto[]>([]);
  const [isLoadingPhotos, setIsLoadingPhotos] = useState(false);

  useEffect(() => {
    const raw = sessionStorage.getItem("analyzeResult");
    const preview = sessionStorage.getItem("previewUrl");
    if (!raw) {
      router.replace("/capture");
      return;
    }
    const parsed: AnalyzeResult = JSON.parse(raw);
    setResult(parsed);
    if (preview) setPreviewUrl(preview);

    const query = `${parsed.undertone} tone outfit fashion clothing`;
    setIsLoadingPhotos(true);
    fetch(`https://tint-vogue-production-ac12.up.railway.app/search?query=${encodeURIComponent(query)}`)
    // fetch(`http://localhost:8000/search?query=query=${encodeURIComponent(query)}`)
      .then((res) => res.json())
      .then((data) => {
        const photos: UnsplashPhoto[] = data.results?.slice(0, 10) ?? [];
        setClothingPhotos(photos);
      })
      .catch((err) => console.error("Failed to fetch clothing photos:", err))
      .finally(() => setIsLoadingPhotos(false));
  }, [router]);

  if (!result) return null;

  const { hex, description, confidence, undertone, lab_stats, palette, top3, mst } = result;

  return (
    <main className="relative min-h-screen w-full overflow-hidden">
      <Image
        src="/bg-hero.webp"
        alt="Background"
        fill
        priority
        quality={90}
        className="object-cover object-[center_60%]"
        sizes="100vw"
      />
      <div className="absolute inset-0 bg-white/5" />

      <div className="relative z-10 flex min-h-screen flex-col">
        <Navbar />

        <section className="flex flex-1 flex-col sm:flex-row items-start justify-start sm:justify-center gap-4 px-4 sm:px-6 py-4 overflow-y-auto">

          {/* ── CLIPBOARD ── */}
          <div className="relative w-full sm:flex-1 sm:max-w-sm self-start order-first sm:order-2">
            <Image
              src="/clipboard.webp"
              alt="Clipboard"
              width={540}
              height={780}
              className="w-full h-auto"
              priority
            />

            <div
              className="absolute flex flex-col gap-2 sm:gap-3"
              style={{ top: "20%", bottom: "4%", left: "8%", right: "8%", overflowY: "hidden", overflowX: "hidden" }}
            >
              {/* Photo + undertone row */}
              <div className="flex gap-2 sm:gap-3 items-start">
                {/* Captured photo */}
                <div className="w-16 h-20 sm:w-24 sm:h-32 rounded-xl overflow-hidden border border-black/10 bg-black/5 flex-shrink-0 relative">
                  {previewUrl ? (
                    <Image src={previewUrl} alt="Hasil capture" fill className="object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <p className="text-black/30 text-[8px] text-center px-1">Hasil capture</p>
                    </div>
                  )}
                </div>

                {/* Undertone + palette info */}
                <div className="flex flex-col gap-1.5 sm:gap-2 flex-1 min-w-0">
                  <p className="text-black/50 text-[10px] sm:text-[11px]">Undertone Anda adalah</p>

                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <div
                      className="w-8 h-8 sm:w-11 sm:h-11 rounded-full border border-black/10 shadow flex-shrink-0"
                      style={{ backgroundColor: hex }}
                    />
                    <div>
                      <p className="text-black/85 font-bold text-xs sm:text-sm leading-tight">{UNDERTONE_LABEL[undertone]}</p>
                      <p className="text-black/40 font-mono text-[9px] sm:text-[10px]">{hex}</p>
                    </div>
                  </div>

                  {/* Palette swatches + seasonal */}
                  <div>
                    <p className="text-black/50 text-[9px] sm:text-[10px] mb-1">Warna yang Direkomendasikan</p>
                    <div className="flex flex-col gap-0.5 sm:gap-1">
                      {[
                        { colors: palette.primary, label: "Primary" },
                        { colors: palette.secondary, label: "Secondary" },
                        { colors: palette.accent, label: "Accent" },
                      ].map(({ colors, label }) => (
                        <div key={label} className="flex items-center gap-1 sm:gap-1.5">
                          <div className="flex gap-0.5 sm:gap-1">
                            {colors.map((c) => <Swatch key={c} hex={c} size="sm" />)}
                          </div>
                          <span className="text-black/35 text-[8px] sm:text-[9px]">{label}</span>
                        </div>
                      ))}
                    </div>

                    {/* Seasonal palette — label only */}
                    <div className="mt-1.5">

                      <p className="text-black/50 text-[9px] sm:text-[10px]">
                        {palette.season_label} Palette
                      </p>

                      <p className="text-black/35 text-[8px] sm:text-[9px]">{palette.season_description}</p>
                    </div>
                  </div>

                  {/* Top 3 bars */}
                  <div className="flex flex-col gap-0.5 sm:gap-1">
                    {top3.map((t) => (
                      <div key={t.mst} className="flex items-center gap-1 sm:gap-1.5">
                        <span className="text-black/40 text-[8px] sm:text-[9px] w-10 sm:w-12 truncate">{t.name}</span>
                        <div className="flex-1 h-1 rounded-full bg-black/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-black/25"
                            style={{ width: `${(t.probability * 100).toFixed(0)}%` }}
                          />
                        </div>
                        <span className="text-black/35 text-[8px] sm:text-[9px] w-5 text-right">{(t.probability * 100).toFixed(0)}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Divider */}
              <div className="border-t border-black/10" />

              {/* Clothing section */}
              <div>
                <p className="text-black/55 text-[10px] sm:text-[11px] font-medium text-center mb-1.5 sm:mb-2">
                  Style Pakaian untuk{" "}
                  <span className="text-black/75 font-semibold">{UNDERTONE_LABEL[undertone]}</span>
                </p>
                <ClothingGrid photos={clothingPhotos} isLoading={isLoadingPhotos} />
              </div>
            </div>
          </div>

          {/* ── DETAILS PANEL ── */}
          <div className="
            w-full sm:w-52 sm:flex-shrink-0
            rounded-3xl border border-white/30 bg-white/10 backdrop-blur-md
            p-4 sm:p-5 flex flex-col gap-3 sm:gap-4
            order-last sm:order-1 sm:self-start sm:mt-4
          ">
            <h2 className="text-white font-bold tracking-widest text-xs">DETAILS</h2>

            {/* Mobile */}
            <div className="flex sm:hidden gap-4">
              <div className="flex flex-col gap-1.5 flex-1">
                <p className="text-white font-semibold text-xs">Skin Tone</p>
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 rounded-full border border-white/30 shadow flex-shrink-0" style={{ backgroundColor: hex }} />
                  <span className="text-white/70 text-[10px] font-mono">{hex}</span>
                </div>
                <p className="text-white/60 text-[10px]">Confidence: <span className="text-white/90">{(confidence * 100).toFixed(1)}%</span></p>
                <p className="text-white/60 text-[10px]">MST {mst} · {description}</p>

                <div className="border-t border-white/15 my-1" />

                <p className="text-white font-semibold text-xs">Undertone</p>
                <p className="text-white/70 text-[10px]">{UNDERTONE_LABEL[undertone]}</p>

                <p className="text-white font-semibold text-xs mt-1">Season</p>
                <p className="text-white/70 text-[10px]">{palette.season_label}</p>
              </div>

              <div className="flex flex-col gap-1.5 flex-1">
                <p className="text-white font-semibold text-xs">Palette</p>
                {[
                  { label: "Primary", colors: palette.primary },
                  { label: "Secondary", colors: palette.secondary },
                  { label: "Accent", colors: palette.accent },
                ].map(({ label, colors }) => (
                  <div key={label} className="flex flex-col gap-0.5">
                    <p className="text-white/50 text-[9px]">{label}</p>
                    <div className="flex gap-0.5">{colors.map((c) => <SwatchWhite key={c} hex={c} size="sm" />)}</div>
                  </div>
                ))}

                <div className="border-t border-white/15 my-1" />

                <p className="text-white font-semibold text-xs">LAB Stats</p>
                <p className="text-white/60 text-[10px]">
                  L: <span className="text-white/90">{lab_stats.l_mean.toFixed(1)}</span> · A: <span className="text-white/90">{lab_stats.a_mean.toFixed(1)}</span> · B: <span className="text-white/90">{lab_stats.b_mean.toFixed(1)}</span>
                </p>
              </div>
            </div>

            {/* Desktop */}
            <div className="hidden sm:flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <p className="text-white font-semibold text-xs">Skin Tone</p>
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full border border-white/30 shadow flex-shrink-0" style={{ backgroundColor: hex }} />
                  <span className="text-white/70 text-[11px] font-mono">{hex}</span>
                </div>
                <p className="text-white/60 text-[11px]">Confidence: <span className="text-white/90">{(confidence * 100).toFixed(1)}%</span></p>
                <p className="text-white/60 text-[11px]">Monk Skin Tone: <span className="text-white/90">MST {mst}</span></p>
                <p className="text-white/60 text-[11px]">Description: <span className="text-white/90">{description}</span></p>
              </div>

              <div className="border-t border-white/15" />

              <div className="flex flex-col gap-1">
                <p className="text-white font-semibold text-xs">Undertone</p>
                <p className="text-white/70 text-[11px]">{UNDERTONE_LABEL[undertone]}</p>
              </div>

              <div className="border-t border-white/15" />

              <div className="flex flex-col gap-1">
                <p className="text-white font-semibold text-xs">Season</p>
                <p className="text-white/70 text-[11px]">{palette.season_label}</p>
              </div>

              <div className="border-t border-white/15" />

              <div className="flex flex-col gap-2">
                <p className="text-white font-semibold text-xs">Palette</p>
                {[
                  { label: "Primary", colors: palette.primary },
                  { label: "Secondary", colors: palette.secondary },
                  { label: "Accent", colors: palette.accent },
                ].map(({ label, colors }) => (
                  <div key={label} className="flex flex-col gap-0.5">
                    <p className="text-white/50 text-[10px]">{label}: {colors.join(", ")}</p>
                    <div className="flex gap-1">{colors.map((c) => <SwatchWhite key={c} hex={c} size="sm" />)}</div>
                  </div>
                ))}
              </div>

              <div className="border-t border-white/15" />

              <div className="flex flex-col gap-1">
                <p className="text-white font-semibold text-xs">LAB Stats</p>
                <p className="text-white/60 text-[11px]">L mean: <span className="text-white/90">{lab_stats.l_mean.toFixed(2)}</span></p>
                <p className="text-white/60 text-[11px]">A mean: <span className="text-white/90">{lab_stats.a_mean.toFixed(2)}</span></p>
                <p className="text-white/60 text-[11px]">B mean: <span className="text-white/90">{lab_stats.b_mean.toFixed(2)}</span></p>
              </div>
            </div>

            <button
              onClick={() => router.push("/capture")}
              className="mt-1 w-full py-2 rounded-2xl text-xs font-medium text-white border border-white/30 bg-white/10 hover:bg-white/20 transition-all"
            >
              ← Ambil Ulang
            </button>
          </div>

        </section>
      </div>
    </main>
  );
}
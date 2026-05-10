"use client";

import Image from "next/image";
import Navbar from "../components/Navbar";
import { useRouter } from "next/navigation";
import { FaEyeDropper } from "react-icons/fa6";

type CardItem = {
  label: string;
  src: string;
  alt: string;
}

const topRow: CardItem[] = [
  { label: "DISCOVER",  src: "/clothes/discover.webp", alt: "Discover" },
  { label: "YOUR",      src: "/clothes/your.webp", alt: "Your" },
  { label: "OWN",       src: "/clothes/own.webp", alt: "Own" },
  { label: "STYLE",     src: "/clothes/style.webp", alt: "Style" }
];

const bottomRow: CardItem[] = [
  { label: "TINT",      src: "/clothes/tint.webp", alt: "Tint" },
  { label: "VOGUE",     src: "/clothes/vogue.webp", alt: "Vogue" },
];

export default function Home() {
  const router = useRouter();

  return (
    <main className="relative min-h-screen w-full overflow-hidden">
      
      {/* Background */}
      <Image
        src="/bg-hero.webp"
        alt="Background"
        fill
        priority
        quality={75}
        className="object-cover object-[center_60%]"
        sizes="100vw"
      />

      {/* Konten */}
      <div className="relative z-10 flex min-h-screen flex-col">

        {/* Navbar */}
        <Navbar />

        {/* Grid + CTA */}
        <section className="flex flex-1 flex-col items-center justify-center gap-1 px-2 py-2">

          {/* Baris atas - 4 kartu */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3 w-56 sm:w-full sm:max-w-xl">
            {topRow.map((card, i) => (
              <StampCard key={card.label} card={card} delay={i * 80} />
            ))}
          </div>

          {/* Baris bawah - 2 kartu */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3 w-56 sm:w-full sm:max-w-xl items-center justify-center">

            {/* Kartu Kiri */}
            <StampCard card={bottomRow[0]} delay={400} />

            {/* START button - desktop: di kolom tengah */}
            <div className="hidden sm:col-span-2 sm:flex items-center justify-center">
              <StartButton onClick={() => router.push("/capture")} />
            </div>

            {/* Kartu Kanan */}
            <StampCard card={bottomRow[1]} delay={480} />
            
            {/* START button - mobile : di bawah 2 kartu */}
            <div className="col-span-2 flex items-center justify-center sm:hidden py-2">
              <StartButton onClick={() => router.push("/capture")} />
            </div>
          </div>

        </section>

        {/* Footer */}
        <footer className="pb-6 text-center px-4">
          <p className="text-white/90 text-xs sm:text-sm leading-relaxed drop shadow">
            Discover your perfect style with AI-powered personal color analysis
            <br className="hidden sm:block"/>
            {" "}and smart fashion recommendations by Tint Vogue
          </p>
          <p className="text-white/60 text-xs mt-1"> &copy; 2026 Tint Vogue. All rights reserved</p>
        </footer>
      </div>
    </main>
  );
}

type StampCardProps = {
  card: CardItem;
  delay?: number;
};

function StampCard({ card , delay = 0 }: StampCardProps) {
    return (
      <div 
        className="stamp-card bg-transparent overflow-hidden hover:-translate-y-1 transition-transform duration-200 cursor-pointer" 
        style={{ animationDelay: `${delay}ms` }}
      >
        <div className="relative w-full aspect-[2/3] bg-transparent">
        <Image src={card.src} alt={card.alt} fill priority className="object-contain" sizes="(max-width:640px) 45vw, 22vw" />
        </div>
      </div>
    );
}

type StartButtonProps = {
  onClick?: () => void;
};

function StartButton({ onClick }: StartButtonProps) {
  return (
    <button
      type="button"
      className="flex items-center gap-2 rounded-full 
                       border-2 border-white bg-white/20 backdrop-blur-sm 
                       px-8 py-3 sm:py-4 
                       text-white font-bold text-lg sm:text-xl tracking-[0.01em]
                       shadow-lg transition-all duration-200
                       hover:bg-white/30 hover:scale-105 active:scale-95"
      onClick={onClick}
    >
      START
      <FaEyeDropper className="h-5 w-5 text-white" aria-hidden="true" />
    </button>
  );
}

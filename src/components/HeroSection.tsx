import { useState } from 'react';
import { ArrowRight, Flame, Sparkles, Timer, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const HERO_IMAGE = '/src/assets/images/hero_campus_food_club_1798623376745.jpg';

interface HeroSectionProps {
  onBrowseMenu: () => void;
  onSignIn: () => void;
  onOpenDashboard: () => void;
}

export function HeroSection({
  onBrowseMenu,
  onSignIn,
  onOpenDashboard,
}: HeroSectionProps) {
  const { user } = useAuth();
  const [heroFailed, setHeroFailed] = useState(false);

  return (
    <section className="relative overflow-x-clip bg-[#F7F3FF] bg-club-dots pt-6 sm:pt-10 pb-12 sm:pb-16">
      {/* Vibrant abstract color blobs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-16 w-[30rem] h-[30rem] rounded-full bg-[#6C3CE9]/16 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-48 -left-24 w-[24rem] h-[24rem] rounded-full bg-[#FFD43B]/28 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-10 right-1/3 w-[18rem] h-[18rem] rounded-full bg-[#FF6B6B]/18 blur-3xl"
      />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* LEFT SIDE: Bold colorful Gen-Z food brand hero */}
          <div className="lg:col-span-6 space-y-6">
            <div className="animate-fade-rise inline-flex items-center gap-2 rounded-full bg-[#1C1830] text-[#FFD43B] px-4 py-2 text-xs font-extrabold tracking-wide shadow-[0_8px_20px_-8px_rgba(28,24,48,0.45)]">
              <Sparkles className="w-3.5 h-3.5 text-[#FF6B6B] shrink-0" />
              <span>THE TASTIEST PART OF CAMPUS LIFE</span>
            </div>

            <h1 className="animate-fade-rise font-display text-[clamp(3rem,6.8vw,5.2rem)] font-extrabold leading-[0.98] tracking-tight">
              <span className="block text-[#1C1830]">Hungry?</span>
              <span className="block text-[#6C3CE9]">Don&apos;t Wait.</span>
              <span className="relative inline-block text-[#FF6B6B]">
                Just Eat!
                <svg
                  viewBox="0 0 220 18"
                  className="w-full h-3.5 -mt-1 text-[#FFD43B]"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M4 13C56 3 152 2 216 11"
                    stroke="currentColor"
                    strokeWidth="7"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>

            <p className="animate-fade-rise-delay-1 text-base sm:text-lg leading-relaxed text-[#554E70] max-w-lg font-medium">
              Crispy masala dosa, loaded burgers, fiery Chicken 65, and icy cold coffee —
              ordered from your phone in seconds, ready right when the bell rings.
            </p>

            {/* Primary dual CTAs */}
            <div className="animate-fade-rise-delay-2 flex flex-wrap items-center gap-3.5 pt-1">
              <button
                type="button"
                onClick={onBrowseMenu}
                className="group inline-flex items-center gap-2.5 px-7 sm:px-8 py-4 rounded-2xl bg-[#6C3CE9] text-white text-base font-extrabold shadow-[0_14px_30px_-8px_rgba(108,60,233,0.68)] hover:bg-[#5428CA] hover:-translate-y-1 active:translate-y-0 transition-all duration-200 cursor-pointer whitespace-nowrap"
              >
                <span>Order Food Now</span>
                <ArrowRight className="w-5 h-5 transition-transform duration-200 group-hover:translate-x-1" />
              </button>

              <button
                type="button"
                onClick={onBrowseMenu}
                className="inline-flex items-center gap-2 px-7 py-4 rounded-2xl bg-[#FFD43B] text-[#1C1830] text-base font-extrabold shadow-[0_12px_24px_-10px_rgba(242,189,17,0.75)] hover:bg-[#F2BD11] hover:-translate-y-1 active:translate-y-0 transition-all duration-200 cursor-pointer whitespace-nowrap"
              >
                <span>View Menu</span>
              </button>
            </div>

            {/* Quick inline account shortcut */}
            <div className="animate-fade-rise-delay-2 flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-sm font-semibold text-[#554E70]">
              <button
                type="button"
                onClick={user ? onOpenDashboard : onSignIn}
                className="text-[#6C3CE9] font-bold underline decoration-[#FFD43B] decoration-[3px] underline-offset-4 hover:text-[#FF6B6B] transition-colors cursor-pointer"
              >
                {user
                  ? user.role === 'admin'
                    ? 'Open Admin Hub →'
                    : 'Track My Live Orders →'
                  : 'Student Sign In / Join Club →'}
              </button>
              <span className="text-[#7E7796] text-xs sm:text-sm">
                Near F-Block, KSR College of Engineering
              </span>
            </div>
          </div>

          {/* RIGHT SIDE: Explosive pop-art food collage + floating animated stickers */}
          <div className="lg:col-span-6 animate-fade-rise-delay-1">
            <div className="relative mx-auto max-w-xl lg:max-w-none pt-6 pb-8 px-3 sm:px-6">
              {/* Abstract geometric shapes behind photo */}
              <div
                aria-hidden="true"
                className="absolute top-0 right-4 w-44 h-44 sm:w-60 sm:h-60 rounded-full bg-[#6C3CE9]"
              />
              <div
                aria-hidden="true"
                className="absolute bottom-2 left-0 w-36 h-36 sm:w-48 sm:h-48 rounded-[2.5rem] bg-[#FFD43B] -rotate-12"
              />
              <div
                aria-hidden="true"
                className="absolute -bottom-1 right-16 w-20 h-20 rounded-full bg-[#FF6B6B]"
              />

              {/* Main food showcase frame */}
              <div className="relative z-10 aspect-[4/3] w-full rounded-[2rem] overflow-hidden border-[5px] border-white bg-[#FFD43B] shadow-[0_28px_60px_-20px_rgba(28,24,48,0.38)] group">
                {!heroFailed ? (
                  <img
                    src={HERO_IMAGE}
                    alt="Crispy golden masala dosa, loaded burger, crinkle french fries, and saffron chicken biryani on a bold yellow and lavender table"
                    referrerPolicy="no-referrer"
                    fetchPriority="high"
                    decoding="async"
                    onError={() => setHeroFailed(true)}
                    className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
                  />
                ) : (
                  <div className="h-full w-full flex items-center justify-center bg-[#6C3CE9] text-white font-display text-3xl font-extrabold p-8 text-center">
                    THE CAMPUS FOOD CLUB
                  </div>
                )}
              </div>

              {/* Floating Animated Sticker 1: HOT & FRESH */}
              <div className="animate-sticker-1 absolute top-2 left-0 sm:-left-2 z-20 inline-flex items-center gap-1.5 rounded-2xl bg-[#FF6B6B] text-white px-4 py-2 text-xs sm:text-sm font-extrabold tracking-wide shadow-[0_12px_24px_-8px_rgba(255,107,107,0.75)] border-2 border-white">
                <Flame className="w-4 h-4 text-[#FFD43B] shrink-0" />
                <span>HOT &amp; FRESH</span>
              </div>

              {/* Floating Animated Sticker 2: NO MORE QUEUES */}
              <div className="animate-sticker-2 absolute top-14 -right-1 sm:-right-3 z-20 inline-flex items-center gap-1.5 rounded-2xl bg-[#FFD43B] text-[#1C1830] px-4 py-2 text-xs sm:text-sm font-extrabold tracking-wide shadow-[0_12px_24px_-8px_rgba(28,24,48,0.35)] border-2 border-white">
                <Zap className="w-4 h-4 text-[#6C3CE9] shrink-0" />
                <span>NO MORE QUEUES</span>
              </div>

              {/* Floating Animated Sticker 3: PICK UP IN MINUTES */}
              <div className="animate-sticker-3 absolute bottom-2 left-6 sm:left-12 z-20 inline-flex items-center gap-1.5 rounded-2xl bg-[#1C1830] text-white px-4 py-2.5 text-xs sm:text-sm font-extrabold tracking-wide shadow-[0_14px_28px_-8px_rgba(28,24,48,0.5)] border-2 border-[#FFD43B]">
                <Timer className="w-4 h-4 text-[#FFD43B] shrink-0" />
                <span>PICK UP IN MINUTES</span>
              </div>
            </div>
          </div>
        </div>

        {/* Colorful Startup Quick-Stat Strip */}
        <div className="mt-10 sm:mt-12 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-3xl bg-[#6C3CE9] text-white p-5 shadow-[0_12px_26px_-12px_rgba(108,60,233,0.55)]">
            <p className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums">39</p>
            <p className="mt-1 text-xs sm:text-sm text-white/85 font-semibold">Live campus dishes</p>
          </div>
          <div className="rounded-3xl bg-[#FFD43B] text-[#1C1830] p-5 shadow-[0_12px_26px_-12px_rgba(242,189,17,0.55)]">
            <p className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums">3 Slots</p>
            <p className="mt-1 text-xs sm:text-sm text-[#1C1830]/80 font-semibold">Morning, lunch &amp; evening</p>
          </div>
          <div className="rounded-3xl bg-[#FF6B6B] text-white p-5 shadow-[0_12px_26px_-12px_rgba(255,107,107,0.55)]">
            <p className="font-display text-2xl sm:text-3xl font-extrabold">Zero Queue</p>
            <p className="mt-1 text-xs sm:text-sm text-white/90 font-semibold">Express digital ticket pickup</p>
          </div>
          <div className="rounded-3xl bg-[#1C1830] text-white p-5 shadow-[0_12px_26px_-12px_rgba(28,24,48,0.5)]">
            <p className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums text-[#FFD43B]">
              08:30–17:00
            </p>
            <p className="mt-1 text-xs sm:text-sm text-white/80 font-semibold">Mon–Sat · Open all breaks</p>
          </div>
        </div>
      </div>
    </section>
  );
}

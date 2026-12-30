import { ArrowRight, Zap } from 'lucide-react';

const PROMO_IMAGE = '/src/assets/images/promo_cravings_spread_1798623378984.jpg';

export function PromoBannerSection({ onOrderNow }: { onOrderNow: () => void }) {
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <div className="relative overflow-hidden rounded-[2.25rem] bg-[#3E1F9B] shadow-[0_24px_56px_-20px_rgba(108,60,233,0.55)] min-h-[290px] sm:min-h-[340px] flex items-center">
        {/* Background generated editorial photo */}
        <img
          src={PROMO_IMAGE}
          alt="Crispy samosas, Chicken 65, loaded fries, and chilled cold coffee on an electric purple studio surface"
          referrerPolicy="no-referrer"
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover object-right opacity-90"
        />
        {/* Crisp left-to-right gradient scrim for guaranteed text readability */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#1C1830]/95 via-[#3E1F9B]/82 to-transparent"
        />

        {/* Decorative floating circles */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden sm:block absolute -top-10 left-1/3 w-28 h-28 rounded-full bg-[#FFD43B]/20 blur-2xl"
        />

        <div className="relative z-10 p-7 sm:p-12 max-w-xl space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFD43B] text-[#1C1830] px-3.5 py-1 text-xs font-extrabold tracking-wide">
            <Zap className="w-3.5 h-3.5 shrink-0" />
            <span>BREAK-TIME SUPERPOWER</span>
          </span>

          <h2 className="font-display text-3xl sm:text-5xl font-extrabold leading-[1.03] text-white tracking-tight">
            Less Waiting.
            <br />
            <span className="text-[#FFD43B]">More Eating.</span>
          </h2>

          <p className="text-sm sm:text-base text-white/90 font-medium leading-relaxed max-w-md">
            Tap your order 10 minutes before the bell, lock live stock in one of 3 break slots,
            and walk right past the long counter queue.
          </p>

          <div className="pt-2">
            <button
              type="button"
              onClick={onOrderNow}
              className="group inline-flex items-center gap-2 rounded-2xl bg-[#FF6B6B] hover:bg-[#E84B4B] text-white px-7 py-3.5 text-sm sm:text-base font-extrabold shadow-[0_12px_26px_-8px_rgba(255,107,107,0.75)] hover:-translate-y-0.5 transition-all cursor-pointer"
            >
              <span>Grab Your Break Bite</span>
              <ArrowRight className="w-4.5 h-4.5 transition-transform group-hover:translate-x-1" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

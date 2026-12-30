import { ArrowRight, Clock, MapPin, Ticket } from 'lucide-react';

interface PickupTicketSectionProps {
  onOrderNow: () => void;
  tokenPreview?: string;
  slotPreview?: string;
  studentPreview?: string;
}

export function PickupTicketSection({
  onOrderNow,
  tokenPreview = 'SC-104',
  slotPreview = '12:45 PM',
  studentPreview = 'YOUR NAME',
}: PickupTicketSectionProps) {
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left copy */}
        <div className="lg:col-span-5 space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFE4E4] text-[#D63636] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider">
            <Ticket className="w-3.5 h-3.5" />
            Digital Pickup Pass
          </span>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1C1830] leading-tight">
            Your lunch pass, styled like a{' '}
            <span className="text-[#6C3CE9]">concert ticket.</span>
          </h2>
          <p className="text-sm sm:text-base text-[#554E70] font-medium leading-relaxed">
            Every confirmed order generates an instant token number tied to your break slot.
            Walk up to the express counter near F-Block, flash your screen, and grab your hot bag!
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onOrderNow}
              className="group inline-flex items-center gap-2 rounded-2xl bg-[#1C1830] hover:bg-[#6C3CE9] text-white px-6 py-3.5 text-sm font-extrabold transition-colors cursor-pointer"
            >
              <span>Get Your Pickup Token</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </button>
          </div>
        </div>

        {/* Right: Digital Event Ticket Preview */}
        <div className="lg:col-span-7">
          <div className="relative mx-auto max-w-xl rotate-[-1.5deg] hover:rotate-0 transition-transform duration-300">
            <div className="relative overflow-hidden rounded-[2rem] bg-white shadow-[0_26px_54px_-20px_rgba(28,24,48,0.34)] border-2 border-[#1C1830]/10 flex flex-col sm:flex-row">
              {/* Ticket Left Side */}
              <div className="flex-1 p-6 sm:p-7 bg-gradient-to-br from-[#6C3CE9] to-[#4A22B8] text-white relative">
                <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold tracking-widest text-[#FFD43B] uppercase">
                  <span>THE CAMPUS FOOD CLUB</span>
                  <span>ADMIT ONE</span>
                </div>

                <div className="mt-5">
                  <p className="text-xs font-semibold text-white/75 uppercase tracking-wider">
                    Express Pickup Token
                  </p>
                  <p className="mt-1 font-mono text-4xl sm:text-5xl font-extrabold tracking-tight text-white tabular-nums">
                    {tokenPreview}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-white/20 grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <p className="text-white/65 uppercase font-bold text-[10px]">Break Slot</p>
                    <p className="mt-0.5 font-mono font-extrabold text-[#FFD43B] inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {slotPreview}
                    </p>
                  </div>
                  <div>
                    <p className="text-white/65 uppercase font-bold text-[10px]">Counter</p>
                    <p className="mt-0.5 font-bold text-white inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#FF6B6B]" />
                      F-Block Express
                    </p>
                  </div>
                </div>
              </div>

              {/* Tear line perforation */}
              <div className="hidden sm:flex flex-col items-center justify-between bg-[#FFD43B] relative w-1">
                <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-[#F7F3FF]" />
                <div className="h-full border-l-2 border-dashed border-[#1C1830]/35" />
                <span className="absolute -bottom-3.5 left-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-[#F7F3FF]" />
              </div>

              {/* Ticket Stub Right Side */}
              <div className="sm:w-44 p-5 bg-[#FFD43B] text-[#1C1830] flex flex-row sm:flex-col items-center justify-between gap-4 border-t-2 sm:border-t-0 border-dashed border-[#1C1830]/25">
                <div className="text-left sm:text-center">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#1C1830]/70">
                    Ticket Holder
                  </p>
                  <p className="font-display text-sm font-extrabold truncate max-w-[130px]">
                    {studentPreview}
                  </p>
                </div>

                {/* Stylized barcode / QR SVG stamp */}
                <svg viewBox="0 0 64 64" className="w-16 h-16 sm:w-20 sm:h-20 bg-white p-1.5 rounded-xl shrink-0" aria-hidden="true">
                  <rect x="4" y="4" width="18" height="18" rx="3" fill="#1C1830" />
                  <rect x="8" y="8" width="10" height="10" rx="1.5" fill="#FFFFFF" />
                  <rect x="10.5" y="10.5" width="5" height="5" fill="#6C3CE9" />
                  <rect x="42" y="4" width="18" height="18" rx="3" fill="#1C1830" />
                  <rect x="46" y="8" width="10" height="10" rx="1.5" fill="#FFFFFF" />
                  <rect x="48.5" y="10.5" width="5" height="5" fill="#FF6B6B" />
                  <rect x="4" y="42" width="18" height="18" rx="3" fill="#1C1830" />
                  <rect x="8" y="46" width="10" height="10" rx="1.5" fill="#FFFFFF" />
                  <rect x="10.5" y="48.5" width="5" height="5" fill="#10B981" />
                  <rect x="27" y="6" width="5" height="5" fill="#1C1830" />
                  <rect x="34" y="12" width="5" height="5" fill="#6C3CE9" />
                  <rect x="27" y="27" width="10" height="10" rx="2" fill="#6C3CE9" />
                  <rect x="42" y="27" width="6" height="6" fill="#1C1830" />
                  <rect x="52" y="34" width="8" height="8" fill="#FF6B6B" />
                  <rect x="27" y="44" width="8" height="8" fill="#1C1830" />
                  <rect x="39" y="52" width="7" height="8" fill="#1C1830" />
                  <rect x="50" y="48" width="10" height="12" rx="2" fill="#6C3CE9" />
                </svg>

                <span className="hidden sm:inline-block rounded-full bg-[#1C1830] text-[#FFD43B] px-2.5 py-0.5 text-[10px] font-extrabold">
                  ZERO QUEUE
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

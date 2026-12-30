export function HowItWorksSection() {
  const steps = [
    {
      num: '01',
      title: 'Pick Your Cravings',
      body: 'Browse Veg, Non-Veg, Snacks & Beverages on your phone and tap Add + on everything you want.',
      bg: 'bg-[#EDE4FF]',
      accent: 'text-[#6C3CE9]',
      badge: 'bg-[#6C3CE9] text-white',
      illustration: (
        <svg viewBox="0 0 120 90" className="w-28 h-22" fill="none" aria-hidden="true">
          <rect x="30" y="6" width="58" height="78" rx="12" fill="#1C1830" />
          <rect x="35" y="12" width="48" height="66" rx="8" fill="#FFFFFF" />
          <rect x="41" y="20" width="36" height="18" rx="5" fill="#FFD43B" />
          <rect x="41" y="43" width="22" height="10" rx="4" fill="#EDE4FF" />
          <rect x="66" y="43" width="11" height="10" rx="4" fill="#FF6B6B" />
          <rect x="41" y="58" width="36" height="12" rx="6" fill="#6C3CE9" />
          <circle cx="92" cy="24" r="14" fill="#FFD43B" stroke="#FFFFFF" strokeWidth="3" />
          <path d="M87 24h10M92 19v10" stroke="#1C1830" strokeWidth="3" strokeLinecap="round" />
        </svg>
      ),
    },
    {
      num: '02',
      title: 'Lock Slot & Pay',
      body: 'Pick one of 3 break pickup slots to reserve live stock first-come-first-served and pay cleanly online.',
      bg: 'bg-[#FFF5CC]',
      accent: 'text-[#784A00]',
      badge: 'bg-[#1C1830] text-[#FFD43B]',
      illustration: (
        <svg viewBox="0 0 120 90" className="w-28 h-22" fill="none" aria-hidden="true">
          <circle cx="58" cy="45" r="34" fill="#FFFFFF" stroke="#6C3CE9" strokeWidth="5" />
          <path d="M58 24v21l14 10" stroke="#FF6B6B" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="58" cy="45" r="4.5" fill="#1C1830" />
          <rect x="74" y="50" width="38" height="28" rx="8" fill="#10B981" stroke="#FFFFFF" strokeWidth="3" />
          <path d="M86 64l5 5 11-11" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ),
    },
    {
      num: '03',
      title: 'Flash Ticket & Feast',
      body: 'Watch your order go from Preparing to Ready, show your digital ticket token at F-Block, and enjoy!',
      bg: 'bg-[#D6F8EC]',
      accent: 'text-[#065F46]',
      badge: 'bg-[#FF6B6B] text-white',
      illustration: (
        <svg viewBox="0 0 120 90" className="w-28 h-22" fill="none" aria-hidden="true">
          <rect x="18" y="22" width="84" height="50" rx="12" fill="#FFFFFF" stroke="#1C1830" strokeWidth="3.5" />
          <circle cx="18" cy="47" r="8" fill="#D6F8EC" stroke="#1C1830" strokeWidth="3.5" />
          <circle cx="102" cy="47" r="8" fill="#D6F8EC" stroke="#1C1830" strokeWidth="3.5" />
          <line x1="72" y1="26" x2="72" y2="68" stroke="#6C3CE9" strokeWidth="2.5" strokeDasharray="4 4" />
          <rect x="30" y="34" width="32" height="8" rx="4" fill="#6C3CE9" />
          <rect x="30" y="48" width="24" height="6" rx="3" fill="#FFD43B" />
          <circle cx="86" cy="47" r="9" fill="#FF6B6B" />
          <path d="M82.5 47l2.5 2.5 5-5" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ),
    },
  ];

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="max-w-2xl mb-10">
        <p className="text-xs font-extrabold uppercase tracking-widest text-[#6C3CE9] mb-1.5">
          Zero Drama Ordering
        </p>
        <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1C1830]">
          How It Works in 3 Steps
        </h2>
        <p className="mt-2 text-sm sm:text-base text-[#554E70] font-medium">
          Designed for short college breaks so you spend recess eating, not standing in line.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {steps.map((step) => (
          <div
            key={step.num}
            className={`relative rounded-[2rem] ${step.bg} p-7 border-2 border-white shadow-[0_14px_30px_-16px_rgba(28,24,48,0.2)] hover:-translate-y-1.5 transition-transform duration-200 flex flex-col`}
          >
            <div className="flex items-start justify-between gap-3 mb-5">
              <div className="shrink-0">{step.illustration}</div>
              <span className={`font-mono text-xs font-extrabold px-3 py-1 rounded-full ${step.badge}`}>
                Step {step.num}
              </span>
            </div>

            <h3 className={`font-display text-2xl font-extrabold leading-snug ${step.accent}`}>
              {step.title}
            </h3>

            <p className="mt-2 text-sm leading-relaxed text-[#1C1830]/80 font-medium">
              {step.body}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

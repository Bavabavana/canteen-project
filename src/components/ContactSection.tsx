import { Clock, Mail, MapPin, Phone } from 'lucide-react';

export function ContactSection() {
  return (
    <section
      id="contact-section"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16"
    >
      <div className="mb-9">
        <p className="text-xs font-extrabold uppercase tracking-widest text-[#FF6B6B] mb-1.5">
          Pull Up &amp; Say Hi
        </p>
        <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1C1830]">
          Find Us on Campus
        </h2>
        <p className="mt-2 text-sm sm:text-base text-[#554E70] font-medium max-w-2xl">
          Grab your pre-ordered meals fresh from our express counter near F-Block or reach out directly during working hours.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="rounded-[1.75rem] bg-[#EDE4FF] p-6 border-2 border-white shadow-[0_10px_24px_-14px_rgba(108,60,233,0.3)] flex flex-col gap-3">
          <span className="w-12 h-12 rounded-2xl bg-[#6C3CE9] text-white flex items-center justify-center shrink-0">
            <MapPin className="w-5 h-5" strokeWidth={2.2} />
          </span>
          <div>
            <h3 className="font-display text-lg font-extrabold text-[#1C1830]">Location</h3>
            <p className="mt-1 text-sm font-medium text-[#4A22B8] leading-relaxed">
              Near F-Block, KSR College of Engineering
            </p>
          </div>
        </div>

        <div className="rounded-[1.75rem] bg-[#FFF5CC] p-6 border-2 border-white shadow-[0_10px_24px_-14px_rgba(242,189,17,0.35)] flex flex-col gap-3">
          <span className="w-12 h-12 rounded-2xl bg-[#FFD43B] text-[#1C1830] flex items-center justify-center shrink-0">
            <Phone className="w-5 h-5" strokeWidth={2.2} />
          </span>
          <div>
            <h3 className="font-display text-lg font-extrabold text-[#1C1830]">Phone Number</h3>
            <a
              href="tel:8667316767"
              className="mt-1 inline-block font-mono text-sm font-extrabold text-[#1C1830] hover:text-[#6C3CE9] hover:underline tabular-nums"
            >
              8667316767
            </a>
            <p className="mt-0.5 text-xs font-medium text-[#784A00]">Tap to call the canteen desk</p>
          </div>
        </div>

        <div className="rounded-[1.75rem] bg-[#FFE4E4] p-6 border-2 border-white shadow-[0_10px_24px_-14px_rgba(255,107,107,0.35)] flex flex-col gap-3">
          <span className="w-12 h-12 rounded-2xl bg-[#FF6B6B] text-white flex items-center justify-center shrink-0">
            <Mail className="w-5 h-5" strokeWidth={2.2} />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-lg font-extrabold text-[#1C1830]">Email Address</h3>
            <a
              href="mailto:hashini@gmail.com"
              className="mt-1 inline-block text-sm font-extrabold text-[#9F1239] hover:underline break-all"
            >
              hashini@gmail.com
            </a>
            <p className="mt-0.5 text-xs font-medium text-[#9F1239]/75">Questions or feedback</p>
          </div>
        </div>

        <div className="rounded-[1.75rem] bg-[#D6F8EC] p-6 border-2 border-white shadow-[0_10px_24px_-14px_rgba(16,185,129,0.3)] flex flex-col gap-3">
          <span className="w-12 h-12 rounded-2xl bg-[#10B981] text-white flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" strokeWidth={2.2} />
          </span>
          <div>
            <h3 className="font-display text-lg font-extrabold text-[#1C1830]">Working Hours</h3>
            <p className="mt-1 text-sm font-medium text-[#065F46] leading-relaxed">
              Monday – Saturday: <strong className="font-extrabold">08:30 AM to 05:00 PM</strong>
            </p>
            <p className="mt-0.5 text-xs font-bold text-[#D63636]">Sunday: Closed</p>
          </div>
        </div>
      </div>
    </section>
  );
}

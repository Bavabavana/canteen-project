import { Clock, Mail, MapPin, Phone } from 'lucide-react';
import { CATEGORY_META, FOOD_CATEGORIES, type FoodCategory } from '../types';
import { SmartCanteenLogo, type AppView } from './Navbar';

interface FooterProps {
  onNavigate: (view: AppView, category?: 'All' | FoodCategory) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="bg-[#1C1830] text-white mt-6 pb-24 md:pb-0 relative overflow-hidden">
      {/* Playful top color stripe */}
      <div className="h-2 w-full bg-gradient-to-r from-[#6C3CE9] via-[#FFD43B] to-[#FF6B6B]" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16 relative z-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
          <div className="space-y-4">
            <SmartCanteenLogo dark />
            <p className="text-sm font-extrabold text-[#FFD43B] tracking-wide">
              THE CAMPUS FOOD CLUB
            </p>
            <p className="text-sm leading-relaxed text-white/75 max-w-xs font-medium">
              Hungry? Don&apos;t Wait. Just Eat! Hot meals, crispy snacks &amp; cold sips ready in minutes.
            </p>
          </div>

          <div>
            <p className="text-sm font-extrabold text-[#FFD43B] mb-4">Quick Links</p>
            <ul className="space-y-2.5 text-sm font-semibold text-white/80">
              <li>
                <button type="button" onClick={() => onNavigate('home')} className="hover:text-[#FFD43B] transition-colors cursor-pointer">
                  Home
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('menu', 'All')} className="hover:text-[#FFD43B] transition-colors cursor-pointer">
                  Full Menu
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('orders')} className="hover:text-[#FFD43B] transition-colors cursor-pointer">
                  My Orders
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('admin')} className="hover:text-[#FFD43B] transition-colors cursor-pointer">
                  Admin Console
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('auth')} className="hover:text-[#FFD43B] transition-colors cursor-pointer">
                  Student Sign In
                </button>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-sm font-extrabold text-[#FF6B6B] mb-4">Food Zones</p>
            <ul className="space-y-2.5 text-sm font-semibold text-white/80">
              {FOOD_CATEGORIES.map((category) => (
                <li key={category}>
                  <button
                    type="button"
                    onClick={() => onNavigate('menu', category)}
                    className="hover:text-[#FFD43B] transition-colors cursor-pointer"
                  >
                    {CATEGORY_META[category].label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-sm font-extrabold text-[#10B981] mb-4">Contact Us</p>
            <ul className="space-y-3 text-sm text-white/85 font-medium">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#FFD43B] mt-0.5 shrink-0" />
                <span>Near F-Block, KSR College of Engineering</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-[#FF6B6B] shrink-0" />
                <a href="tel:8667316767" className="tabular-nums hover:text-[#FFD43B] hover:underline">
                  8667316767
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[#A78BFA] shrink-0" />
                <a href="mailto:hashini@gmail.com" className="hover:text-[#FFD43B] hover:underline break-all">
                  hashini@gmail.com
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#10B981] mt-0.5 shrink-0" />
                <div className="leading-snug">
                  <p>Monday – Saturday: 08:30 AM to 05:00 PM</p>
                  <p className="text-white/55 mt-0.5">Sunday: Closed</p>
                </div>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 text-xs text-white/60 flex flex-col sm:flex-row justify-between gap-2 font-medium">
          <span>&copy; {new Date().getFullYear()} Smart Canteen &middot; The Campus Food Club.</span>
          <span>3 Express Pickup Slots &middot; Live Stock Updates</span>
        </div>
      </div>
    </footer>
  );
}

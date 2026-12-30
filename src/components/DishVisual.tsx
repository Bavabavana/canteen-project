import { useState } from 'react';
import { Award, Coffee, Cookie, Drumstick, Flame, Leaf, Sparkles } from 'lucide-react';
import type { FoodCategory, MenuItem } from '../types';

const TONE_STYLES: Record<
  string,
  { bg: string; text: string; accent: string; ring: string }
> = {
  saffron: {
    bg: 'bg-gradient-to-br from-[#FFF5CC] via-[#FFE680] to-[#FFD43B]',
    text: 'text-[#1C1830]',
    accent: 'text-[#784A00]',
    ring: 'bg-white/80',
  },
  chili: {
    bg: 'bg-gradient-to-br from-[#FFE4E4] via-[#FFC2C2] to-[#FF9B9B]',
    text: 'text-[#1C1830]',
    accent: 'text-[#9F1239]',
    ring: 'bg-white/80',
  },
  espresso: {
    bg: 'bg-gradient-to-br from-[#EDE4FF] via-[#D9C7FF] to-[#BFA3FF]',
    text: 'text-[#1C1830]',
    accent: 'text-[#4A22B8]',
    ring: 'bg-white/80',
  },
  amber: {
    bg: 'bg-gradient-to-br from-[#FFF5CC] via-[#FFE066] to-[#FFD43B]',
    text: 'text-[#1C1830]',
    accent: 'text-[#784A00]',
    ring: 'bg-white/80',
  },
  forest: {
    bg: 'bg-gradient-to-br from-[#D6F8EC] via-[#A7F3D0] to-[#6EE7B7]',
    text: 'text-[#1C1830]',
    accent: 'text-[#065F46]',
    ring: 'bg-white/80',
  },
};

const POPULAR_IDS = new Set([
  'nonveg-chicken-biryani',
  'veg-masala-dosa',
  'snack-burger',
  'bev-cold-coffee',
  'snack-samosa',
]);

const CHEFS_PICK_IDS = new Set([
  'nonveg-chicken-65',
  'veg-paneer-rice',
  'veg-pongal',
  'snack-french-fries',
  'bev-badam-milk',
]);

function getPromoBadge(item: MenuItem): { label: string; className: string; icon: typeof Flame } | null {
  if (item.featured) {
    return {
      label: 'Bestseller',
      className: 'bg-[#6C3CE9] text-white',
      icon: Flame,
    };
  }
  if (CHEFS_PICK_IDS.has(item.id)) {
    return {
      label: "Chef's Pick",
      className: 'bg-[#FF6B6B] text-white',
      icon: Award,
    };
  }
  if (POPULAR_IDS.has(item.id)) {
    return {
      label: 'Popular',
      className: 'bg-[#FFD43B] text-[#1C1830]',
      icon: Sparkles,
    };
  }
  return null;
}

export function CategoryIcon({
  category,
  className,
}: {
  category: FoodCategory;
  className?: string;
}) {
  if (category === 'VEG') return <Leaf className={className} strokeWidth={2.2} />;
  if (category === 'NON-VEG') return <Drumstick className={className} strokeWidth={2.2} />;
  if (category === 'SNACKS') return <Cookie className={className} strokeWidth={2.2} />;
  return <Coffee className={className} strokeWidth={2.2} />;
}

export function DishVisual({
  item,
  className = '',
  priority = false,
}: {
  item: MenuItem;
  className?: string;
  priority?: boolean;
}) {
  const [imageFailed, setImageFailed] = useState(false);

  const isOut = !item.available || item.availableStock === 0;
  const badge = !isOut ? getPromoBadge(item) : null;
  const BadgeIcon = badge?.icon;

  if (item.imageUrl && !imageFailed) {
    return (
      <div className={`relative overflow-hidden bg-[#EDE4FF] ${className}`}>
        <img
          src={item.imageUrl}
          alt={item.name}
          referrerPolicy="no-referrer"
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setImageFailed(true)}
          className={`h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.08] ${
            isOut ? 'grayscale opacity-70' : ''
          }`}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#1C1830]/35 to-transparent"
        />

        {/* Veg / Non-Veg dot mark */}
        <span
          title={item.isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
          aria-label={item.isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
          className={`absolute top-3 left-3 w-6 h-6 rounded-lg bg-white/95 shadow-md flex items-center justify-center border-2 ${
            item.isVeg ? 'border-[#10B981]' : 'border-[#FF6B6B]'
          }`}
        >
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              item.isVeg ? 'bg-[#10B981]' : 'bg-[#FF6B6B]'
            }`}
          />
        </span>

        {/* Bestseller / Popular / Chef's Pick badge */}
        {badge && BadgeIcon && (
          <span
            className={`absolute top-3 right-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold shadow-md ${badge.className}`}
          >
            <BadgeIcon className="w-3 h-3 shrink-0" />
            <span>{badge.label}</span>
          </span>
        )}

        {isOut && (
          <div className="absolute inset-0 bg-[#1C1830]/65 backdrop-blur-[2px] flex items-center justify-center">
            <span className="text-white text-xs font-extrabold tracking-wide bg-[#FF6B6B] px-4 py-1.5 rounded-full shadow-lg">
              OUT OF STOCK
            </span>
          </div>
        )}
      </div>
    );
  }

  const fallbackTone =
    item.category === 'VEG'
      ? 'forest'
      : item.category === 'NON-VEG'
        ? 'chili'
        : item.category === 'SNACKS'
          ? 'saffron'
          : 'espresso';
  const tone = TONE_STYLES[item.accentTone || fallbackTone] || TONE_STYLES[fallbackTone];

  return (
    <div
      className={`relative overflow-hidden ${tone.bg} flex flex-col justify-between p-5 ${className} ${
        isOut ? 'opacity-70 grayscale' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={`text-xs font-extrabold tracking-wide ${tone.accent}`}>
            {item.category}
          </span>
          {badge && BadgeIcon && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${badge.className}`}
            >
              <BadgeIcon className="w-2.5 h-2.5" />
              {badge.label}
            </span>
          )}
        </div>
        <span className={`w-9 h-9 rounded-xl ${tone.ring} flex items-center justify-center`}>
          <CategoryIcon category={item.category} className={`w-4 h-4 ${tone.accent}`} />
        </span>
      </div>
      <div>
        <p className={`font-display text-2xl font-extrabold leading-tight ${tone.text}`}>
          {item.name}
        </p>
        {isOut && (
          <p className="mt-1.5 text-xs font-extrabold tracking-wide text-[#D63636]">
            OUT OF STOCK
          </p>
        )}
      </div>
    </div>
  );
}

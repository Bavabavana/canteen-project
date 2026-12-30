import { ArrowRight, Flame, Minus, Plus, Clock } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { formatINR } from '../lib/api';
import { CATEGORY_META, FOOD_CATEGORIES, type FoodCategory, type MenuItem } from '../types';
import { CategoryIcon, DishVisual } from './DishVisual';

interface CampusCravingsProps {
  items: MenuItem[];
  loading: boolean;
  onSelectCategory: (cat: 'All' | FoodCategory) => void;
}

export function CategoryCardsSection({
  items,
  onSelectCategory,
}: {
  items: MenuItem[];
  onSelectCategory: (cat: 'All' | FoodCategory) => void;
}) {
  const counts: Record<FoodCategory, number> = {
    VEG: 0,
    'NON-VEG': 0,
    SNACKS: 0,
    BEVERAGES: 0,
  };
  for (const item of items) {
    if (counts[item.category] !== undefined) counts[item.category] += 1;
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-widest text-[#6C3CE9] mb-1.5">
            Pick Your Vibe
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1C1830]">
            Explore 4 Tasty Zones
          </h2>
        </div>
        <button
          type="button"
          onClick={() => onSelectCategory('All')}
          className="inline-flex items-center gap-1.5 self-start sm:self-auto text-sm font-extrabold text-[#6C3CE9] hover:text-[#FF6B6B] transition-colors cursor-pointer"
        >
          <span>See all {items.length} dishes</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {FOOD_CATEGORIES.map((cat) => {
          const meta = CATEGORY_META[cat];
          return (
            <button
              key={cat}
              type="button"
              onClick={() => onSelectCategory(cat)}
              className={`group relative overflow-hidden rounded-[2rem] ${meta.cardBgClass} p-5 text-left border-2 border-white shadow-[0_14px_30px_-16px_rgba(28,24,48,0.22)] hover:-translate-y-2 hover:shadow-[0_24px_40px_-18px_rgba(28,24,48,0.3)] transition-all duration-250 cursor-pointer flex flex-col justify-between min-h-[250px]`}
            >
              <div className="flex items-start justify-between gap-2 relative z-10">
                <span className="w-12 h-12 rounded-2xl bg-white shadow-sm flex items-center justify-center shrink-0 group-hover:rotate-6 transition-transform">
                  <CategoryIcon category={cat} className={`w-6 h-6 ${meta.badgeTextClass}`} />
                </span>
                <span className="rounded-full bg-[#1C1830]/10 px-3 py-1 font-mono text-xs font-extrabold text-[#1C1830] tabular-nums">
                  {counts[cat]} items
                </span>
              </div>

              {/* Real food photo cutout inside card */}
              <div className="my-4 h-28 w-full rounded-2xl overflow-hidden border-2 border-white/80 shadow-md">
                <img
                  src={meta.imageSrc}
                  alt={meta.label}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                />
              </div>

              <div className="relative z-10">
                <h3 className={`font-display text-2xl font-extrabold leading-tight ${meta.headingClass}`}>
                  {meta.label}
                </h3>
                <p className="mt-1 text-xs font-semibold text-[#1C1830]/75 leading-snug">
                  {meta.subtitle}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function CampusCravingsSection({
  items,
  loading,
  onSelectCategory,
}: CampusCravingsProps) {
  const { addItem, decrementItem, getQuantity } = useCart();

  const trending = items
    .filter((i) => i.featured)
    .slice(0, 8);

  if (!loading && trending.length === 0) return null;

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-widest text-[#FF6B6B] mb-1.5">
            <Flame className="w-4 h-4" />
            Trending Right Now
          </span>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1C1830]">
            Campus Cravings
          </h2>
          <p className="mt-1.5 text-sm sm:text-base text-[#554E70] font-medium">
            The dishes students race to order before every break slot fills up.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSelectCategory('All')}
          className="group inline-flex items-center gap-2 rounded-full bg-[#1C1830] hover:bg-[#6C3CE9] text-white px-5 py-2.5 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <span>Full Menu</span>
          <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="rounded-[1.75rem] bg-white p-3 animate-pulse">
              <div className="aspect-[4/3] rounded-2xl bg-[#EDE4FF]" />
              <div className="p-3 space-y-2.5">
                <div className="h-4 w-2/3 bg-[#EDE4FF] rounded" />
                <div className="h-3 w-full bg-[#F7F3FF] rounded" />
                <div className="h-9 w-24 bg-[#EDE4FF] rounded-xl mt-2" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {trending.map((item, idx) => {
            const qty = getQuantity(item.id);
            const isOut = !item.available || item.availableStock <= 0;
            const isLow = !isOut && item.availableStock < 5;
            const maxAllowed = Math.min(20, item.availableStock);

            return (
              <article
                key={item.id}
                className="group rounded-[1.75rem] bg-white p-3 border border-[#6C3CE9]/10 shadow-[0_10px_28px_-14px_rgba(28,24,48,0.18)] hover:-translate-y-2 hover:shadow-[0_24px_42px_-16px_rgba(108,60,233,0.28)] transition-all duration-250 flex flex-col"
              >
                <DishVisual
                  item={item}
                  priority={idx < 4}
                  className="aspect-[4/3] w-full rounded-[1.25rem] shrink-0"
                />
                <div className="px-2 pt-3.5 pb-1 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                    <span className={CATEGORY_META[item.category].badgeTextClass}>
                      {CATEGORY_META[item.category].label}
                    </span>
                    <span
                      className={`tabular-nums ${
                        isOut
                          ? 'text-[#D63636]'
                          : isLow
                            ? 'text-[#D63636]'
                            : 'text-[#047857]'
                      }`}
                    >
                      {isOut
                        ? 'Sold Out'
                        : isLow
                          ? `Only ${item.availableStock} left`
                          : `${item.availableStock} left`}
                    </span>
                  </div>

                  <h3 className="mt-1 font-display text-lg font-extrabold text-[#1C1830] leading-snug group-hover:text-[#6C3CE9] transition-colors">
                    {item.name}
                  </h3>
                  <p className="mt-1 text-xs text-[#554E70] line-clamp-2 flex-1">
                    {item.description}
                  </p>

                  <div className="mt-3.5 pt-3 border-t border-[#6C3CE9]/10 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-lg font-extrabold text-[#1C1830] tabular-nums block leading-none">
                        {formatINR(item.price)}
                      </span>
                      <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#7E7796] tabular-nums">
                        <Clock className="w-3 h-3 text-[#6C3CE9]" />
                        {item.prepMinutes} min
                      </span>
                    </div>

                    {isOut ? (
                      <button
                        type="button"
                        disabled
                        className="px-3.5 py-2 rounded-xl bg-[#F7F3FF] text-[#D63636] text-xs font-extrabold cursor-not-allowed"
                      >
                        Sold Out
                      </button>
                    ) : qty === 0 ? (
                      <button
                        type="button"
                        onClick={() => addItem(item)}
                        className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-[#6C3CE9] hover:bg-[#5428CA] text-white text-xs font-extrabold shadow-[0_6px_14px_-6px_rgba(108,60,233,0.7)] active:scale-95 transition-all cursor-pointer whitespace-nowrap"
                      >
                        Add +
                      </button>
                    ) : (
                      <div className="inline-flex items-center gap-1 rounded-xl p-1 bg-[#FFD43B]">
                        <button
                          type="button"
                          onClick={() => decrementItem(item.id)}
                          aria-label={`Remove one ${item.name}`}
                          className="w-7 h-7 rounded-lg bg-white text-[#1C1830] flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-6 text-center font-mono text-xs font-extrabold text-[#1C1830] tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => addItem(item)}
                          disabled={qty >= maxAllowed}
                          aria-label={`Add one more ${item.name}`}
                          className="w-7 h-7 rounded-lg bg-[#6C3CE9] text-white flex items-center justify-center disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

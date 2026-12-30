import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Coffee,
  Cookie,
  Leaf,
  Minus,
  Plus,
  Search,
  Sunrise,
  UtensilsCrossed,
  X,
  XCircle,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { formatINR } from '../lib/api';
import {
  CATEGORY_META,
  type FoodCategory,
  type MenuItem,
} from '../types';
import { CategoryIcon, DishVisual } from './DishVisual';

interface MenuSectionProps {
  items: MenuItem[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  title?: string;
  subtitle?: string;
  initialCategory?: 'All' | FoodCategory;
}

type MealTab = 'All' | 'Breakfast' | 'Lunch' | 'Snacks' | 'Beverages';
type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'prep-asc';

const BREAKFAST_IDS = new Set([
  'veg-idly',
  'veg-dosa',
  'veg-masala-dosa',
  'veg-pongal',
  'veg-poori',
  'nonveg-egg-dosa',
  'snack-vada',
]);

function matchesMealTab(item: MenuItem, tab: MealTab): boolean {
  if (tab === 'All') return true;
  if (tab === 'Snacks') return item.category === 'SNACKS';
  if (tab === 'Beverages') return item.category === 'BEVERAGES';
  if (tab === 'Breakfast') {
    if (BREAKFAST_IDS.has(item.id)) return true;
    const lower = item.name.toLowerCase();
    return (
      lower.includes('idly') ||
      lower.includes('idli') ||
      lower.includes('dosa') ||
      lower.includes('pongal') ||
      lower.includes('poori') ||
      lower.includes('vada')
    );
  }
  if (item.category === 'SNACKS' || item.category === 'BEVERAGES') return false;
  return !matchesMealTab(item, 'Breakfast');
}

function initialCategoryToMealTab(cat: 'All' | FoodCategory): MealTab {
  if (cat === 'SNACKS') return 'Snacks';
  if (cat === 'BEVERAGES') return 'Beverages';
  if (cat === 'VEG') return 'Breakfast';
  if (cat === 'NON-VEG') return 'Lunch';
  return 'All';
}

const MEAL_TABS: Array<{ id: MealTab; label: string; icon: typeof UtensilsCrossed; activeBg: string }> = [
  { id: 'All', label: 'All', icon: UtensilsCrossed, activeBg: 'bg-[#1C1830] text-white' },
  { id: 'Breakfast', label: 'Breakfast', icon: Sunrise, activeBg: 'bg-[#10B981] text-white' },
  { id: 'Lunch', label: 'Lunch', icon: UtensilsCrossed, activeBg: 'bg-[#FF6B6B] text-white' },
  { id: 'Snacks', label: 'Snacks', icon: Cookie, activeBg: 'bg-[#FFD43B] text-[#1C1830]' },
  { id: 'Beverages', label: 'Beverages', icon: Coffee, activeBg: 'bg-[#6C3CE9] text-white' },
];

export function MenuSection({
  items,
  loading,
  error,
  onRetry,
  title = 'The Full Campus Menu',
  subtitle = 'Pick your cravings across Breakfast, Lunch, Snacks & Beverages — all live stock & INR (₹) pricing.',
  initialCategory = 'All',
}: MenuSectionProps) {
  const { addItem, decrementItem, getQuantity } = useCart();
  const [search, setSearch] = useState('');
  const [mealTab, setMealTab] = useState<MealTab>(() => initialCategoryToMealTab(initialCategory));
  const [vegOnly, setVegOnly] = useState(() => initialCategory === 'VEG');
  const [sortBy, setSortBy] = useState<SortOption>('featured');

  useEffect(() => {
    setMealTab(initialCategoryToMealTab(initialCategory));
    setVegOnly(initialCategory === 'VEG');
  }, [initialCategory]);

  const mealTabCounts = useMemo(() => {
    const counts: Record<MealTab, number> = {
      All: items.length,
      Breakfast: 0,
      Lunch: 0,
      Snacks: 0,
      Beverages: 0,
    };
    for (const item of items) {
      if (matchesMealTab(item, 'Breakfast')) counts.Breakfast += 1;
      if (matchesMealTab(item, 'Lunch')) counts.Lunch += 1;
      if (matchesMealTab(item, 'Snacks')) counts.Snacks += 1;
      if (matchesMealTab(item, 'Beverages')) counts.Beverages += 1;
    }
    return counts;
  }, [items]);

  const sortItems = (list: MenuItem[]) => {
    if (sortBy === 'price-asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price-desc') return [...list].sort((a, b) => b.price - a.price);
    if (sortBy === 'prep-asc') return [...list].sort((a, b) => a.prepMinutes - b.prepMinutes);
    return [...list].sort(
      (a, b) =>
        Number(b.available && b.availableStock > 0) - Number(a.available && a.availableStock > 0) ||
        Number(b.featured) - Number(a.featured)
    );
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = items.filter((item) => {
      if (!matchesMealTab(item, mealTab)) return false;
      if (vegOnly && !item.isVeg) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.description.toLowerCase().includes(q) &&
        !item.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    return sortItems(list);
  }, [items, mealTab, vegOnly, search, sortBy]);

  return (
    <section
      id="menu-section"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 pb-28 md:pb-16"
    >
      <div className="mb-8">
        <span className="inline-block rounded-full bg-[#EDE4FF] text-[#6C3CE9] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider mb-3">
          Live Campus Kitchen
        </span>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-[#1C1830]">
          {title}
        </h1>
        <p className="mt-2.5 text-sm sm:text-base text-[#554E70] font-medium max-w-2xl">
          {subtitle}
        </p>
      </div>

      {/* Modern Search, Veg Toggle, Sort & Vibrant Tabs */}
      <div className="mb-9 rounded-3xl bg-white p-4 sm:p-5 border border-[#6C3CE9]/10 shadow-[0_10px_28px_-16px_rgba(28,24,48,0.16)] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4.5 h-4.5 text-[#6C3CE9] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Craving Dosa, Chicken Biryani, Burger, or Cold Coffee?"
              aria-label="Search food items"
              className="w-full h-12 pl-11 pr-10 rounded-2xl bg-[#F7F3FF] border-2 border-transparent text-sm font-medium text-[#1C1830] placeholder:text-[#7E7796] focus:outline-none focus:border-[#6C3CE9] focus:bg-white transition-colors"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#7E7796] hover:text-[#1C1830] cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setVegOnly((prev) => !prev)}
              aria-pressed={vegOnly}
              className={`inline-flex items-center gap-2 h-12 px-4 rounded-2xl text-sm font-extrabold border-2 transition-all cursor-pointer whitespace-nowrap ${
                vegOnly
                  ? 'bg-[#10B981] text-white border-[#10B981] shadow-sm'
                  : 'bg-[#D6F8EC]/60 text-[#065F46] border-[#10B981]/30 hover:bg-[#D6F8EC]'
              }`}
            >
              <Leaf className="w-4 h-4" />
              <span>Veg Only</span>
            </button>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort menu items"
              className="h-12 px-4 rounded-2xl bg-[#F7F3FF] border-2 border-transparent text-sm font-bold text-[#1C1830] focus:outline-none focus:border-[#6C3CE9]"
            >
              <option value="featured">Sort: Trending</option>
              <option value="price-asc">Price: Low to High (₹)</option>
              <option value="price-desc">Price: High to Low (₹)</option>
              <option value="prep-asc">Fastest Prep</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {MEAL_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = mealTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMealTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? `${tab.activeBg} shadow-md`
                    : 'bg-[#F7F3FF] text-[#554E70] hover:bg-[#EDE4FF] hover:text-[#1C1830]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-xs tabular-nums px-2 py-0.5 rounded-full ${
                    active ? 'bg-black/12' : 'bg-white text-[#1C1830]'
                  }`}
                >
                  {mealTabCounts[tab.id]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Loading skeleton */}
      {loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <div key={n} className="rounded-[1.75rem] bg-white p-3 animate-pulse">
              <div className="aspect-[4/3] rounded-2xl bg-[#EDE4FF]" />
              <div className="p-3 space-y-2.5">
                <div className="h-3 w-20 bg-[#EDE4FF] rounded" />
                <div className="h-5 w-2/3 bg-[#EDE4FF] rounded" />
                <div className="h-4 w-full bg-[#F7F3FF] rounded" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <div className="rounded-3xl bg-white border-2 border-[#FF6B6B]/40 p-8 text-center">
          <p className="text-base font-extrabold text-[#1C1830]">Could not load the menu</p>
          <p className="mt-1 text-sm text-[#554E70]">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 px-6 py-2.5 rounded-2xl bg-[#6C3CE9] text-white text-sm font-bold hover:bg-[#5428CA] cursor-pointer"
          >
            Try Again
          </button>
        </div>
      )}

      {/* Empty */}
      {!loading && !error && filteredItems.length === 0 && (
        <div className="rounded-3xl bg-white p-12 text-center border border-[#6C3CE9]/10">
          <div className="w-16 h-16 rounded-full bg-[#EDE4FF] text-[#6C3CE9] flex items-center justify-center mx-auto mb-4">
            <Search className="w-7 h-7" />
          </div>
          <p className="font-display text-2xl font-extrabold text-[#1C1830]">
            Nothing matches that craving
          </p>
          <p className="mt-1.5 text-sm text-[#554E70]">
            Clear your search or switch tabs to explore all {items.length} dishes.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setMealTab('All');
              setVegOnly(false);
            }}
            className="mt-5 px-6 py-3 rounded-2xl bg-[#6C3CE9] text-white text-sm font-bold hover:bg-[#5428CA] cursor-pointer"
          >
            Show All Dishes
          </button>
        </div>
      )}

      {/* Menu Grid: 3–4 food cards per row */}
      {!loading && !error && filteredItems.length > 0 && (
        <div className="space-y-5">
          <div className="flex items-center justify-between text-sm font-semibold text-[#554E70]">
            <span>
              Showing <strong className="text-[#1C1830] tabular-nums">{filteredItems.length}</strong>{' '}
              {vegOnly ? 'veg ' : ''}
              {mealTab === 'All' ? 'dishes' : `${mealTab.toLowerCase()} picks`}
            </span>
            {(vegOnly || search || mealTab !== 'All') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setMealTab('All');
                  setVegOnly(false);
                }}
                className="font-extrabold text-[#FF6B6B] hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {filteredItems.map((item, idx) => {
              const qty = getQuantity(item.id);
              const meta = CATEGORY_META[item.category];
              const isOut = !item.available || item.availableStock <= 0;
              const isLow = !isOut && item.availableStock < 5;
              const maxAllowed = Math.min(20, item.availableStock);

              return (
                <article
                  key={item.id}
                  className="group rounded-[1.75rem] bg-white p-3 border border-[#6C3CE9]/10 shadow-[0_8px_24px_-14px_rgba(28,24,48,0.16)] hover:-translate-y-2 hover:shadow-[0_24px_40px_-18px_rgba(108,60,233,0.28)] hover:border-[#6C3CE9]/35 transition-all duration-250 flex flex-col"
                >
                  <DishVisual
                    item={item}
                    priority={idx < 4}
                    className="aspect-[4/3] w-full rounded-[1.25rem] shrink-0"
                  />

                  <div className="px-2 pt-3.5 pb-1 flex-1 flex flex-col">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                      <span className={`inline-flex items-center gap-1 ${meta.badgeTextClass}`}>
                        <CategoryIcon category={item.category} className="w-3.5 h-3.5 shrink-0" />
                        <span>{meta.label}</span>
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 whitespace-nowrap tabular-nums ${
                          isOut
                            ? 'text-[#D63636]'
                            : isLow
                              ? 'text-[#D63636]'
                              : 'text-[#047857]'
                        }`}
                      >
                        {isOut ? (
                          <XCircle className="w-3.5 h-3.5" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isOut
                            ? 'OUT OF STOCK'
                            : isLow
                              ? `Only ${item.availableStock} Left`
                              : `${item.availableStock} left`}
                        </span>
                      </span>
                    </div>

                    <h3 className="mt-1.5 font-display text-lg font-extrabold text-[#1C1830] leading-snug group-hover:text-[#6C3CE9] transition-colors">
                      {item.name}
                    </h3>

                    <p className="mt-1 text-xs leading-relaxed text-[#554E70] line-clamp-2 flex-1">
                      {item.description}
                    </p>

                    {item.reservedStock > 0 && !isOut && (
                      <p className="mt-2 text-[11px] font-bold text-[#6C3CE9] tabular-nums">
                        {item.reservedStock} held in checkout
                      </p>
                    )}

                    <div className="mt-4 pt-3 border-t border-[#6C3CE9]/10 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-lg font-extrabold text-[#1C1830] tabular-nums block leading-none">
                          {formatINR(item.price)}
                        </span>
                        <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#7E7796] tabular-nums">
                          <Clock className="w-3 h-3 text-[#6C3CE9]" />
                          <span>{item.prepMinutes} min</span>
                        </span>
                      </div>

                      {isOut ? (
                        <button
                          type="button"
                          disabled
                          className="px-3.5 py-2 rounded-xl bg-[#F7F3FF] text-[#D63636] text-xs font-extrabold cursor-not-allowed whitespace-nowrap"
                        >
                          Sold Out
                        </button>
                      ) : qty === 0 ? (
                        <button
                          type="button"
                          onClick={() => addItem(item)}
                          className={`inline-flex items-center gap-1 px-4 py-2 rounded-xl text-xs font-extrabold shadow-sm active:scale-95 transition-all cursor-pointer whitespace-nowrap ${meta.buttonClass}`}
                        >
                          Add +
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-1 rounded-xl p-1 bg-[#FFD43B]">
                          <button
                            type="button"
                            onClick={() => decrementItem(item.id)}
                            aria-label={`Remove one ${item.name}`}
                            className="w-7 h-7 rounded-lg bg-white text-[#1C1830] flex items-center justify-center hover:bg-[#F7F3FF] cursor-pointer"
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
                            className="w-7 h-7 rounded-lg bg-[#6C3CE9] text-white flex items-center justify-center hover:bg-[#5428CA] disabled:opacity-40 cursor-pointer"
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
        </div>
      )}
    </section>
  );
}

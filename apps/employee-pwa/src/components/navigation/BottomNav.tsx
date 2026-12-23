import { NavLink } from 'react-router-dom';
import { History, Home, Receipt, User } from 'lucide-react';
import { useCartStore } from '@/stores/cart-store';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/bill', label: 'New Bill', icon: Receipt, primary: true },
  { to: '/history', label: 'History', icon: History },
  { to: '/profile', label: 'Profile', icon: User },
];

export function BottomNav() {
  const itemCount = useCartStore((s) => s.items.reduce((sum, i) => sum + i.quantity, 0));

  return (
    <nav
      aria-label="Employee POS navigation"
      className="no-print safe-pb fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur-md lg:inset-y-0 lg:right-auto lg:w-20 lg:border-r lg:border-t-0 lg:pt-20"
    >
      <div className="mx-auto grid max-w-lg grid-cols-4 px-2 pt-1.5 lg:flex lg:flex-col lg:items-center lg:gap-4 lg:px-1.5 lg:pt-0">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'relative flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-2xl px-2 text-[11px] font-medium transition-colors lg:h-16 lg:w-16',
                  item.primary
                    ? isActive
                      ? 'bg-copper text-white shadow-sm'
                      : 'bg-copper-soft text-copper hover:bg-copper hover:text-white'
                    : isActive
                      ? 'bg-charcoal/5 text-charcoal font-semibold'
                      : 'text-neutral-500 hover:text-charcoal',
                )
              }
            >
              <span className="relative">
                <Icon className="h-5 w-5" />
                {item.primary && itemCount > 0 && (
                  <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-charcoal px-1 text-[10px] font-bold text-white">
                    {itemCount > 9 ? '9+' : itemCount}
                  </span>
                )}
              </span>
              <span className="leading-tight">{item.label}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}

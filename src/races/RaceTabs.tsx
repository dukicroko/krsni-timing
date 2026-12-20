import { ListOrdered, Settings, Timer, Trophy } from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { useRaceText } from './labels';

const tabs = { riders: ListOrdered, timing: Timer, results: Trophy, event: Settings };
type Tab = keyof typeof tabs;

function visible(tab: Tab, hasAccess: boolean) {
  return hasAccess || tab === 'results' || tab === 'event';
}

// Apply the same rule to the menu and to links opened directly or from history.
export function useRaceTab(hasAccess: boolean): Tab {
  const [params] = useSearchParams();
  const tab = params.get('tab');
  if (tab === 'event' || tab === 'riders' || tab === 'timing') {
    if (visible(tab, hasAccess)) return tab;
  }
  return 'results';
}

export function RaceTabs({ selected, hasAccess }: { selected: Tab; hasAccess: boolean }) {
  const text = useRaceText();
  const { state } = useLocation();
  return (
    <nav className="race-tabs" aria-label={text.section}>
      {(Object.keys(tabs) as Tab[]).map((name) => {
        if (!visible(name, hasAccess)) return null;
        const Icon = tabs[name];
        const active = selected === name;
        return (
          <Link
            key={name}
            to={'?tab=' + name}
            className={name === 'event' && hasAccess ? 'settings-icon' : undefined}
            replace={active}
            state={name === 'event' ? { fromTab: active ? state?.fromTab : selected } : null}
            aria-label={text[name]}
            aria-current={active ? 'page' : undefined}
            onClick={() => window.scrollTo(0, 0)}
          >
            <Icon size={18} />
            {(name !== 'event' || !hasAccess) && text[name]}
          </Link>
        );
      })}
    </nav>
  );
}

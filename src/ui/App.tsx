import {
  BarChart3,
  CalendarCheck,
  Gauge,
  Layers,
  Menu,
  Moon,
  NotebookPen,
  Plus,
  Settings as SettingsIcon,
  Sun,
  Target,
  Timer,
  X,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useStore } from '../state/store';
import { CaptureProvider, useCapture } from './forms/ActivityForm';
import { FeedbackProvider } from './components/feedback';
import { fmtClock, useElapsed } from './components/Timer';
import { SyncIndicator } from './components/SyncPanel';
import { Button, cx } from './components/ui';
import { Onboarding } from './pages/Onboarding';
import { DashboardPage } from './pages/Dashboard';
import { AreasPage } from './pages/Areas';
import { GoalsPage } from './pages/Goals';
import { TimePage } from './pages/Time';
import { StatsPage } from './pages/Stats';
import { JournalPage } from './pages/Journal';
import { ReviewPage } from './pages/Review';
import { SettingsPage } from './pages/Settings';

export type Route = 'dashboard' | 'areas' | 'goals' | 'time' | 'stats' | 'journal' | 'review' | 'settings';

const NAV: { route: Route; label: string; icon: typeof Gauge }[] = [
  { route: 'dashboard', label: 'Cockpit', icon: Gauge },
  { route: 'time', label: 'Zeiterfassung', icon: Timer },
  { route: 'goals', label: 'Ziele', icon: Target },
  { route: 'areas', label: 'Lebensbereiche', icon: Layers },
  { route: 'stats', label: 'Statistik', icon: BarChart3 },
  { route: 'review', label: 'Wochenreview', icon: CalendarCheck },
  { route: 'journal', label: 'Reflexion', icon: NotebookPen },
  { route: 'settings', label: 'Einstellungen', icon: SettingsIcon },
];

function parseHash(): { route: Route; param?: string } {
  const [, route, param] = window.location.hash.split('/');
  return NAV.some((n) => n.route === route) ? { route: route as Route, param } : { route: 'dashboard' };
}

export function navigate(route: Route, param?: string) {
  window.location.hash = `/${route}${param ? '/' + param : ''}`;
}

function useHashRoute() {
  const [r, setR] = useState(parseHash);
  useEffect(() => {
    const on = () => {
      setR(parseHash());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return r;
}

function useTheme() {
  const { data } = useStore();
  const pref = data.settings.theme;
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = pref === 'dark' || (pref === 'system' && mq.matches);
      document.documentElement.classList.toggle('dark', dark);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0e1013' : '#f5f5f3');
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [pref]);
}

export function App() {
  const { ready, data } = useStore();
  useTheme();
  if (!ready) return <div className="flex h-full items-center justify-center text-sm text-muted">Lade lokale Daten …</div>;
  if (!data.settings.onboarded) return <Onboarding />;
  return (
    <FeedbackProvider>
      <CaptureProvider>
        <Shell />
      </CaptureProvider>
    </FeedbackProvider>
  );
}

function Shell() {
  const { route, param } = useHashRoute();
  const [menuOpen, setMenuOpen] = useState(false);
  const { openActivity } = useCapture();

  useEffect(() => setMenuOpen(false), [route]);

  const pages: Record<Route, ReactNode> = {
    dashboard: <DashboardPage />,
    areas: <AreasPage />,
    goals: <GoalsPage focusId={param} />,
    time: <TimePage />,
    stats: <StatsPage />,
    journal: <JournalPage />,
    review: <ReviewPage />,
    settings: <SettingsPage />,
  };

  return (
    <div className="min-h-full lg:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2">
        Zum Inhalt springen
      </a>

      {/* Mobile Kopfzeile */}
      <div className="safe-top sticky top-0 z-30 flex items-center justify-between border-b border-line bg-bg/90 px-4 pb-3 backdrop-blur lg:hidden">
        <Brand />
        <button type="button" aria-label="Menü öffnen" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)} className="rounded-lg p-2 text-muted hover:text-ink">
          <Menu size={20} />
        </button>
      </div>

      {menuOpen && <div className="fixed inset-0 z-40 bg-black/30 lg:hidden" onClick={() => setMenuOpen(false)} />}

      <aside
        className={cx(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-line bg-surface px-4 py-6 transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0',
          menuOpen ? 'translate-x-0' : '-translate-x-full',
        )}
        aria-label="Hauptnavigation"
      >
        <div className="mb-8 flex items-center justify-between px-2">
          <Brand />
          <button type="button" aria-label="Menü schließen" onClick={() => setMenuOpen(false)} className="rounded-lg p-1 text-muted lg:hidden">
            <X size={18} />
          </button>
        </div>
        <Button variant="primary" className="mb-6 w-full" onClick={() => openActivity()}>
          <Plus size={16} /> Aktivität erfassen
          <kbd className="ml-auto hidden rounded border border-bg/30 px-1.5 text-[10px] opacity-70 lg:inline">N</kbd>
        </Button>
        <nav>
          <ul className="space-y-0.5">
            {NAV.map(({ route: r, label, icon: Icon }) => (
              <li key={r}>
                <a
                  href={`#/${r}`}
                  aria-current={route === r ? 'page' : undefined}
                  className={cx(
                    'relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
                    route === r ? 'bg-surface-2 font-medium text-ink' : 'text-muted hover:bg-surface-2 hover:text-ink',
                  )}
                >
                  {route === r && <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded bg-accent" />}
                  <Icon size={17} strokeWidth={1.75} />
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-auto space-y-3">
          <TimerIndicator />
          <SyncIndicator />
          <ThemeToggle />
          <p className="px-2 text-[11px] leading-relaxed text-faint">Deine Daten gehören dir – lokal gespeichert, Sync nur mit deinem Dropbox.</p>
        </div>
      </aside>

      <main id="main" className="min-w-0 flex-1 px-4 py-6 sm:px-8 lg:px-12 lg:py-10">
        <div className="mx-auto max-w-6xl">{pages[route]}</div>
      </main>

      {/* Mobile: schwebender Erfassen-Button */}
      <button
        type="button"
        aria-label="Aktivität erfassen"
        onClick={() => openActivity()}
        className="safe-bottom fixed right-5 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-ink text-bg shadow-lg lg:hidden"
      >
        <Plus size={24} />
      </button>
    </div>
  );
}

function Brand() {
  return (
    <a href="#/dashboard" className="flex items-center gap-2.5">
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="7" className="fill-ink" />
        <circle cx="16" cy="17" r="9" fill="none" className="stroke-bg" strokeWidth="2" strokeDasharray="42 100" transform="rotate(135 16 17)" />
        <line x1="16" y1="17" x2="21" y2="12" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span className="text-[15px] font-semibold tracking-tight">
        Danish <span className="text-muted">OS</span>
      </span>
    </a>
  );
}

function TimerIndicator() {
  const { data } = useStore();
  const t = data.settings.timer;
  const elapsed = useElapsed(t?.startedAt);
  if (!t) return null;
  const area = data.areas.find((a) => a.id === t.areaId);
  return (
    <a href="#/time" className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-xs">
      <span className="h-2 w-2 rounded-full bg-accent" />
      <span className="num font-mono font-semibold">{fmtClock(elapsed)}</span>
      <span className="truncate text-muted">{area?.name}</span>
    </a>
  );
}

function ThemeToggle() {
  const { data, updateSettings } = useStore();
  const pref = data.settings.theme;
  const isDark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  return (
    <button
      type="button"
      onClick={() => updateSettings({ theme: isDark ? 'light' : 'dark' })}
      className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted hover:bg-surface-2 hover:text-ink"
      aria-label={isDark ? 'Hellen Modus aktivieren' : 'Dunklen Modus aktivieren'}
      data-theme={data.settings.theme}
    >
      {isDark ? <Sun size={17} strokeWidth={1.75} /> : <Moon size={17} strokeWidth={1.75} />}
      {isDark ? 'Light Mode' : 'Dark Mode'}
    </button>
  );
}

import {
  BookOpen,
  Briefcase,
  Building2,
  Car,
  Circle,
  Code,
  Dumbbell,
  FlaskConical,
  Globe,
  GraduationCap,
  Heart,
  Home,
  Landmark,
  Languages,
  Leaf,
  Music,
  Palette,
  PiggyBank,
  Plane,
  Sprout,
  Star,
  Target,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

/** Auswahl an Icons für Lebensbereiche. Gespeichert wird nur der Schlüssel. */
export const AREA_ICONS: Record<string, LucideIcon> = {
  circle: Circle,
  briefcase: Briefcase,
  'graduation-cap': GraduationCap,
  flask: FlaskConical,
  building: Building2,
  heart: Heart,
  dumbbell: Dumbbell,
  wallet: Wallet,
  'piggy-bank': PiggyBank,
  sprout: Sprout,
  home: Home,
  car: Car,
  landmark: Landmark,
  book: BookOpen,
  code: Code,
  globe: Globe,
  languages: Languages,
  leaf: Leaf,
  music: Music,
  palette: Palette,
  plane: Plane,
  star: Star,
  target: Target,
  users: Users,
};

export function AreaIcon({ name, size = 16, className }: { name: string; size?: number; className?: string }) {
  const I = AREA_ICONS[name] ?? Circle;
  return <I size={size} className={className} aria-hidden strokeWidth={1.75} />;
}

/** Farbiger Bereichs-Badge (Icon auf getönter Fläche). */
export function AreaBadge({ color, icon, size = 32 }: { color: string; icon: string; size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-lg"
      style={{ width: size, height: size, background: color + '1f', color }}
    >
      <AreaIcon name={icon} size={Math.round(size * 0.5)} />
    </span>
  );
}

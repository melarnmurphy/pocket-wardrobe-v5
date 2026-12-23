import { CloudRain, CloudSun, SunMedium, Wind, type LucideIcon } from "lucide-react";
import type { WeatherProfile } from "@/lib/domain/style-rules/knowledge/weather";

const ICONS: Record<WeatherProfile, LucideIcon> = {
  warm_sun: SunMedium,
  mild_clear: CloudSun,
  cool_breeze: Wind,
  cold_rain: CloudRain
};

/** The icon for a kind of weather. The words beside it carry the meaning. */
export function WeatherMark({ profile }: { profile: WeatherProfile }) {
  const Icon = ICONS[profile];
  return <Icon size={18} strokeWidth={1.5} aria-hidden="true" className="shrink-0 text-ink-meta" />;
}

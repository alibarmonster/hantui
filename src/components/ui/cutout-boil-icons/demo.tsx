import { getPlaceholderBrand } from "@/components/site/placeholder-logos";
import { CutoutBoilIcon, CutoutPoster, type CutoutIcon } from "@/components/ui/cutout-boil-icons/cutout-boil-icons";

const BRAND = getPlaceholderBrand("Quorvex").name;

const POSTERS: { icon: CutoutIcon; title: string; footer: string }[] = [
  { icon: "eye", title: "See the whole run.", footer: "Traces · logs · replays" },
  { icon: "key", title: "You hold the key.", footer: "Your account · your rules" },
  { icon: "gate", title: "A gate, not a wall.", footer: "Ask · approve · continue" },
  { icon: "compass", title: "Any road, one map.", footer: "Every tool · one view" },
  { icon: "sun", title: "It learns by morning.", footer: "Run · review · improve" },
];

export function Default() {
  return (
    <div className="grid w-full max-w-4xl grid-cols-1 justify-items-center gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {POSTERS.map((poster) => (
        <CutoutPoster key={poster.icon} brand={BRAND} {...poster} />
      ))}
    </div>
  );
}

const ICONS: CutoutIcon[] = ["eye", "key", "gate", "compass", "sun", "hand", "leaf", "moon"];

const PANELS = [
  { name: "On light", className: "bg-white text-neutral-700" },
  { name: "On dark", className: "bg-neutral-950 text-neutral-300" },
];

export function AllIcons() {
  return (
    <div className="grid w-full max-w-4xl gap-4">
      {PANELS.map((panel) => (
        <section key={panel.name} aria-label={panel.name} className={`rounded-lg border border-border p-4 ${panel.className}`}>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {ICONS.map((icon) => (
              <li key={icon} className="flex min-w-0 flex-col items-center gap-2">
                <CutoutBoilIcon icon={icon} size={128} />
                <CutoutBoilIcon icon={icon} size={64} />
                <span className="font-mono text-xs">{icon}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const MODES = [
  { play: "hover", label: "Hover or focus", icons: ["hand", "leaf"] },
  { play: "once", label: "Once, on first sight", icons: ["moon", "key"] },
] as const;

export function PlayModes() {
  return (
    <div className="grid w-full max-w-2xl grid-cols-1 gap-4 sm:grid-cols-2">
      {MODES.map((mode) =>
        mode.icons.map((icon) => (
          <button
            key={icon}
            type="button"
            className="flex min-h-11 flex-col items-center gap-2 rounded-lg border border-border bg-background p-4 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <CutoutBoilIcon icon={icon} play={mode.play} />
            <span className="text-sm font-medium">{mode.label}</span>
          </button>
        )),
      )}
    </div>
  );
}

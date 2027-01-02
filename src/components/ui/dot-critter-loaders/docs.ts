import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { CritterTerminal, DotCritterLoader } from "@/components/ui/dot-critter-loaders/dot-critter-loaders";

<DotCritterLoader critter="pelican" state={query.isPending ? "running" : "done"} label="Fetching" doneLabel="12 rows" />

// progress (0 to 100) moves the animal along its line.
<DotCritterLoader critter="snail" progress={upload} label="Uploading" />

<CritterTerminal
  command="studio deploy"
  tasks={[
    { critter: "puffer", label: "Unpacking", doneLabel: "Unpacked", run: unpack },
    { critter: "whale", label: "Starting the engine", doneLabel: "Engine running", errorLabel: "Engine stalled", run: start },
  ]}
  onComplete={(failed) => setOk(failed === 0)}
/>`,
  a11y: [
    "The task and its result are real text in a status region, so each is announced once. The animal's name and the art are decorative.",
    "With progress set, the stage is a progressbar named after the task.",
    "Hover and touch make the animal look at the pointer. Nothing depends on it.",
    "The default card has fixed dark colors for ground and text, so it reads the same on light and dark pages. If you change ground or text, check the contrast.",
    "Under prefers-reduced-motion each state is one still pose.",
  ],
  notes: [
    "Twelve animals: owl, gator, ram, armadillo, hippo, salamander, puffer, whale, pelican, hamster, snail and seal. Their drawings are short strings of color letters painted on 60 by 14 dots.",
    "All loaders step from one clock at 12 frames a second. A loader leaves it offscreen, when paused and after its ending, and the clock stops when none are left.",
    "On done the loop plays on to a good moment, at most about 600 ms, then the ending plays once and holds. A loader that mounts as done shows the last frame without replaying it.",
    "CritterTerminal calls each task's run once, when its line appears. A task without run finishes on its own. Changing the command or the jobs starts over.",
  ],
};

import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { SignalSpectrogram } from "@/components/ui/signal-spectrogram/signal-spectrogram";

// A simulated hum with a row of knocks.
<SignalSpectrogram />

// A microphone you already asked for, or an <audio> element.
<SignalSpectrogram
  source={{ stream }}
  events={[{ id: "rattle", start: 4, end: 6, low: 2000, high: 6000, label: "listen here" }]}
  onSelect={(range) => setRange(range)}
/>`,
  a11y: [
    "The band is a focusable group with a short summary. Arrow keys move a crosshair over time and pitch (Shift for bigger steps), Enter starts and ends a marked area, Space pauses and Escape clears.",
    "A 44px pause button is always there. Every found event is also a line in a list (clock time, plain words, length); with live on, each is announced once.",
    "Alert boxes are real buttons, and focusing one stops the flow so it stays put.",
    "Under reduced motion nothing flows: the window is still and moves on with Earlier and Later buttons, and labels appear without typing.",
  ],
  notes: [
    "The canvas is a ring buffer: each step paints one new column into an offscreen canvas and presents it in two copies, so old columns are never redrawn. Labels and boxes are DOM and travel with their event.",
    "Loudness becomes four square dot sizes with 4x4 ordered dithering over a faint checker.",
    "source=\"simulate\" draws four wavy tones and evenly spaced knocks inside every alert event, and repeats them. source={{ data }} loops your own columns of 0 to 1 loudness.",
    "The component never asks for the microphone. It only reads a MediaStream or audio element you pass in, and closes what it opened.",
    "Pressing an alert plays the matching stretch of an audio element, or short synthetic knocks in simulate mode. Data and microphone sources only pulse the box.",
    "The loop stops offscreen, in hidden tabs, while paused and while you hover.",
  ],
};

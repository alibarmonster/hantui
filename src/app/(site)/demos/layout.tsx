import "../../full.css";

/** These pages are made of library components from the first line, so every class loads up front. */
export default function FullStylesLayout({ children }: { children: React.ReactNode }) {
  return children;
}

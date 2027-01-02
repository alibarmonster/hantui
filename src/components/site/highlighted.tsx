import { splitMatches } from "@/lib/search";

/** A label with the searched part marked. */
export function Highlighted({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return text;
  return splitMatches(text, query).map((part, i) => (part.match ? <mark key={i}>{part.text}</mark> : part.text));
}

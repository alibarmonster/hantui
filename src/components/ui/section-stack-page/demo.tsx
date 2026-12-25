import { SectionStack, SectionStackPage, StackSection } from "@/components/ui/section-stack-page/section-stack-page";

export function Default() {
  return <SectionStackPage />;
}

const SHEETS = [
  { id: "shell-monday", color: "#ffd23f", ink: "#0f1c3f", title: "Monday.", line: "The pile arrives. You look at it. It looks back." },
  { id: "shell-wednesday", color: "#5533c9", ink: "#fff8ea", title: "Wednesday.", line: "You move the pile from the table to a chair. Progress." },
  { id: "shell-friday", color: "#5fdb9f", ink: "#0f1c3f", title: "Friday.", line: "Someone needs the chair. The pile gets a drawer of its own." },
];

/** The shell on its own, with sheets of your own inside. */
export function ShellOnly() {
  return (
    <SectionStack>
      {SHEETS.map((sheet) => (
        <StackSection key={sheet.id} color={sheet.color} ink={sheet.ink} labelledBy={sheet.id} sticky>
          <div className="px-5 py-20 @[640px]:px-12">
            <h2 id={sheet.id} className="text-[14cqw] leading-none font-black tracking-[-0.045em] @[640px]:text-[9cqw]">
              {sheet.title}
            </h2>
            <p className="mt-4 max-w-72 text-lg font-semibold">{sheet.line}</p>
          </div>
        </StackSection>
      ))}
    </SectionStack>
  );
}

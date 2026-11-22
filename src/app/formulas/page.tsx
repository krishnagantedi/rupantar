import { ScreenHeader } from "@/components/ui";
import { FormulaLibrary } from "@/components/formulas/FormulaLibrary";

export const metadata = { title: "Formulas · Rupantar" };

export default function Formulas() {
  return (
    <main className="pb-16 pt-4">
      <ScreenHeader title="Formulas" />
      <p className="mt-1 text-[14px] leading-relaxed text-ink-soft">
        A formula is a saved set of edits: framing, cut pauses, captions, pictures, dubbing and more. Apply one to a single Short, or to your whole week in one go.
      </p>
      <div className="mt-5">
        <FormulaLibrary />
      </div>
    </main>
  );
}

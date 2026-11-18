import { getSummary } from "@/lib/data";
import { PlanView } from "./PlanView";

export default async function Plan() {
  return <PlanView summary={await getSummary()} />;
}

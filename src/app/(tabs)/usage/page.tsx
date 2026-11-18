import { getSummary } from "@/lib/data";
import { UsageView } from "./UsageView";

export default async function Usage() {
  return <UsageView summary={await getSummary()} />;
}

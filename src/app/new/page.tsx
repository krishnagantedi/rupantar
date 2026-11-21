import { getSummary } from "@/lib/data";
import { NewView } from "./NewView";

export default async function NewVideo() {
  return <NewView summary={await getSummary()} />;
}

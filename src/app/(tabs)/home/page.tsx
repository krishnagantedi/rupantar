import { getProjects, getSummary } from "@/lib/data";
import { HomeView } from "./HomeView";

export default async function Home() {
  const [summary, projects] = await Promise.all([getSummary(), getProjects()]);
  return <HomeView summary={summary} latest={projects[0] ?? null} />;
}

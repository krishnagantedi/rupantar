import { getProjects, getSummary } from "@/lib/data";
import { ProjectsView } from "./ProjectsView";

export default async function Projects() {
  const [projects, summary] = await Promise.all([getProjects(), getSummary()]);
  return <ProjectsView projects={projects} summary={summary} />;
}

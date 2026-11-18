import { getProjects } from "@/lib/data";
import { ProjectsView } from "./ProjectsView";

export default async function Projects() {
  return <ProjectsView projects={await getProjects()} />;
}

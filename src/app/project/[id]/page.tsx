import { notFound } from "next/navigation";
import { PROJECTS } from "@/lib/mock";
import { ProjectView } from "./ProjectView";

export function generateStaticParams() {
  return PROJECTS.map((p) => ({ id: p.id }));
}

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = PROJECTS.find((p) => p.id === id);
  if (!project) notFound();
  return <ProjectView project={project} />;
}

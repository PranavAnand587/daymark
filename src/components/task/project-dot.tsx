export function ProjectDot({ color, label }: { color: string; label?: string }) {
  return <span className="project-dot" style={{ backgroundColor: color }} aria-label={label} title={label} />;
}

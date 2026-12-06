export function TagChip({ name, color }: { name: string; color: string }) {
  return <span className="tag-chip" style={{ "--tag-color": color } as React.CSSProperties}>{name}</span>;
}

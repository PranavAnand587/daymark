export function Skeleton({ rows = 5 }: { rows?: number }) {
  return <div className="skeleton-list" aria-label="Loading tasks" role="status">{Array.from({ length: rows }, (_, index) => <span key={index} className="skeleton-row" />)}</div>;
}

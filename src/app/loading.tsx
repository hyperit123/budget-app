export default function Loading() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="loading">
      <div className="h-20 bg-panel border border-border rounded-lg" />
      <div className="h-40 bg-panel border border-border rounded-lg" />
      <div className="h-40 bg-panel border border-border rounded-lg" />
    </div>
  );
}

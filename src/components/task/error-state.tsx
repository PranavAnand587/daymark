import { RotateCcw } from "lucide-react";

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <div className="error-state" role="alert"><p>{message}</p><button className="text-button" onClick={onRetry}><RotateCcw size={14} />Retry</button></div>;
}

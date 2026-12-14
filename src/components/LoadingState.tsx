interface LoadingStateProps {
  message?: string;
}

export function LoadingState({ message = "Loading..." }: LoadingStateProps) {
  return (
    <div role="status" className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center space-y-4">
        <div aria-hidden="true" className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-primary/20 border-t-primary motion-reduce:animate-none" />
        <p className="text-muted-foreground">{message}</p>
      </div>
    </div>
  );
}

export function LoadingSpinner({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center justify-center py-8 ${className}`}>
      <div className="w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
    </div>
  );
}

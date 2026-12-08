import { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: (error: Error, reset: () => void) => ReactNode;
  onError?: (error: Error, info: ErrorInfo) => void;
  resetKeys?: readonly unknown[];
}

interface ErrorBoundaryState {
  error: Error | null;
  reloadingForUpdate: boolean;
}

function isChunkLoadError(error: Error | null): boolean {
  const msg = error?.message || '';
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('Unable to preload CSS') ||
    msg.includes('Loading chunk') ||
    error?.name === 'ChunkLoadError'
  );
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null, reloadingForUpdate: false };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error, reloadingForUpdate: isChunkLoadError(error) };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(
      '[ErrorBoundary] caught render error:',
      error,
      info.componentStack,
    );
    if (isChunkLoadError(error) && typeof window !== 'undefined') {
      try {
        const key = 'fandot.chunk_reload_at';
        const last = Number(sessionStorage.getItem(key) || '0');
        if (Date.now() - last > 10_000) {
          sessionStorage.setItem(key, String(Date.now()));
          window.location.reload();
          return;
        }
      } catch {
        window.location.reload();
        return;
      }
      this.setState({ reloadingForUpdate: false });
    }
    this.props.onError?.(error, info);
  }

  componentDidUpdate(previousProps: ErrorBoundaryProps) {
    if (
      this.state.error &&
      resetKeysChanged(previousProps.resetKeys, this.props.resetKeys)
    ) {
      this.reset();
    }
  }

  reset = () => this.setState({ error: null, reloadingForUpdate: false });

  render() {
    const { error, reloadingForUpdate } = this.state;
    if (!error) return this.props.children;
    if (reloadingForUpdate) {
      return (
        <div
          role="status"
          className="my-6 flex items-center justify-center text-sm text-muted-foreground"
        >
          页面已更新，正在为你重新加载…
        </div>
      );
    }
    if (this.props.fallback) return this.props.fallback(error, this.reset);
    return (
      <div
        role="alert"
        className="my-3 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-4 text-sm text-destructive"
      >
        <p className="font-medium">这部分内容暂时无法显示</p>
        <p className="mt-1 break-words text-xs leading-5 opacity-80">
          {error.message || '发生了未知的页面渲染错误。'}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={this.reset}
            className="rounded-md border border-destructive/30 bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
          >
            重试渲染
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-md border border-destructive/30 bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
          >
            刷新页面
          </button>
        </div>
      </div>
    );
  }
}

function resetKeysChanged(
  previous: readonly unknown[] | undefined,
  current: readonly unknown[] | undefined,
): boolean {
  if (!previous || !current) return previous !== current;
  return (
    previous.length !== current.length ||
    previous.some((value, index) => !Object.is(value, current[index]))
  );
}

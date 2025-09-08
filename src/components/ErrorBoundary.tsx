import { Component, ReactNode } from "react";

type Props = { children: ReactNode };
type State = { hasError: boolean; error?: Error };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: unknown) {
    console.error("App ErrorBoundary caught: ", error, info);
  }

  reset = () => this.setState({ hasError: false, error: undefined });

  render() {
    if (this.state.hasError) {
      return (
        <main className="container py-10">
          <div className="max-w-xl mx-auto p-6 border rounded-md bg-card">
            <h1 className="text-2xl font-heading mb-2">Something went wrong</h1>
            <p className="text-sm text-muted-foreground mb-4">
              An unexpected error occurred. You can try again, or return to the home page.
            </p>
            <div className="flex gap-2">
              <a href="/" className="inline-flex items-center px-4 py-2 rounded-md border">Home</a>
              <button onClick={this.reset} className="inline-flex items-center px-4 py-2 rounded-md border">
                Try again
              </button>
            </div>
            {this.state.error && (
              <details className="mt-4 whitespace-pre-wrap text-xs opacity-75">
                {String(this.state.error.stack || this.state.error.message)}
              </details>
            )}
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;

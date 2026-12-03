import { Component, type ErrorInfo, type ReactNode } from 'react';

import { reportError } from '../utils/reportError';
import ErrorView from './ErrorView';

type State = { hasError: boolean };

// Root safety net: a render-time crash anywhere below would otherwise leave a blank/dead screen.
// Must be a class — React has no hook equivalent for getDerivedStateFromError/componentDidCatch.
// The fallback deliberately uses no hooks or context (SessionProvider, Apollo, navigation):
// those are exactly what may have crashed. ErrorView is plain RN + an icon, so it is safe.
export default class ErrorBoundary extends Component<
  { children: ReactNode },
  State
> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // The first component-stack line names where it blew up, which the JS stack often doesn't.
    const where = (info.componentStack ?? '').trim().split('\n')[0]?.trim();
    reportError(error, `render ${where ?? 'unknown'}`);
  }

  // Clearing the flag unmounts the fallback and mounts the children fresh, providers included,
  // so the app restarts from its initial route with clean session/Apollo state.
  private reset = () => this.setState({ hasError: false });

  render() {
    if (this.state.hasError) {
      return (
        <ErrorView
          message="Something went wrong. Please try again."
          onRetry={this.reset}
          fullScreen
        />
      );
    }
    return this.props.children;
  }
}

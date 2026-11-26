import { reportError } from './reportError';

let installed = false;

// Catches uncaught JS errors outside rendering (timers, event handlers, unhandled async code),
// which the ErrorBoundary cannot see. Chains to the previous handler so React Native's default
// behaviour (red box in dev, native crash on fatal in release) is preserved.
export function installGlobalErrorHandler(): void {
  if (installed) return;
  installed = true;

  const previous = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((error, isFatal) => {
    reportError(error, isFatal ? 'global fatal' : 'global');
    previous(error, isFatal);
  });
}

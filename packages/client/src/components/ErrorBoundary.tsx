import { Component, type ReactNode } from 'react';
import { reportError } from '@/lib/monitoring/errorReports';

/** Draws `screen` in place of an app that broke while drawing itself: React takes a broken
 *  tree off the page whole, and what is left is a blank one. The error is reported: the
 *  browser never hears of one that was caught. */
export class ErrorBoundary extends Component<
  { screen: (error: unknown) => ReactNode; children: ReactNode },
  { broken: { error: unknown } | null }
> {
  override state: { broken: { error: unknown } | null } = { broken: null };

  static getDerivedStateFromError(error: unknown) {
    return { broken: { error } };
  }

  override componentDidCatch(error: unknown) {
    reportError(error);
  }

  override render() {
    const { broken } = this.state;
    return broken ? this.props.screen(broken.error) : this.props.children;
  }
}

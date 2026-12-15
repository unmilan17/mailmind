/** If a screen crashes, show a way out instead of a blank window. */
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from './Button';
import { Page, Stack, Text } from './layout';

interface Props {
  children: ReactNode;
  /** Runs before reloading, e.g. to drop saved data that may have caused the crash. */
  onReset?: () => void;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('MailMind screen crashed:', error, info.componentStack);
  }

  private reload = () => {
    this.props.onReset?.();
    location.reload();
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Page>
        <Stack top={6} gap={4}>
          <Text kind="strong">Something went wrong showing this screen.</Text>
          <Text kind="muted">Reloading clears the saved copy and fetches fresh data. Your connection is kept.</Text>
          <Button variant="primary" onClick={this.reload}>
            Reload
          </Button>
        </Stack>
      </Page>
    );
  }
}

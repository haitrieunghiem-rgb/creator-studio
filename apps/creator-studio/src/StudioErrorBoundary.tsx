import React from 'react';

type Props = {
  children: React.ReactNode;
  onRetry: () => void;
};

type State = { error: Error | null };

export class StudioErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[CreatorStudio] Studio V3 crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="studio-host-state error-state" role="alert">
        <strong>Studio editor gặp lỗi</strong>
        <span>{this.state.error.message}</span>
        <button type="button" onClick={this.props.onRetry}>Thử mở lại timeline</button>
      </div>
    );
  }
}

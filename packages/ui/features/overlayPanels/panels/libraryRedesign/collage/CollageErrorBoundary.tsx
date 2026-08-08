import React from 'react';

/** Bắt lỗi render Konva/inspector để KHÔNG đen cả màn — hiện lỗi đọc được. */
export class CollageErrorBoundary extends React.Component<
  { children: React.ReactNode; errorTitle: string; retryLabel: string; onReset?: () => void },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // eslint-disable-next-line no-console
    console.error('[collage] render error:', error, info?.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="collage-error">
          <b>{this.props.errorTitle}</b>
          <pre>{this.state.error.message}</pre>
          <button
            type="button"
            className="collage-bigbtn ghost"
            onClick={() => { this.setState({ error: null }); this.props.onReset?.(); }}
          >
            {this.props.retryLabel}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

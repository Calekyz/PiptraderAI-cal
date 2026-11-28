import React from 'react';

interface State { hasError: boolean; }

export class MusicErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: any, info: any) {
    console.error('[MusicPlayer] CRASHED:', error, info);
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

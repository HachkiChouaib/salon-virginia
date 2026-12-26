import { Component, type ReactNode } from "react";

/** Si la 3D ne se télécharge pas ou plante, le reste de la page doit continuer à vivre. */
export class CanvasBoundary extends Component<{
  onError: () => void;
  children: ReactNode;
}> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

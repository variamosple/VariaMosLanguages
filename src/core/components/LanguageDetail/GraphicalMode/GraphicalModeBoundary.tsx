import { Component, ReactNode } from "react";

type GraphicalModeBoundaryProps = {
  onError: (error: Error) => void;
  children: ReactNode;
};

/** Keeps the page alive when a form cannot show a value of the language. */
export default class GraphicalModeBoundary extends Component<
  GraphicalModeBoundaryProps,
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    this.props.onError(error);
  }

  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

import { Component, type ReactNode } from "react";

type Props = {
  /** What stands in place of a screen that crashed. */
  instead: ReactNode;
  children: ReactNode;
};

/**
 * Keeps a crash to its own screen, so the sidebar still works. Without it, Next shows a
 * page whose buttons can lead out of the demo. A `key` of the screen's own gives each
 * screen a new one.
 */
export class CrashCatcher extends Component<Props, { crashed: boolean }> {
  state = { crashed: false };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  render(): ReactNode {
    return this.state.crashed ? this.props.instead : this.props.children;
  }
}

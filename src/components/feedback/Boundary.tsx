"use client";
import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

/** Keeps a crash inside one part of a page. The control bar is outside of it: a broken picture must not take Stop away. */
export class Boundary extends Component<{ children: ReactNode; className?: string; /** Decoration: leaves nothing behind when it fails. */ quiet?: boolean }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    console.error(error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    if (this.props.quiet) return null;
    return (
      <div role="alert" className={`flex h-full flex-col items-center justify-center gap-4 p-8 text-center ${this.props.className ?? ""}`}>
        <p className="text-lg font-bold">This part of the page could not be shown.</p>
        <p className="max-w-sm">The robot is not affected, and Start, Pause and Stop below still work.</p>
        <Button variant="outline" className="text-foreground" onClick={() => this.setState({ failed: false })}>Try again</Button>
      </div>
    );
  }
}

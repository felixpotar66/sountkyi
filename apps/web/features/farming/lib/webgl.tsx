"use client";

import { Component, type ReactNode } from "react";

/** Cheap WebGL capability probe. Guarded so it is safe to call during SSR. */
export function supportsWebGL(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export interface SceneBoundaryProps {
  children: ReactNode;
  fallback: ReactNode;
  resetKey?: string | number;
}

interface SceneBoundaryState {
  failed: boolean;
}

/**
 * Error boundary for the WebGL scene. Changing `resetKey` clears the failed
 * state so a retry can mount a fresh renderer without remounting the page.
 */
export class SceneBoundary extends Component<SceneBoundaryProps, SceneBoundaryState> {
  override state: SceneBoundaryState = { failed: false };

  static getDerivedStateFromError(): SceneBoundaryState {
    return { failed: true };
  }

  override componentDidUpdate(prevProps: SceneBoundaryProps): void {
    if (this.state.failed && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ failed: false });
    }
  }

  override render(): ReactNode {
    if (this.state.failed) return this.props.fallback;
    return this.props.children;
  }
}

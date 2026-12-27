import { Component, type ReactNode } from "react";
import { appWindow, placeTab } from "../bridge";

/** If the interface crashes, offers a way on instead of an empty window. Works without preferences. */
export class Rescue extends Component<{ readonly children: ReactNode }, { readonly crashed: boolean }> {
  state = { crashed: false };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("the interface crashed", error);
    placeTab(null).catch((reason: unknown) => console.error("could not hide the web tabs", reason));
  }

  render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <main style={{ gridArea: "1 / 1 / -1 / -1" }}>
        <div className="blank" role="alert" data-tauri-drag-region>
          <h2>Lamma ran into a problem</h2>
          <p>Your chats and logins are not affected.</p>
          <button type="button" className="primary" onClick={() => location.reload()}>
            Restart the interface
          </button>
          <button type="button" className="link" onClick={() => void appWindow.close()}>
            Close
          </button>
        </div>
      </main>
    );
  }
}

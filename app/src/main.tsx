import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { Pet } from "./Pet";
import { Rescue } from "./ui/Rescue";
import "./styles.css";

const root = document.getElementById("window");
if (!root) throw new Error("index.html has no #window");
// The same page also fills Mar3y's own see-through window.
const isPet = new URLSearchParams(location.search).has("mar3y");
document.documentElement.toggleAttribute("data-pet", isPet);
createRoot(root).render(
  <StrictMode>
    <Rescue>
      {isPet ? <Pet /> : <App />}
    </Rescue>
  </StrictMode>,
);

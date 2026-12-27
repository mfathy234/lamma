import { useEffect, useState } from "react";
import { Mar3y, type Mood } from "../companion";
import { useUi } from "./context";

function useWindowHeight(): number {
  const [height, setHeight] = useState(window.innerHeight);
  useEffect(() => {
    const change = () => setHeight(window.innerHeight);
    window.addEventListener("resize", change);
    return () => window.removeEventListener("resize", change);
  }, []);
  return height;
}

/** The big one, on Home. Elsewhere he sits in the dock. */
export function Mar3ySpot({ mood }: { readonly mood: Mood }) {
  const { prefs } = useUi();
  const height = useWindowHeight();
  if (!prefs.mar3y || prefs.mar3yPlace !== "window") return null;
  const size = Math.round(Math.min(140, Math.max(92, height * 0.17)));
  return (
    <div className="companion">
      <Mar3y mood={mood} size={size} language={prefs.language} />
    </div>
  );
}

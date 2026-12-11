import { useEffect, useState } from "react";
import { playerLive, useExploration } from "../../features/exploration/explorationStore";

/** Physical feedback from the collision controller, including the automatic crouch in low passages. */
export function PyramidWalkReadout() {
  const active = useExploration((s) => s.mode === "explore" && s.panel === "none");
  const [reading, setReading] = useState("");
  useEffect(() => {
    if (!active) return;
    const update = () => {
      const h = Math.round(playerLive.y);
      const elevation = h === 0 ? "At base level" : `${Math.abs(h)} m ${h < 0 ? "below" : "above"} base`;
      setReading(playerLive.bodyHeight < 1.38 ? `Crouching · ${elevation}` : elevation);
    };
    update();
    const timer = window.setInterval(update, 250);
    return () => clearInterval(timer);
  }, [active]);
  return active ? <p className="pointer-events-none absolute left-2 top-[4.8rem] z-10 rounded-full bg-stone-950/85 px-3 py-1 text-xs text-amber-100">{reading}</p> : null;
}

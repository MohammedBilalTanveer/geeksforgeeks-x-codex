import { ArrowUpRight, MapPinned, X } from "lucide-react";
import { useRef } from "react";
import { Link } from "react-router-dom";
import { lockControl, useExploration } from "../../features/exploration/explorationStore";
import "./egyptPlaces.css";

const EGYPT_PLACES = [
  { id: "giza", name: "Giza Plateau", detail: "Pyramids and the Sphinx" },
  { id: "interior", name: "Great Pyramid", detail: "Passages and chambers" },
  { id: "karnak", name: "Karnak Hypostyle Hall", detail: "Papyrus columns at Luxor" },
  { id: "aswan", name: "Aswan Obelisk Quarry", detail: "The unfinished monolith" },
  { id: "nile", name: "Nile Valley", detail: "Village, fields and flood seasons" },
] as const;

export function EgyptPlaces({ current }: { current: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const resumeWorld = useRef<string | null>(null);
  const open = () => {
    const state = useExploration.getState();
    resumeWorld.current = state.mode === "explore" ? state.worldId : null;
    lockControl.release();
    if (useExploration.getState().mode === "explore") useExploration.getState().setMode("pause");
    dialog.current?.showModal();
  };
  return <>
    <button className="egypt-places-toggle" onClick={open} aria-haspopup="dialog"><MapPinned size={16} aria-hidden />Places</button>
    <dialog className="egypt-places" ref={dialog} onClose={() => {
      const state = useExploration.getState();
      if (resumeWorld.current && state.worldId === resumeWorld.current && state.mode === "pause") state.setMode("explore");
      resumeWorld.current = null;
    }} aria-labelledby="egypt-places-title" onClick={(e) => {
      if (e.target === dialog.current) dialog.current.close();
    }}>
      <div className="egypt-places-body">
        <header><div><p>Ancient Egypt</p><h2 id="egypt-places-title">Choose a place</h2></div>
          <button aria-label="Close places" onClick={() => dialog.current?.close()}><X size={21} /></button></header>
        <div className="egypt-place-grid">
          {EGYPT_PLACES.map((p) => <Link key={p.id} to={`?place=${p.id}`} aria-current={p.id === current ? "location" : undefined}
            onClick={(event) => {
              if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
              if (p.id !== current) resumeWorld.current = null;
              dialog.current?.close();
            }}>
            <img src={`/assets/egypt/${p.id}.webp`} alt="" />
            <div><strong>{p.name}</strong><small>{p.detail}</small></div>
            <ArrowUpRight aria-hidden size={16} />
          </Link>)}
        </div>
      </div>
    </dialog>
  </>;
}

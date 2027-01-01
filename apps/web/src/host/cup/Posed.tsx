/** People in a place on a tree: in 3D a picture of them in a pose, three of them as a squad (three/photos.ts); until it is there, and on flat screens, their flat figures. */
import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Codes, hash } from "../../ui/Avatar";
import { can3D } from "../live/Live";
import type { Shot } from "../../three/photos";
import s from "./cup.module.css";

let lab: typeof import("../../three/photos") | undefined;
const load = async () => (lab ??= await import("../../three/photos"));
/** `room` makes the draw of the squad: the same for a team all evening, another one next time */
const shotOf = (ids: readonly string[], codes: ReadonlyMap<string, string>, room: string): Shot => {
  const people = ids.slice(0, 3).map((id) => ({ id, code: codes.get(id) ?? "00000000" }));
  return { people, pick: hash(`${room}:${ids.join()}`), key: `${room}:${people.map((p) => `${p.id}=${p.code}`).join()}` };
};
/** pictures taken before the tree is there; people who still change are left for a moment */
export function usePhotos(groups: readonly (readonly string[])[], room: string) {
  const codes = useContext(Codes), list = groups.filter((g) => g.length).map((g) => shotOf(g, codes, room)), key = list.map((x) => x.key).join("|");
  useEffect(() => {
    if (!key || !can3D()) return;
    const id = setTimeout(() => void load().then((m) => list.forEach((x) => void m.photo(x)), () => { /* offline: the flat figures stay */ }), 1500);
    return () => clearTimeout(id);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}
export function Posed({ ids, room, children }: { ids: readonly string[]; room: string; children: ReactNode }) {
  const shot = shotOf(ids, useContext(Codes), room), el = useRef<HTMLCanvasElement>(null), [ok, setOk] = useState(() => !!lab?.taken(shot.key));
  useLayoutEffect(() => {
    if (!ids.length || !can3D()) return;
    let live = true;
    const show = (c: HTMLCanvasElement) => { const g = live && el.current?.getContext("2d"); if (!g) return; g.clearRect(0, 0, c.width, c.height); g.drawImage(c, 0, 0); setOk(true); };
    const have = lab?.taken(shot.key);
    if (have) show(have); else void load().then((m) => m.photo(shot)).then(show, () => { /* the flat figures stay */ });
    return () => { live = false; };
  }, [shot.key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>{!ok && children}<canvas ref={el} className={s.posed} width={384} height={384} hidden={!ok} data-posed={ok || undefined} aria-hidden="true" /></>;
}

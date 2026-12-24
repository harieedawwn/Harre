/** "Sảnh lớp" as a class tool: the hall by itself, and from there on to any mode with the same people. */
import type { HallHostView } from "@harre/core";
import { t } from "../../text/t";
import { Invite, Lobby, Scene } from "../Screens";
import { Ctl, Sec } from "../shell/Shell";
import { Stage } from "../../ui/base";
import hs from "../host.module.css";

export default function Hall({ v, cmd, onNew, onNext }: { v: HallHostView; cmd: (c: object) => void; onNew: () => void; onNext: () => void }) {
  if (v.phase === "ended") return <><Scene /><Stage fluid bg={false}><div className={hs.lobby}><h1 className={hs.h2}>{t("podium.phoneEnded")}</h1></div></Stage><Ctl primary={{ label: t("end.close"), onClick: onNew }} /></>;
  return (
    <>
      <Lobby v={{ ...v, players: v.players.map((p) => ({ ...p, score: 0 })) }} title={t("mode.hall.name")} cmd={cmd} />
      <Ctl primary={{ label: t("hall.next"), onClick: onNext }}><Invite code={v.code} /><Sec onClick={() => { cmd({ t: "end" }); onNew(); }}>{t("end.close")}</Sec></Ctl>
    </>
  );
}

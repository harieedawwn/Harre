import type { CupPlayerView } from "@harre/core";
import { t } from "../../text/t";

/** the name of a round by how far it is from the final; null = a tournament of one round */
export function roundName(r: CupPlayerView["round"]): string {
  if (!r) return t("cup.only");
  const left = r.of - r.n;
  return r.n === 0 ? t("cup.third") : left === 0 ? t("cup.final") : left === 1 ? t("cup.semi") : left === 2 ? t("cup.quarter") : t("cup.round", { n: r.n });
}

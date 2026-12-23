/** What a drawing of the race needs, without saying how it looks: Track.tsx draws lanes, P16 in 3D. */
import type { RaceHostView, Runner } from "@harre/core";

export interface TrackState { runners: Runner[]; crowd: RaceHostView["crowd"]; key: string }
export const trackState = (v: RaceHostView): TrackState => ({ runners: v.runners, crowd: v.crowd, key: String(v.qi) });

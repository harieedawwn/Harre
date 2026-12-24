/** Movement maths shared with the server: one implementation, tested in packages/core. Taken file by file: the package's index brings zod along, and phones load this too. */
export { heightAt, clearance, PICKER_MAPS, type MapId, type PickerMap, type P2, type Spot } from "@harre/core/modes/picker/maps.js";
export { headingTo, planLeg, route, sampleLeg, wrapPi, type Leg, type Pose } from "@harre/core/modes/picker/nav.js";

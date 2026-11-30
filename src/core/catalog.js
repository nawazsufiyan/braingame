// The gym's equipment list: six trainable "brain muscles" and the stations that work them.

import flashGrid from '../exercises/flash-grid.js';
import echo from '../exercises/echo.js';
import tracker from '../exercises/tracker.js';
import colorClash from '../exercises/color-clash.js';
import quickDraw from '../exercises/quick-draw.js';
import targetRush from '../exercises/target-rush.js';
import mirrorSpin from '../exercises/mirror-spin.js';
import pathTrace from '../exercises/path-trace.js';
import ruleSwitch from '../exercises/rule-switch.js';
import matrix from '../exercises/matrix.js';
import beatKeeper from '../exercises/beat-keeper.js';
import splitHands from '../exercises/split-hands.js';

export const ZONES = {
  memory: {
    id: 'memory', name: 'Memory', muscle: 'Working memory', color: '#A996FF',
    blurb: 'Hold and rebuild information that is no longer in front of you.',
  },
  focus: {
    id: 'focus', name: 'Focus', muscle: 'Attention control', color: '#6FC3FF',
    blurb: 'Stay locked on what matters and shut out what does not.',
  },
  speed: {
    id: 'speed', name: 'Speed', muscle: 'Reaction & processing', color: '#FF7A59',
    blurb: 'See it, decide, act. Shave milliseconds without losing control.',
  },
  spatial: {
    id: 'spatial', name: 'Spatial', muscle: 'Visual-spatial reasoning', color: '#4FD1A1',
    blurb: 'Rotate, map and navigate shapes and routes in your head.',
  },
  flex: {
    id: 'flex', name: 'Flex', muscle: 'Logic & mental agility', color: '#D2E36A',
    blurb: 'Spot the rule, then drop it the moment the rule changes.',
  },
  coord: {
    id: 'coord', name: 'Coordination', muscle: 'Rhythm & motor timing', color: '#FF85AE',
    blurb: 'Keep time and run both hands independently.',
  },
};
export const ZONE_IDS = Object.keys(ZONES);

export const EX_LIST = [
  flashGrid, echo, tracker, colorClash, quickDraw, targetRush,
  mirrorSpin, pathTrace, ruleSwitch, matrix, beatKeeper, splitHands,
];
export const EXERCISES = Object.fromEntries(EX_LIST.map((e) => [e.id, e]));
export const byZone = (zoneId) => EX_LIST.filter((e) => e.zone === zoneId);

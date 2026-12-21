// Schedule shared lanes on the existing 30 Hz physics grid. Epoch
// milliseconds cannot be truncated with bitwise operations. Derive each
// stamp from the tick so every third one lands on an exact reaction time.
export function pairedSteps(clock,now,paired,restart){
  const tick=paired?Math.floor(now*3/100):-1;
  const elapsed=tick-clock.tick;
  // Never run an unbounded backlog after a stalled frame or resume.
  // Restart from the current timetable on a jump or an empty cold load.
  clock.first=paired && !restart && clock.tick>=0 && elapsed>=0 && elapsed<=3 ?
    clock.tick+1 : tick;
  clock.tick=tick;
  clock.remainder=paired?Math.max(0,now-tick*100/3)*.001:0;
}

// The mesh and its occupants move on every render frame. Never project
// through a known stop, or move an abandoned vehicle away from the driver.
export function laneDrawTravel(v,speed,seconds){
  if(!seconds || !v.inLane || v.grinder || v.stranded || v.driverOut || v.down || speed<=0)return 0;
  return Math.min(Math.max(0,v.parkingGap??Infinity),speed*seconds);
}

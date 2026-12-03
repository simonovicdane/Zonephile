/**
 * The one way to change a live AudioParam: an exponential approach with time
 * constant tauS (setTargetAtTime). `immediate` jumps via setValueAtTime, for
 * initial setup only.
 */
export function smoothParam(
  ctx: BaseAudioContext,
  param: AudioParam,
  value: number,
  tauS: number,
  immediate = false,
): void {
  const t = ctx.currentTime;
  param.cancelScheduledValues(t);
  if (immediate) param.setValueAtTime(value, t);
  else param.setTargetAtTime(value, t, tauS);
}

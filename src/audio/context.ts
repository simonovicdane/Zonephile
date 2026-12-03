/**
 * The single AudioContext for the app. Browsers only let audio start after a
 * user gesture, so this is created lazily from the "Start audio" button.
 */
let ctx: AudioContext | null = null;

export async function startAudio(): Promise<AudioContext> {
  if (!ctx) ctx = new AudioContext({ latencyHint: 'interactive' });
  if (ctx.state !== 'running') await ctx.resume();
  return ctx;
}

export function getAudioContext(): AudioContext | null {
  return ctx;
}

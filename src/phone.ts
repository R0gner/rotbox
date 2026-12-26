/** What phones and tablets need around the game: the whole screen, the share sheet, and a keyboard that goes away again. */
import { isShown } from './focus';
import { isHandheld } from './touch';

/** Started from the home screen of an iPhone: it fills the screen already and has no fullscreen of its own */
export const isApp = () => !document.documentElement.requestFullscreen && ((navigator as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches);
export const canShare = () => typeof navigator.share === 'function';

/** Phones, not tablets or computers with a touch screen: there the bar of the browser takes a fifth of the height */
export const isPhone = () => isHandheld() && Math.min(screen.width, screen.height) < 600;
/** The whole screen could be used, but the bar of the browser is there. An installed app has none. */
export const couldFill = () => !!document.documentElement.requestFullscreen && !document.fullscreenElement && !matchMedia('(display-mode: fullscreen)').matches;

/** Fullscreen, lying on its side where the browser can do that. False if there is no fullscreen, as on iPhones. */
export async function fillScreen(): Promise<boolean> {
  try {
    if (!document.documentElement.requestFullscreen) return false;
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  } catch {
    return false;
  }
  const turning = screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> };
  await turning.lock?.('landscape').catch(() => {}); // tablets and computers may refuse
  return true;
}

/** run: gets what a finger has just touched */
export function onTouch(run: (target: Element | null) => void): void {
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') run(e.target instanceof Element ? e.target : null); }, { capture: true, passive: true });
}
/** A tap somewhere else ends the typing. iPhones keep the keyboard open otherwise. */
export function noKeyboardLeft(target: Element | null): void {
  const { activeElement } = document;
  if (activeElement instanceof HTMLInputElement && isShown(activeElement) && !target?.closest('input, label')) activeElement.blur();
}

/** The left arrow of a value was tapped, see choice() in markup.ts. Anywhere else on the button it goes on. */
export function stepsBack(e: Event): boolean {
  const r = (e.target as Element).closest('button')?.querySelector('.choice')?.getBoundingClientRect(), x = (e as MouseEvent).clientX;
  return !!r && x > r.left - 24 && x < r.left + Math.min(44, r.width / 3);
}

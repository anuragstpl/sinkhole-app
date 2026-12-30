// Hooks for the emulator smoke test and store screenshots.
import { core } from "./kit/core";
import { go, wait } from "./kit/ui";
import { roundScreen, titleScreen, upgradesScreen } from "./screens";

type W = Window & Record<string, any>;
async function until(f: () => boolean, ms = 15000) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (f()) return true;
    await wait(100);
  }
  return false;
}
const text = () => (document.querySelector("#app .screen") as HTMLElement | null)?.innerText.slice(0, 400) ?? "";

export function installTestHooks(): void {
  const w = window as W;
  w.__g = {
    core,
    text,
    go: { title: () => go(titleScreen()), upgrades: () => go(upgradesScreen()) },
    /** Plays town `n` with the autopilot; stops after `secs` if > 0, else plays to the end. */
    async auto(n = 1, secs = 0) {
      go(roundScreen(n));
      if (!(await until(() => !!w.__round?.world))) return "no round";
      w.__round.start();
      w.__round.world.autopilot = true;
      if (secs > 0) {
        await wait(secs * 1000);
        const wd = w.__round.world;
        return JSON.stringify({ size: wd.size + 1, pct: Math.round(wd.pct() * 100), eaten: wd.eaten.length });
      }
      if (!(await until(() => !!document.querySelector("#btn-next"), 200000))) return "no result: " + text();
      await wait(600);
      return text();
    },
  };
}

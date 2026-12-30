// Screens: the title (a hole roaming a town on its own), the round, the results, upgrades
// and settings.
import { afterRound } from "./kit/adplan";
import { core } from "./kit/core";
import { icon } from "./kit/icons";
import { keepAwake, rewardedReady, showRewarded } from "./kit/native";
import { askIfDue, noteGoodMoment } from "./kit/review";
import { settingsScreen } from "./kit/settings";
import { sfx, vibrate } from "./kit/sound";
import { go, h, toast, wait, type Screen } from "./kit/ui";
import { Loop } from "./kit/loop";
import { World, type Obj, type Town } from "./world";

const S = (d: string, size = 22) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ic = {
  star: `<svg width="40" height="40" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.5L12 17.2 6.1 20.4l1.3-6.5L2.5 9.3l6.6-.8z" fill="currentColor" stroke="#7a4b12" stroke-width="1.2" stroke-linejoin="round"/></svg>`,
  coin: `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#FFC531" stroke="#B8860B" stroke-width="1.6"/><path d="M12 7v10M9.5 9.5h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4" stroke="#8a5a00" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>`,
  up: S('<path d="M12 19V5M5 12l7-7 7 7"/>', 20),
  hole: S('<ellipse cx="12" cy="13" rx="9" ry="5"/><path d="M5 11c2-3 12-3 14 0"/>', 20),
};

const PRIVACY = "https://anuragstpl.github.io/sinkhole/privacy/";

interface UpgradeInfo {
  what: "size" | "speed" | "time";
  have: number;
  max: number;
  price: number | null;
}
interface State {
  level: number;
  stars: number;
  starsByLevel: number[];
  coins: number;
  upgrades: UpgradeInfo[];
  swallowed: number;
  canDouble: boolean;
}

function webglOk(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

const coinRow = (n: number) => h("span", { class: "coins" }, h("span", { html: ic.coin }), h("b", { id: "coin-n" }, String(n)));

// ---- title --------------------------------------------------------------------------------

export function titleScreen(): Screen {
  let world: World | null = null;
  let loop: Loop | null = null;
  return {
    banner: true,
    render() {
      return h("div", { class: "screen title" },
        h("div", { class: "title-stage" }, h("canvas", { id: "demo" })),
        h("div", { class: "title-top" }, h("div", { id: "coins-top" }), h("div", { class: "grow" }), h("button", { class: "icon-btn glass", "aria-label": "Settings", html: icon.gear, onclick: () => go(settings()) })),
        h("div", { class: "spacer" }),
        h("div", { class: "title-card" },
          h("div", { class: "logo" }, h("span", { class: "l1" }, "Sinkhole"), h("span", { class: "l2" }, "City")),
          h("p", { class: "tag" }, "Swallow the town before the clock runs out."),
          h("div", { class: "col", id: "title-buttons" }),
        ),
      );
    },
    async mounted(root) {
      const st = await core<State>("state");
      root.querySelector("#coins-top")!.append(coinRow(st.coins));
      root.querySelector("#title-buttons")!.append(
        h("button", { class: "btn primary wide big", id: "btn-play", onclick: () => go(roundScreen(st.level)) }, h("span", { html: icon.play }), ` Play · Town ${st.level}`),
        h("div", { class: "row" },
          h("button", { class: "btn wide", id: "btn-upgrades", onclick: () => go(upgradesScreen()) }, h("span", { html: ic.up }), " Upgrades"),
          st.level > 1 ? h("button", { class: "btn wide", onclick: () => go(townsScreen(st)) }, h("span", { html: ic.hole }), " Towns") : null,
        ),
        h("div", { class: "row stats" }, h("span", {}, h("b", {}, String(st.stars)), " stars"), h("span", {}, h("b", {}, st.swallowed.toLocaleString()), " things swallowed")),
      );
      if (!webglOk()) return;
      world = new World(root.querySelector<HTMLCanvasElement>("#demo")!, { swallowed() {}, grew() {} });
      world.load(await core<Town>("level", { n: 1 }));
      world.autopilot = true;
      loop = new Loop((dt) => {
        world?.step(dt, true);
        if (world && (world.allGone() || world.time > 70)) void core<Town>("level", { n: 1 }).then((t) => world?.load(t));
      });
      loop.start();
    },
    leave() {
      loop?.stop();
      world?.dispose();
    },
  };
}

function settings(): Screen {
  return settingsScreen({
    about: "Sinkhole City. Steer a hole round a toy town and swallow everything in it before time runs out. Made by AIPATH DIGINEXT.",
    privacy: PRIVACY,
    onReset: async () => void (await core("reset")),
    back: () => go(titleScreen()),
    backIcon: icon.back,
  });
}

function townsScreen(st: State): Screen {
  return {
    banner: true,
    render() {
      const grid = h("div", { class: "levels" });
      for (let n = st.level; n >= 1; n--) {
        const s = st.starsByLevel[n - 1] ?? 0;
        grid.append(h("button", { class: `lvl ${n === st.level ? "now" : ""}`, onclick: () => go(roundScreen(n)) }, h("b", {}, String(n)), h("span", { class: "st" }, "★".repeat(s) + "☆".repeat(n === st.level ? 0 : 3 - s))));
      }
      return h("div", { class: "screen" }, h("div", { class: "row", style: { marginBottom: "12px" } }, h("button", { class: "icon-btn", "aria-label": "Back", html: icon.back, onclick: () => go(titleScreen()) }), h("h2", { class: "grow" }, "Towns")), grid);
    },
    back: () => (go(titleScreen()), true),
  };
}

// ---- upgrades -----------------------------------------------------------------------------

const UP_TEXT = {
  size: { name: "Bigger start", note: "Start each round a size bigger" },
  speed: { name: "Faster hole", note: "Move 8% faster" },
  time: { name: "More time", note: "Five more seconds a round" },
};

export function upgradesScreen(back: () => void = () => go(titleScreen())): Screen {
  let root: HTMLElement;
  const draw = async () => {
    const st = await core<State>("state");
    root.replaceChildren(
      h("div", { class: "row", style: { marginBottom: "14px" } }, h("button", { class: "icon-btn", "aria-label": "Back", html: icon.back, onclick: back }), h("h2", { class: "grow" }, "Upgrades"), coinRow(st.coins)),
      ...st.upgrades.map((u) =>
        h("div", { class: "up-card" },
          h("div", { class: "grow" }, h("b", {}, UP_TEXT[u.what].name), h("small", {}, UP_TEXT[u.what].note), h("div", { class: "pips" }, Array.from({ length: u.max }, (_, i) => h("i", { class: i < u.have ? "on" : "" })))),
          u.price === null
            ? h("span", { class: "maxed" }, "Max")
            : h("button", {
                class: `btn ${st.coins >= u.price ? "primary" : ""}`,
                id: `up-${u.what}`,
                onclick: async () => {
                  try {
                    await core("upgrade", { what: u.what });
                    sfx.coin();
                    void draw();
                  } catch (e) {
                    sfx.bad();
                    toast(String((e as Error).message || e));
                  }
                },
              }, h("span", { html: ic.coin }), ` ${u.price}`),
        ),
      ),
      h("p", { class: "muted", style: { marginTop: "10px", fontSize: "14px" } }, "Coins come from every round: more for what you swallow and for stars."),
    );
  };
  return {
    banner: true,
    render() {
      root = h("div", { class: "screen" });
      return root;
    },
    mounted: () => void draw(),
    back: () => (back(), true),
  };
}

// ---- the round ----------------------------------------------------------------------------

export function roundScreen(n: number): Screen {
  let world: World | null = null;
  let loop: Loop | null = null;
  let town: Town;
  let root: HTMLElement;
  let left = 0;
  let playing = false;
  let ended = false;
  let anchor: { x: number; y: number } | null = null;
  let lastTick = 99;

  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.ceil(s) % 60).padStart(2, "0")}`;
  const pop = (text: string, cls = "") => {
    if (!world) return;
    const p = world.holeOnScreen();
    const el = h("div", { class: `pop ${cls}`, style: { left: `${p.x}px`, top: `${p.y - 30}px` } }, text);
    root.append(el);
    setTimeout(() => el.remove(), 1000);
  };
  const hud = () => {
    if (!world) return;
    const pct = world.pct();
    root.querySelector<HTMLElement>("#bar-fill")!.style.width = `${Math.min(100, pct * 100)}%`;
    root.querySelector("#timer")!.textContent = fmt(Math.max(0, left));
    root.querySelector("#timer")!.classList.toggle("hot", left < 10);
    root.querySelectorAll<HTMLElement>(".goal").forEach((g, i) => g.classList.toggle("on", pct >= town.goals[i]));
    root.querySelector("#size-n")!.textContent = String(world.size + 1);
  };

  async function end(): Promise<void> {
    if (ended || !world) return;
    ended = true;
    playing = false;
    world.steer(0, 0);
    sfx.whistle();
    const r: any = await core("finish", { n, swallowed: world.eaten, left: Math.max(0, left) });
    await wait(900);
    await afterRound();
    if (r.stars === 3) noteGoodMoment(1);
    showResult(r);
  }

  function showResult(r: any): void {
    const stars = h("div", { class: "stars" }, [0, 1, 2].map((i) => h("span", { class: `s ${i < r.stars ? "on" : ""}`, style: { animationDelay: `${0.15 + i * 0.18}s` }, html: ic.star })));
    const coinsLine = h("p", { class: "coins-line" }, h("span", { html: ic.coin }), h("b", { id: "won" }, ` +${r.coins}`), " coins");
    const dbl = r.coins > 0 && rewardedReady()
      ? h("button", {
          class: "btn reward wide",
          id: "btn-double",
          onclick: async () => {
            if (!(await showRewarded())) return toast("The video didn't finish, so no bonus this time");
            await core("double");
            sfx.coin();
            (root.querySelector("#won") as HTMLElement).textContent = ` +${r.coins * 2}`;
            dbl!.remove();
          },
        }, h("span", { html: icon.ad }), " Double coins")
      : null;
    const card = h("div", { class: "result on" },
      h("div", { class: "result-card" },
        stars,
        h("h2", {}, r.all ? "Whole town swallowed!" : r.passed ? `${town.name} swallowed` : "Not quite!"),
        h("p", {}, `${Math.round(r.pct * 100)}% of the town · ${r.count} things · size ${r.size}`),
        coinsLine,
        h("div", { class: "col", style: { marginTop: "12px" } },
          dbl,
          r.passed
            ? h("button", { class: "btn primary wide", id: "btn-next", onclick: () => go(roundScreen(r.next)) }, `Next · Town ${r.next}`)
            : h("button", { class: "btn primary wide", id: "btn-next", onclick: () => go(roundScreen(n)) }, "Try again"),
          h("div", { class: "row" },
            h("button", { class: "btn wide", onclick: () => go(upgradesScreen(() => go(titleScreen()))) }, h("span", { html: ic.up }), " Upgrades"),
            h("button", { class: "btn wide ghost", onclick: () => go(titleScreen()) }, "Menu"),
          ),
        ),
      ),
    );
    root.append(card);
    sfx.coin();
    askIfDue(4);
  }

  const down = (e: PointerEvent) => {
    if (ended) return;
    anchor = { x: e.clientX, y: e.clientY };
    if (!playing && left > 0 && world && !world.autopilot) start();
  };
  const move = (e: PointerEvent) => {
    if (!anchor || !world || !playing) return;
    const dx = e.clientX - anchor.x;
    const dy = e.clientY - anchor.y;
    const len = Math.hypot(dx, dy);
    // the anchor follows behind the finger so turning is quick
    if (len > 60) {
      anchor.x = e.clientX - (dx / len) * 60;
      anchor.y = e.clientY - (dy / len) * 60;
    }
    world.steer(dx / 40, dy / 40);
  };
  const up = () => {
    anchor = null;
    world?.steer(0, 0);
  };
  const start = () => {
    playing = true;
    root.querySelector("#tipline")?.classList.remove("on");
  };

  return {
    banner: false,
    render() {
      root = h("div", { class: "screen play game" },
        h("canvas", { id: "stage" }),
        h("div", { class: "hud" },
          h("button", { class: "icon-btn glass", "aria-label": "Back", html: icon.back, onclick: () => go(titleScreen()) }),
          h("div", { class: "grow center" }, h("div", { class: "timer", id: "timer" }, "")),
          h("div", { class: "size-badge" }, h("small", {}, "SIZE"), h("b", { id: "size-n" }, "1")),
        ),
        h("div", { class: "bar" }, h("div", { class: "bar-fill", id: "bar-fill" }), h("i", { class: "goal" }), h("i", { class: "goal" }), h("i", { class: "goal" })),
        h("div", { class: "tipline on", id: "tipline" }, "Drag anywhere to move the hole"),
      );
      root.addEventListener("pointerdown", down);
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
      return root;
    },
    async mounted() {
      keepAwake(true);
      if (!webglOk()) {
        root.append(h("div", { class: "result on" }, h("div", { class: "result-card" }, h("h2", {}, "3D isn't available"), h("p", {}, "This phone can't draw 3D right now. Try restarting the app."))));
        return;
      }
      try {
        town = await core<Town>("level", { n });
      } catch (e) {
        toast(String((e as Error).message || e));
        return go(titleScreen());
      }
      left = town.time;
      root.querySelectorAll<HTMLElement>(".goal").forEach((g, i) => (g.style.left = `${town.goals[i] * 100}%`));
      world = new World(root.querySelector<HTMLCanvasElement>("#stage")!, {
        swallowed(o: Obj, combo: number) {
          if (o.value >= 20) {
            sfx.thud();
            vibrate(30);
            pop(`+${o.value}`, "big");
          } else {
            sfx.tick();
            if (o.value >= 8) vibrate(8);
          }
          if (combo >= 5 && combo % 5 === 0) pop(`Combo ×${combo}!`, "combo");
          if (world?.allGone()) void end();
        },
        grew(size: number) {
          sfx.great();
          vibrate(40);
          pop(`Size ${size + 1}!`, "grow");
        },
      });
      world.load(town);
      (window as any).__round = { world, end, start: () => start(), get left() { return left; } };
      hud();
      loop = new Loop((dt) => {
        if (!world) return;
        if (playing) {
          left -= dt;
          if (left <= 5 && Math.ceil(left) !== lastTick && left > 0) {
            lastTick = Math.ceil(left);
            sfx.tick();
          }
          if (left <= 0) void end();
        }
        world.step(dt, playing);
        hud();
      });
      loop.start();
    },
    leave() {
      keepAwake(false);
      loop?.stop();
      world?.dispose();
      world = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      (window as any).__round = null;
    },
    back: () => (go(titleScreen()), true),
  };
}

//! Sinkhole City core: the towns (made from the level number), what each thing is worth and
//! how big it is, how the hole grows, scoring, stars, coins, upgrades and progress.
//!
//! A town is a grid of blocks between roads. Each block is a park, houses, a market, a car
//! park or a tower, and the middle block holds the level's landmark. Roads get traffic, the
//! pavements get people, lamps and bins.
//!
//! Commands ([`Game::dispatch`]):
//! - `state` – level, stars, coins, upgrades and their prices
//! - `level {n}` – the [`Town`]: objects, roads, time, star goals, the hole's sizes
//! - `finish {n, swallowed, left}` – scores a round (ids of everything swallowed, seconds left)
//! - `double` – doubles the coins from the last round (after a video), once
//! - `upgrade {what}` – size, speed or time, if there are coins for it
//! - `reset`

pub mod rng;

use rng::{seed_of, Rng};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashSet;

/// Hole radius at each size (world units; a car is about 2 long).
pub const RADII: [f64; 10] = [0.75, 1.05, 1.45, 1.95, 2.6, 3.4, 4.4, 5.6, 7.0, 8.6];
/// Score needed to reach each size.
pub const STEPS: [u32; 10] = [0, 12, 40, 100, 220, 450, 850, 1500, 2600, 4300];

#[derive(Serialize, Clone, Debug)]
pub struct Obj {
    pub id: usize,
    pub kind: String,
    pub x: f64,
    pub z: f64,
    /// Facing, radians.
    pub rot: f64,
    /// Footprint radius: the hole must be bigger than this to swallow it.
    pub r: f64,
    pub h: f64,
    pub value: u32,
    /// A colour choice for the model (cars, houses, people).
    pub tint: u8,
}

#[derive(Serialize, Clone, Debug)]
pub struct Town {
    pub n: u32,
    pub name: String,
    pub theme: String,
    /// The town is a square from 0 to `size` on x and z.
    pub size: f64,
    /// Road centre lines: x positions of north-south roads and z positions of east-west ones.
    pub roads_x: Vec<f64>,
    pub roads_z: Vec<f64>,
    pub road_w: f64,
    /// Block kinds, row by row (blocks between roads), for the ground's look.
    pub blocks: Vec<String>,
    pub cols: usize,
    pub objects: Vec<Obj>,
    pub time: f64,
    /// Share of the town's total value (0–1) for one, two and three stars.
    pub goals: [f64; 3],
    pub total: u32,
    pub radii: Vec<f64>,
    pub steps: Vec<u32>,
    /// Size to start at (0-based), after the size upgrade.
    pub start_size: usize,
    /// Hole speed, units a second.
    pub speed: f64,
    pub start: [f64; 2],
}

struct Kind {
    name: &'static str,
    r: f64,
    h: f64,
    value: u32,
}

const fn k(name: &'static str, r: f64, h: f64, value: u32) -> Kind {
    Kind { name, r, h, value }
}

// Everything in town, roughly by size.
const CONE: Kind = k("cone", 0.22, 0.5, 1);
const PERSON: Kind = k("person", 0.25, 0.9, 2);
const BIN: Kind = k("bin", 0.25, 0.6, 1);
const HYDRANT: Kind = k("hydrant", 0.22, 0.55, 1);
const LAMP: Kind = k("lamp", 0.3, 2.4, 2);
const BENCH: Kind = k("bench", 0.45, 0.5, 2);
const CRATE: Kind = k("crate", 0.35, 0.5, 1);
const PLANT: Kind = k("plant", 0.3, 0.6, 1);
const SCOOTER: Kind = k("scooter", 0.55, 0.9, 4);
const CART: Kind = k("cart", 0.6, 1.0, 4);
const TREE: Kind = k("tree", 0.75, 2.6, 5);
const KIOSK: Kind = k("kiosk", 0.8, 1.6, 6);
const AUTO: Kind = k("auto", 0.85, 1.3, 7);
const CAR: Kind = k("car", 1.05, 1.1, 10);
const TAXI: Kind = k("taxi", 1.05, 1.1, 11);
const VAN: Kind = k("van", 1.2, 1.6, 13);
const FOUNTAIN: Kind = k("fountain", 1.3, 1.2, 15);
const STALL: Kind = k("stall", 1.1, 1.8, 12);
const BUS: Kind = k("bus", 1.9, 2.0, 25);
const TRUCK: Kind = k("truck", 1.8, 2.1, 24);
const HOUSE: Kind = k("house", 1.8, 2.4, 28);
const SHOP: Kind = k("shop", 2.0, 2.8, 32);
const APARTMENT: Kind = k("apartment", 2.6, 6.0, 55);
const OFFICE: Kind = k("office", 2.8, 8.0, 70);
const TOWER: Kind = k("tower", 3.4, 13.0, 110);
const CLOCKTOWER: Kind = k("clocktower", 4.2, 14.0, 250);
const WATERTANK: Kind = k("watertank", 4.4, 12.0, 250);
const FERRIS: Kind = k("ferris", 5.0, 12.0, 300);

const THEMES: [(&str, &str); 5] = [
    ("Main Street", "main"),
    ("Old Bazaar", "bazaar"),
    ("Green Suburbs", "suburb"),
    ("Harbour Town", "harbour"),
    ("Downtown", "downtown"),
];

struct Builder<'a> {
    objs: Vec<Obj>,
    r: &'a mut Rng,
}

impl Builder<'_> {
    fn add(&mut self, kd: &Kind, x: f64, z: f64, rot: f64) {
        // a little variety in size
        let s = 0.92 + self.r.f() * 0.16;
        let h = if matches!(kd.name, "apartment" | "office" | "tower" | "house" | "shop") { kd.h * (0.8 + self.r.f() * 0.5) } else { kd.h * s };
        let tint = self.r.range(0, 7) as u8;
        self.objs.push(Obj { id: self.objs.len(), kind: kd.name.into(), x, z, rot, r: kd.r * s, h, value: kd.value, tint });
    }
    fn jitter(&mut self, v: f64, a: f64) -> f64 {
        v + (self.r.f() - 0.5) * a
    }
}

impl Town {
    pub fn make(n: u32, upgrades: &Upgrades) -> Town {
        let mut r = Rng::new(seed_of(&format!("town:{n}")));
        let (name, theme) = THEMES[((n - 1) as usize) % THEMES.len()];
        // Towns grow from 3×3 blocks to 5×5.
        let cols: usize = match n {
            1..=2 => 3,
            3..=6 => 4,
            _ => 5,
        };
        let block = 11.0;
        let road_w = 3.2;
        let size = cols as f64 * block + (cols + 1) as f64 * road_w;
        let roads: Vec<f64> = (0..=cols).map(|i| road_w / 2.0 + i as f64 * (block + road_w)).collect();
        let mut b = Builder { objs: vec![], r: &mut r };
        let mut blocks = vec![];
        let mid = cols / 2;
        for bz in 0..cols {
            for bx in 0..cols {
                let x0 = roads[bx] + road_w / 2.0;
                let z0 = roads[bz] + road_w / 2.0;
                let kind = if bx == mid && bz == mid {
                    "landmark"
                } else {
                    let w: &[&str] = match theme {
                        "bazaar" => &["market", "market", "houses", "park", "parking"],
                        "suburb" => &["houses", "houses", "park", "park", "parking"],
                        "harbour" => &["market", "parking", "houses", "park", "tower"],
                        "downtown" => &["tower", "tower", "parking", "market", "park"],
                        _ => &["houses", "market", "park", "parking", "tower"],
                    };
                    *b.r.pick(w)
                };
                blocks.push(kind.to_string());
                fill_block(&mut b, kind, theme, n, x0, z0, block);
            }
        }
        // Roads: traffic in lanes, people and street furniture on the pavements.
        for (i, &rx) in roads.iter().enumerate() {
            let mut z = 1.5;
            while z < size - 1.5 {
                if roads.iter().any(|&rz| (z - rz).abs() < road_w / 2.0 + 1.2) {
                    z += 2.0;
                    continue;
                }
                let lane = if b.r.chance(0.5) { -0.8 } else { 0.8 };
                let rot = if lane > 0.0 { 0.0 } else { std::f64::consts::PI };
                let roll = b.r.f();
                if roll < 0.12 && n > 1 {
                    b.add(&BUS, rx + lane, z, rot);
                    z += 5.0;
                } else if roll < 0.2 && n > 2 {
                    b.add(&TRUCK, rx + lane, z, rot);
                    z += 5.0;
                } else if roll < 0.5 {
                    let kd = *b.r.pick(&[&CAR, &CAR, &TAXI, &VAN, &AUTO]);
                    b.add(kd, rx + lane, z, rot);
                    z += 3.2;
                } else if roll < 0.68 {
                    b.add(&SCOOTER, rx + lane, z, rot);
                    z += 1.8;
                } else if roll < 0.75 {
                    b.add(&CONE, rx + lane * 0.3, z, 0.0);
                    z += 1.2;
                } else {
                    z += 2.4;
                }
            }
            // the other direction, on the cross roads (skipping the first so corners aren't crowded)
            if i > 0 {
                let rz = rx;
                let mut x = 1.5;
                while x < size - 1.5 {
                    if roads.iter().any(|&rr| (x - rr).abs() < road_w / 2.0 + 1.2) {
                        x += 2.0;
                        continue;
                    }
                    if b.r.chance(0.45) {
                        let kd = *b.r.pick(&[&CAR, &TAXI, &AUTO, &SCOOTER, &VAN]);
                        let lane = if b.r.chance(0.5) { -0.8 } else { 0.8 };
                        b.add(kd, x, rz + lane, if lane > 0.0 { -std::f64::consts::FRAC_PI_2 } else { std::f64::consts::FRAC_PI_2 });
                        x += 3.4;
                    } else {
                        x += 2.6;
                    }
                }
            }
            // pavements: lamps, bins, people along both sides of each north-south road
            let mut z = 1.0;
            while z < size - 1.0 {
                if !roads.iter().any(|&rz| (z - rz).abs() < road_w / 2.0 + 0.6) {
                    for side in [-1.0, 1.0] {
                        let px = rx + side * (road_w / 2.0 - 0.05);
                        if px < 0.3 || px > size - 0.3 {
                            continue;
                        }
                        let roll = b.r.f();
                        if roll < 0.12 {
                            b.add(&LAMP, px, z, 0.0);
                        } else if roll < 0.22 {
                            b.add(&BIN, px, z, 0.0);
                        } else if roll < 0.27 {
                            b.add(&HYDRANT, px, z, 0.0);
                        } else if roll < 0.55 {
                            let pz = b.jitter(z, 0.6);
                            let rot = b.r.f() * 6.28;
                            b.add(&PERSON, px, pz, rot);
                        }
                    }
                }
                z += 1.6;
            }
        }
        let objects = b.objs;
        let total = objects.iter().map(|o| o.value).sum();
        let time = match n {
            1..=2 => 75.0,
            3..=6 => 90.0,
            _ => 100.0,
        } + 5.0 * upgrades.time as f64;
        // Goals tighten a little as you go.
        let hard = (n.min(20) as f64) / 20.0;
        let goals = [0.35 + 0.1 * hard, 0.6 + 0.1 * hard, 0.85 + 0.07 * hard];
        let start_size = upgrades.size as usize;
        let speed = 7.0 * (1.0 + 0.08 * upgrades.speed as f64);
        Town {
            n,
            name: name.into(),
            theme: theme.into(),
            size,
            roads_x: roads.clone(),
            roads_z: roads.clone(),
            road_w,
            blocks,
            cols,
            objects,
            time,
            goals,
            total,
            radii: RADII.to_vec(),
            steps: STEPS.to_vec(),
            start_size,
            speed,
            start: [roads[0], roads[0]],
        }
    }
}

fn fill_block(b: &mut Builder, kind: &str, theme: &str, n: u32, x0: f64, z0: f64, s: f64) {
    let c = s / 2.0;
    match kind {
        "landmark" => {
            let lm = match n % 3 {
                1 => &CLOCKTOWER,
                2 => &WATERTANK,
                _ => &FERRIS,
            };
            b.add(lm, x0 + c, z0 + c, 0.0);
            for i in 0..8 {
                let a = i as f64 / 8.0 * std::f64::consts::TAU;
                let (x, z) = (x0 + c + a.cos() * (c - 0.9), z0 + c + a.sin() * (c - 0.9));
                if i % 2 == 0 {
                    b.add(&TREE, x, z, 0.0);
                } else {
                    b.add(&BENCH, x, z, a + 1.57);
                }
            }
            for _ in 0..6 {
                let (x, z) = (b.jitter(x0 + c, s - 2.0), b.jitter(z0 + c, s - 2.0));
                if (x - x0 - c).hypot(z - z0 - c) > 5.4 {
                    let rot = b.r.f() * 6.28;
                    b.add(&PERSON, x, z, rot);
                }
            }
        }
        "houses" => {
            // four houses facing out, gardens between
            for (dx, dz, rot) in [(2.6, 2.6, 3.14), (s - 2.6, 2.6, 3.14), (2.6, s - 2.6, 0.0), (s - 2.6, s - 2.6, 0.0)] {
                let kd = if theme == "bazaar" && b.r.chance(0.5) { &SHOP } else { &HOUSE };
                b.add(kd, x0 + dx, z0 + dz, rot);
            }
            b.add(&TREE, x0 + c, z0 + c, 0.0);
            for _ in 0..5 {
                let kd = *b.r.pick(&[&PLANT, &PLANT, &BIN, &PERSON, &BENCH]);
                let (x, z) = (b.jitter(x0 + c, 3.5), b.jitter(z0 + c, 3.5));
                if (x - x0 - c).hypot(z - z0 - c) > 1.3 {
                    let rot = b.r.f() * 6.28;
                    b.add(kd, x, z, rot);
                }
            }
            if b.r.chance(0.6) {
                b.add(&CAR, x0 + c, z0 + 1.2, 1.57);
            }
        }
        "market" => {
            for row in 0..3 {
                for col in 0..3 {
                    let x = x0 + 2.0 + col as f64 * 3.5;
                    let z = z0 + 2.0 + row as f64 * 3.5;
                    let kd = *b.r.pick(&[&STALL, &STALL, &KIOSK, &CART]);
                    b.add(kd, x, z, if row == 1 { 3.14 } else { 0.0 });
                    for _ in 0..2 {
                        let kd2 = *b.r.pick(&[&PERSON, &PERSON, &CRATE, &CRATE, &PLANT]);
                        let (px, pz) = (b.jitter(x + 1.5, 0.8), b.jitter(z + 0.6, 1.4));
                        let rot = b.r.f() * 6.28;
                        b.add(kd2, px, pz, rot);
                    }
                }
            }
        }
        "park" => {
            b.add(&FOUNTAIN, x0 + c, z0 + c, 0.0);
            let mut placed = 0;
            for i in 0..14 {
                let a = i as f64 * 2.4;
                let d = 3.0 + (i % 3) as f64 * 1.0;
                let (x, z) = (x0 + c + a.cos() * d, z0 + c + a.sin() * d);
                let kd = if i % 3 == 0 { &TREE } else { *b.r.pick(&[&BENCH, &PERSON, &PERSON, &PLANT, &LAMP]) };
                b.add(kd, x, z, a + 1.57);
                placed += 1;
            }
            let _ = placed;
            for (dx, dz) in [(0.9, 0.9), (s - 0.9, 0.9), (0.9, s - 0.9), (s - 0.9, s - 0.9)] {
                b.add(&TREE, x0 + dx, z0 + dz, 0.0);
            }
        }
        "parking" => {
            for row in 0..2 {
                for col in 0..4 {
                    if b.r.chance(0.8) {
                        let kd = *b.r.pick(&[&CAR, &CAR, &TAXI, &VAN, &AUTO]);
                        b.add(kd, x0 + 1.6 + col as f64 * 2.6, z0 + 2.4 + row as f64 * 6.0, if row == 0 { 1.57 } else { -1.57 });
                    }
                }
            }
            if n > 3 && b.r.chance(0.5) {
                b.add(&BUS, x0 + c, z0 + c, 0.0);
            }
            for _ in 0..4 {
                let (x, z) = (b.jitter(x0 + c, s - 2.0), z0 + c + (b.r.f() - 0.5) * 1.5);
                let rot = b.r.f() * 6.28;
                b.add(&PERSON, x, z, rot);
            }
            b.add(&KIOSK, x0 + 1.2, z0 + c, 0.0);
        }
        _ => {
            // tower block: one big building with a forecourt
            let kd = match theme {
                "downtown" => &TOWER,
                _ if n < 3 => &APARTMENT,
                _ => *b.r.pick(&[&APARTMENT, &OFFICE, &TOWER]),
            };
            b.add(kd, x0 + c, z0 + c - 0.5, 0.0);
            for i in 0..6 {
                let x = x0 + 1.2 + i as f64 * 1.7;
                b.add(if i % 2 == 0 { &PLANT } else { &BENCH }, x, z0 + s - 1.0, 0.0);
            }
            for _ in 0..4 {
                let (x, z) = (b.jitter(x0 + c, s - 2.0), z0 + s - 2.0 + b.r.f());
                let rot = b.r.f() * 6.28;
                b.add(&PERSON, x, z, rot);
            }
            b.add(&TREE, x0 + 1.0, z0 + 1.0, 0.0);
            b.add(&TREE, x0 + s - 1.0, z0 + 1.0, 0.0);
        }
    }
}

/// Bought with coins; they make every round easier.
#[derive(Serialize, Deserialize, Clone, Default, Debug)]
#[serde(default)]
pub struct Upgrades {
    /// Start a size bigger (0–3).
    pub size: u32,
    /// Move faster (0–5).
    pub speed: u32,
    /// Five more seconds a round (0–6).
    pub time: u32,
}

pub const MAX: [(&str, u32); 3] = [("size", 3), ("speed", 5), ("time", 6)];

pub fn price(what: &str, have: u32) -> Option<u32> {
    let (base, max) = match what {
        "size" => (150, 3),
        "speed" => (80, 5),
        "time" => (60, 6),
        _ => return None,
    };
    (have < max).then(|| base * 2u32.pow(have))
}

#[derive(Serialize, Deserialize, Clone, Default, Debug)]
#[serde(default)]
pub struct Save {
    pub version: u32,
    pub level: u32,
    pub stars: Vec<u8>,
    pub coins: u32,
    pub up: Upgrades,
    pub last_coins: u32,
    pub doubled: bool,
    pub best_pct: Vec<u8>,
    pub swallowed: u64,
}

pub struct Game {
    pub save: Save,
    dirty: bool,
}

/// Size reached with a score, starting from `start`.
pub fn size_for(score: u32, start: usize) -> usize {
    let mut s = 0;
    for (i, &t) in STEPS.iter().enumerate() {
        if score >= t {
            s = i;
        }
    }
    s.max(start).min(RADII.len() - 1)
}

impl Game {
    pub fn load(json: Option<&str>) -> Game {
        let mut save: Save = json.and_then(|j| serde_json::from_str(j).ok()).unwrap_or_default();
        save.version = 1;
        if save.level == 0 {
            save.level = 1;
        }
        Game { save, dirty: false }
    }

    pub fn to_json(&self) -> String {
        serde_json::to_string(&self.save).unwrap()
    }

    pub fn take_dirty(&mut self) -> bool {
        std::mem::take(&mut self.dirty)
    }

    fn town(&self, args: &Value) -> Result<Town, String> {
        let n = args["n"].as_u64().ok_or("Which level?")? as u32;
        if n == 0 || n > self.save.level {
            return Err("That town isn't open yet".into());
        }
        Ok(Town::make(n, &self.save.up))
    }

    fn state(&self) -> Value {
        let s = &self.save;
        let ups: Vec<Value> = MAX
            .iter()
            .map(|(w, max)| {
                let have = match *w {
                    "size" => s.up.size,
                    "speed" => s.up.speed,
                    _ => s.up.time,
                };
                json!({"what": w, "have": have, "max": max, "price": price(w, have)})
            })
            .collect();
        json!({
            "level": s.level,
            "stars": s.stars.iter().map(|&x| x as u32).sum::<u32>(),
            "starsByLevel": s.stars,
            "coins": s.coins,
            "upgrades": ups,
            "swallowed": s.swallowed,
            "canDouble": s.last_coins > 0 && !s.doubled,
        })
    }

    pub fn dispatch(&mut self, cmd: &str, args: &Value) -> Result<Value, String> {
        match cmd {
            "state" => Ok(self.state()),
            "level" => Ok(serde_json::to_value(self.town(args)?).unwrap()),
            "finish" => {
                let t = self.town(args)?;
                let ids: Vec<usize> = serde_json::from_value(args["swallowed"].clone()).map_err(|_| "Bad list")?;
                let mut seen = HashSet::new();
                let mut score = 0u32;
                let mut big = 0u32;
                for id in ids {
                    let o = t.objects.get(id).ok_or("No such thing in town")?;
                    if seen.insert(id) {
                        score += o.value;
                        big = big.max(o.value);
                    }
                }
                let pct = score as f64 / t.total.max(1) as f64;
                let stars = t.goals.iter().filter(|&&g| pct >= g - 1e-9).count() as u8;
                let left = args["left"].as_f64().unwrap_or(0.0).max(0.0);
                let all = seen.len() == t.objects.len();
                let coins = score / 4 + 15 * stars as u32 + if all { (left as u32) * 2 } else { 0 };
                let s = &mut self.save;
                let i = (t.n - 1) as usize;
                if s.stars.len() <= i {
                    s.stars.resize(i + 1, 0);
                    s.best_pct.resize(i + 1, 0);
                }
                let best = stars > s.stars[i];
                s.stars[i] = s.stars[i].max(stars);
                s.best_pct[i] = s.best_pct[i].max((pct * 100.0).round() as u8);
                let passed = stars >= 1;
                if passed && t.n == s.level {
                    s.level += 1;
                }
                s.coins += coins;
                s.last_coins = coins;
                s.doubled = false;
                s.swallowed += seen.len() as u64;
                self.dirty = true;
                Ok(json!({
                    "score": score, "pct": pct, "stars": stars, "best": best, "passed": passed,
                    "coins": coins, "all": all, "next": t.n + 1, "count": seen.len(),
                    "size": size_for(score, t.start_size) + 1, "state": self.state(),
                }))
            }
            "double" => {
                let s = &mut self.save;
                if s.last_coins == 0 || s.doubled {
                    return Err("Nothing to double".into());
                }
                s.coins += s.last_coins;
                s.doubled = true;
                self.dirty = true;
                Ok(self.state())
            }
            "upgrade" => {
                let what = args["what"].as_str().unwrap_or("");
                let s = &mut self.save;
                let have = match what {
                    "size" => s.up.size,
                    "speed" => s.up.speed,
                    "time" => s.up.time,
                    _ => return Err("No such upgrade".into()),
                };
                let p = price(what, have).ok_or("Already at the top")?;
                if s.coins < p {
                    return Err("Not enough coins yet".into());
                }
                s.coins -= p;
                match what {
                    "size" => s.up.size += 1,
                    "speed" => s.up.speed += 1,
                    _ => s.up.time += 1,
                }
                self.dirty = true;
                Ok(self.state())
            }
            "reset" => {
                *self = Game::load(None);
                self.dirty = true;
                Ok(self.state())
            }
            _ => Err(format!("Unknown command {cmd}")),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn towns_are_the_same_each_time_and_stay_inside() {
        for n in 1..=30 {
            let a = Town::make(n, &Upgrades::default());
            let b = Town::make(n, &Upgrades::default());
            assert_eq!(serde_json::to_string(&a).unwrap(), serde_json::to_string(&b).unwrap());
            assert!(a.objects.len() > 80, "town {n} has {} things", a.objects.len());
            for o in &a.objects {
                assert!(o.x > -0.5 && o.x < a.size + 0.5 && o.z > -0.5 && o.z < a.size + 0.5, "town {n}: {} at {},{}", o.kind, o.x, o.z);
            }
            assert_eq!(a.blocks.len(), a.cols * a.cols);
            assert_eq!(a.blocks.iter().filter(|b| *b == "landmark").count(), 1);
            // The hole can get big enough for the landmark.
            let lm = a.objects.iter().map(|o| o.r).fold(0.0, f64::max);
            assert!(*RADII.last().unwrap() > lm);
        }
    }

    #[test]
    fn towns_grow() {
        let small = Town::make(1, &Upgrades::default());
        let big = Town::make(10, &Upgrades::default());
        assert!(big.size > small.size);
        assert!(big.total > small.total);
        assert!(big.goals[2] > small.goals[2]);
    }

    #[test]
    fn sizes_follow_the_score() {
        assert_eq!(size_for(0, 0), 0);
        assert_eq!(size_for(12, 0), 1);
        assert_eq!(size_for(99, 0), 2);
        assert_eq!(size_for(0, 2), 2);
        assert_eq!(size_for(1_000_000, 0), RADII.len() - 1);
    }

    #[test]
    fn a_round_scores_and_opens_the_next_town() {
        let mut g = Game::load(None);
        let t = Town::make(1, &Upgrades::default());
        // swallow the cheapest things first until two stars' worth
        let mut objs: Vec<&Obj> = t.objects.iter().collect();
        objs.sort_by_key(|o| o.value);
        let mut ids = vec![];
        let mut score = 0;
        for o in objs {
            if (score as f64) / (t.total as f64) >= t.goals[1] {
                break;
            }
            ids.push(o.id);
            score += o.value;
        }
        // duplicates count once
        ids.push(ids[0]);
        let r = g.dispatch("finish", &json!({"n": 1, "swallowed": ids, "left": 3})).unwrap();
        assert_eq!(r["stars"], 2);
        assert_eq!(r["passed"], true);
        assert_eq!(g.save.level, 2);
        assert!(g.save.coins > 0);
        assert!(g.dispatch("level", &json!({"n": 3})).is_err());
        // a round with nearly nothing doesn't pass
        let r = g.dispatch("finish", &json!({"n": 2, "swallowed": [0, 1], "left": 0})).unwrap();
        assert_eq!(r["stars"], 0);
        assert_eq!(g.save.level, 2);
        // unknown ids are refused
        assert!(g.dispatch("finish", &json!({"n": 1, "swallowed": [999999]})).is_err());
    }

    #[test]
    fn coins_buy_upgrades_and_double_once() {
        let mut g = Game::load(None);
        g.save.coins = 5000;
        g.save.last_coins = 40;
        g.dispatch("double", &json!({})).unwrap();
        assert_eq!(g.save.coins, 5040);
        assert!(g.dispatch("double", &json!({})).is_err());
        g.dispatch("upgrade", &json!({"what": "size"})).unwrap();
        assert_eq!(g.save.coins, 5040 - 150);
        g.dispatch("upgrade", &json!({"what": "size"})).unwrap();
        g.dispatch("upgrade", &json!({"what": "size"})).unwrap();
        assert!(g.dispatch("upgrade", &json!({"what": "size"})).is_err(), "at the top");
        let t = Town::make(1, &g.save.up);
        assert_eq!(t.start_size, 3);
        g.save.coins = 0;
        assert!(g.dispatch("upgrade", &json!({"what": "time"})).is_err());
        let back = Game::load(Some(&g.to_json()));
        assert_eq!(back.save.up.size, 3);
    }
}

import './look/basics.css';
import './look/page.css';
import './look/seats.css';
import './look/over.css';
import './look/lab.css';
import './look/fingers.css';
import 'pixi.js/unsafe-eval'; // allows a strict Content-Security-Policy without eval
import { Sound, earsOf } from './audio';
import { Catalogue } from './catalogue';
import { DEFAULTS, LAYOUT_IDS, actionsOf, readLayouts, rebind, type Action, type LayoutId } from './controls';
import { BackGesture } from './back';
import { applyStatic, currentLang, nextLang, speak, t } from './i18n';
import { DEFAULT_GRAPHICS, EFFECTS, FPS_LIMITS, FrameLimiter, HANDHELD_GRAPHICS, RESOLUTIONS, next, readGraphics, type GraphicsSettings } from './graphics';
import { keepEscape } from './fullscreen';
import { describe, starter, type Owner } from './info';
import { Focus, canScroll, direction, isShown } from './focus';
import { InfoBox } from './infobox';
import { fillUp, Hold, LATE, holdLabel, nudge, placeOf, Settling } from './hold';
import { Awaited, IDLE, Inputs, NOBODY, Pad, SCROLL_SPEED, type Device, type MenuButton, type MenuInput } from './input';
import { LabPanel } from './labpanel';
import { icon, loadIcons } from './icons';
import { loadFonts } from './look/fonts';
import { findLobby, type Company, type Member } from './lobby';
import { choice as chooser, either, glass, named, names, num, playerName, roundName, roundWinner, spoken } from './markup';
import { notice } from './omentext';
import { PadMenu } from './padmenu';
import { PadPrefs } from './pads';
import { PadTest } from './padtest';
import { Previews } from './previews';
import { SoundLab } from './soundlab';
import { GALLERY, Gallery } from './look/gallery';
import { NOTE_LENGTH } from './showcase/judge';
import { BROWSE_KEYS, SHOWCASE_KEY, Showcase } from './showcase/showcase';
import { trackAfter, trackFor, type Scene, type Situation } from './music';
import { canShare, couldFill, fillScreen, isApp, isPhone, noKeyboardLeft, onTouch, stepsBack } from './phone';
import { stepVolume, VOLUME_STEPS, type Bus } from './mixer';
import { CODE_ALPHABET, CODE_LENGTH, normalizeCode } from 'couchgames-sdk/net';
import { NetGame } from './net/client';
import { connection } from './net/connect';
import { MAX_PLAYERS, NAME_LENGTH, cleanName, isOpen, type BotChoice, type ErrorCode, type MatchSettings, type Profile, type Visit } from './net/protocol';
import { forDevice, fromDevice } from './setup';
import { Renderer } from './render/renderer';
import { PLAYER_CSS, paint } from './colors';
import { resultOf } from './result';
import { Bots, botInput, botShop } from './sim/bot';
import { DEMO, startDemo as beginDemo, stepDemo, type Show } from './sim/demo';
import { leaders, ringCloses } from './sim/arena';
import { ARENA, BOT_SKILLS, CHARACTERS, DIFFICULTIES, GOAL, ZOMBIES, arenaShare, isBoss, toCharacter, type CharacterId, type Difficulty } from './sim/content';
import { openLab, opponents } from './sim/lab';
import { calms, paceAt } from './sim/levels/bullettime';
import { FIELD_CHOICES, THEME_CHOICES } from './sim/fields';
import { loadSim, saveSim } from './sim/save';
import { BTN_ALL, MODES, Sim, TICK, type GameEvent, type GameSetup, type Player, type PlayerInput } from './sim/sim';
import type { ShopActions } from './shop';
import { Sorting, type Kept } from './sorting';
import { Touch, isHandheld } from './touch';
import { OPACITIES, SIZES, readTouch, type TouchSettings } from './touchlayout';
import { Arranger, TouchView } from './touchview';
import { Ui, type LocalPlayer, type Screen, type Team } from './ui';
import { shareOf } from './statinfo';
import { bossNames } from './words';
import { Behind, type Spot } from './behind';
import { WaveEnd } from './waveend';
// The parts of the new look come last. What stands in there has no rules in the sheets above.
import './look/parts.css';
import './look/hud.css';
import './look/waveend.css';
import './look/shop.css';
import './look/shop-phone.css';

declare const __BUILD__: string;

const query = new URLSearchParams(location.search);
const stress = Math.min(2500, Number(query.get('stress')) || 0);
const autoplay = query.has('bot');
/** ?lab=knight opens the lab with this character right away */
const tryOut = query.get('lab');
/** Test runs are experiments on the side: they neither save nor touch the saved run */
/** ?theme=graveyard: the whole run in this one, to try it out */
const THEME = THEME_CHOICES.find((id) => id === query.get('theme'));
const throwaway = ['stress', 'bot', 'seed', 'theme'].some((k) => query.has(k)) || !!tryOut;
/** Milliseconds between two saves of a local run */
const SAVE_EVERY = 2000;
/** Computer players buy this many milliseconds after the shop has opened */
const BOT_SHOP_MS = 1500;
/** So long after changing bots the button for back does not give up the own seat */
const BACK_AGAIN_MS = 700;
/** So long after trying to quit the page is still there: then the browser does not allow it */
const QUIT_MS = 500;
/** So long after the shop has opened or somebody else has ended the run taps were still meant for the fight */
const TAP_LOCK_MS = 600;
/** In the lobby: seconds somebody can be away until a bot takes over. In the shop it would spend their money. */
const AWAY = { fight: 2, shop: 20 };
/** The game behind the menus is looked at from this much closer than one that is played */
const CLOSER = 1.2;
/** In the lobby: milliseconds between two attempts to get the sound going, nobody has to touch this page */
const SOUND_AGAIN_MS = 1000;
const NEUTRAL: PlayerInput = { mx: 0, my: 0, buttons: 0 };
/** The menu of a running game and what lies below it. The settings can also be opened from the title screen. */
const PAUSED: ReadonlySet<Screen> = new Set<Screen>(['pause', 'settings', 'graphics', 'sound', 'steering', 'controls', 'touch', 'arrange', 'pads', 'soundlab', 'parts']);
/** Only who has a seat operates these menus, all others are for everybody */
const SEATED: ReadonlySet<Screen> = new Set<Screen>(['setup', 'lobby', 'over']);
/** Entries of the title screen above the two in the corners */
const TITLE_ENTRIES = 3;
const CHARACTER_IDS = Object.keys(CHARACTERS) as CharacterId[];
const store = {
  get: (k: string) => localStorage.getItem(`rotbox.${k}`),
  set: (k: string, v: string) => localStorage.setItem(`rotbox.${k}`, v),
  remove: (k: string) => localStorage.removeItem(`rotbox.${k}`),
};

async function boot(): Promise<void> {
  const company = await findLobby();
  if (company) { speak(company.language); document.body.classList.add('visit'); }
  applyStatic();
  const layouts = readLayouts(store.get('keys'));
  const ui = new Ui(), sound = new Sound(), padPrefs = new PadPrefs(store.get('pads'), (all) => store.set('pads', all)), touch = new Touch(), inputs = company ? new Inputs(layouts, padPrefs, touch, company) : new Inputs(layouts, padPrefs, touch);
  const pictures = Promise.all([loadIcons(), loadFonts()]); // while the graphics are being drawn
  const renderer = await Renderer.create(document.getElementById('stage')!, query.get('renderer') === 'webgpu' ? 'webgpu' : 'webgl');
  renderer.shakeOn = store.get('shake') !== '0';
  renderer.aims = aimOf;
  let graphics = readGraphics(store.get('graphics'), isHandheld() ? HANDHELD_GRAPHICS : DEFAULT_GRAPHICS);
  renderer.setGraphics(graphics);
  ui.sound = (k) => sound.ui(k);
  let fingers = readTouch(store.get('touch'));
  const touchView = new TouchView(touch, () => fingers);
  const arranger = new Arranger({ settings: () => fingers, change: changeTouch, mayClick: () => mayClick(), sound: ui.sound, done: closeArranging });
  const catalogue = new Catalogue(document.getElementById('catalogue')!, closeCatalogue);
  catalogue.sound = ui.sound;
  const labPanel = new LabPanel(document.getElementById('lab')!, () => sound.ui('ok'), { pads: openPads, soundlab: openSoundLab });
  const padTest = new PadTest(document.getElementById('pads')!, { layouts, prefs: padPrefs, sound: ui.sound, toast: (message) => ui.toast(message), close: closePads });
  const soundLab = new SoundLab(document.getElementById('soundlab')!, { sound, toast: (message) => ui.toast(message), close: closeSoundLab, type: typeSoundNote, stopTyping: () => padMenu.close() });
  const previews = new Previews(renderer);
  const showcase = new Showcase(renderer, () => sound.ui('ok'), (message) => ui.toast(message));

  let mode: Screen = 'title';
  /** Devices taking part at this screen, in player order */
  let joined: Device[] = [];
  /** The simulation on screen: the demo behind the menus, a local game or the replica of an online game */
  let sim: Sim;
  let demo = true;
  /** What the two behind the menus are doing */
  let show: Show | null = null;
  let net: NetGame | null = null;
  /** Everybody on their own device, out of the lobby of Couchgames: always online, and only the people of this device are here */
  const away = company?.own ? company : null;
  /** Devices that asked for a seat in the online lobby and wait for the answer */
  let waiting: Device[] = [];
  let acc = 0, last = performance.now(), savedAt = last;
  /** Seed of the arena on screen, the renderer paints the ground from it */
  let seed = 0;
  /** Every difficulty has its own record. The one without a name in the storage is from before there was a choice, and medium. */
  const keyOf = (what: 'best' | 'goal', d: Difficulty) => (d === 'medium' ? what : `${what}.${d}`);
  const best = Object.fromEntries(DIFFICULTIES.map((d) => [d, Number(store.get(keyOf('best', d))) || 0])) as Record<Difficulty, number>;
  let record = false, overAt = 0, reopenedAt = -Infinity, ending: 'goal' | 'over' = 'over', shopWave = 0;
  /** Whether the goal was ever reached. Whoever got further before there was one has made it as well. */
  const made = Object.fromEntries(DIFFICULTIES.map((d) => [d, store.get(keyOf('goal', d)) === '1' || best[d] > GOAL])) as Record<Difficulty, boolean>;
  let settings = storedSettings();
  /** Who has moved the cursor of the menu last. On the card of a bot it listens only to them, the others keep their own cards. */
  let cursorOf: Device | null = null;
  /** Rounds of the arena: the last one that had its countdown and the last one with a word about the ring, and the seconds until the current one begins. Online the server counts. */
  let counted = 0, warned = 0, startsIn = 0, beat = 0;
  /** Plays the computer players of a local game */
  let bots = new Bots(0);
  let shopSince = 0;
  /** The last frame of the shop */
  let shopAt = 0;
  const gallery = new Gallery(document.getElementById('parts')!, () => sound.ui('move'));
  /** The code of a room behind the address. The gallery stands there as well. */
  const hashCode = () => (location.hash === GALLERY ? '' : normalizeCode(location.hash.slice(1)));
  let invited = company ? '' : hashCode();
  let letters = '', cursor = 0;
  let debug = stress > 0, simMs = 0, drawMs = 0, fps = 60;
  let showFps = store.get('fps') === '1', showPing = store.get('ping') === '1', direct = store.get('lan') !== '0', frames = 0, framesSince = last;
  const limiter = new FrameLimiter();
  /** Keys on display in the settings, and the action that waits for a new one */
  let editing: LayoutId = 'keyboard', asking: Action | null = null;
  /** Whose menu is open: the seat at this screen, and the device that opened it. null: opened by nobody on purpose, the first one to press something gets it. */
  let menuOf: { seat: number; by: Device } | null = null;
  /** The name that travels along while a player tries out devices, and what the current one was called before */
  let lent: { seat: number; name: string; device: Device; before: string } | null = null;
  /** Fullscreen has been there since the page was loaded, or was offered: see fillOnce() */
  let filled = false;
  const debugEl = document.getElementById('debug')!, closeButton = document.getElementById('close')!, codeInput = document.getElementById('codeInput') as HTMLInputElement;

  // ── Going back ───────────────────────────────────────────────────

  /** What the question on the screen is about. quit: the app, last: it could not end itself, stop: a run that could go on after the goal, others: the same for other characters, all: online, where it ends for everybody, table: the seats of everybody at this screen */
  let question: 'quit' | 'last' | 'leave' | 'stop' | 'others' | 'all' | 'table' = 'quit', askedFrom: Screen = 'title';
  /** Whoever of several has gone back at the cards. Their own card asks them, the others are not disturbed. */
  const leaving = new Set<Device>();
  ui.leaving = (d) => leaving.has(d);
  const gesture = new BackGesture({ back: goBack, stays: stay }, { watches: isHandheld(), off: isApp() || !!company });
  /** Going back never leaves the game, a lobby, a run or a seat without this question */
  function ask(what: Exclude<typeof question, 'last'>): void {
    question = what;
    askedFrom = mode;
    setMode('ask');
    if (what === 'quit') gesture.release(); // whoever goes back now means it
  }
  function stay(): void {
    if (mode !== 'ask') return;
    setMode(askedFrom);
    gesture.guard();
  }
  function quit(): void {
    gesture.leave();
    setTimeout(() => { if (mode === 'ask') question = 'last'; }, QUIT_MS);
  }
  /** Leaves an online game, but not without a question while others are in it */
  const othersHere = () => !!net && net.seats.some((s, i) => !isOpen(s) && !net!.own.includes(i));
  /** One step back: what lies on top first, then the menu */
  function goBack(): void {
    if (mouseInfo.close() || padMenu.stepBack() || touchView.closePanels()) return;
    if (inputs.asking) { inputs.cancel(); return; }
    const { activeElement } = document;
    if (activeElement instanceof HTMLInputElement && activeElement !== codeInput) { activeElement.blur(); return; }
    steps[mode].back();
  }

  /** The menu of a running game, whatever is open in it. A question that was asked from there belongs to it. */
  const pauses = (m: Screen) => PAUSED.has(m) || (m === 'ask' && PAUSED.has(askedFrom));
  const inPause = () => pauses(mode);
  /** Who holds a button for everybody right now, and since when these buttons are where they are */
  const holds = new Map<Device, Hold>(), settling = new Settling();
  const setMode = (m: Screen) => {
    inputs.cancel();
    // A name being typed is kept, and the keys go back to the game
    padMenu.close();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    // Whichever way it is left, the game gets its sound back
    if (mode === 'soundlab' && m !== mode) soundLab.close();
    if (!pauses(m)) { menuOf = null; lent = null; }
    leaving.clear();
    holds.clear();
    settling.reset();
    // Coming back nobody is ready. Whoever has only been asked something was never away.
    if (m === 'setup' && mode !== 'ask') chose.clear();
    mode = m;
    ui.show(m);
    document.body.classList.toggle('closable', !!steps[m].menu);
  };
  const playing = () => !demo;
  /** The game stands still. Online the server decides that. */
  const held = () => playing() && (net ? !!net.pause : inPause() || mode === 'sort' || startsIn > 0);
  /** Lab runs are for trying things out: they never count as a record and are nothing to keep. */
  const isLabRun = () => sim.lab !== null;
  const inCalm = (ears: { x: number; y: number } | null) => { const calm = calms(sim); return !!ears && calm.length > 0 && paceAt(calm, ears.x, ears.y) < 1; };
  const locals = (): LocalPlayer[] => (net ? joined.slice(0, net.own.length).map((device, i) => ({ pid: net!.own[i]!, device })) : joined.map((device, pid) => ({ pid, device }))).filter((l) => l.device !== NOBODY);

  // ── Names ────────────────────────────────────────────────────────

  // Remembered per device
  const nameKey = (d: Device) => `name.${d.id}`;
  const deviceName = (d: Device) => cleanName(d instanceof Awaited ? d.called : store.get(nameKey(d)));
  const profile = (d: Device): Profile => ({ name: deviceName(d), device: d.kind });
  const rename = (d: Device, name: string) => store.set(nameKey(d), cleanName(name));
  /** Tells the others about a new name or device */
  function sendProfile(d: Device): void {
    const own = locals().find((l) => l.device === d);
    if (net && own) net.send({ t: 'profile', pid: own.pid, profile: profile(d) });
  }
  ui.deviceName = deviceName;
  ui.forArena = () => (net?.settings ?? settings).mode === 'arena';
  names.of = (pid) => (company && !away ? called[pid] ?? '' : net ? net.profiles[pid]?.name ?? '' : joined[pid] ? deviceName(joined[pid]) : '');

  // ── Whose controller it is ───────────────────────────────────────

  /** Since the page was loaded again, see sorting.ts. What comes after everybody was asked, and since when somebody is. */
  let sorting: Sorting | null = null, sorted: Screen = 'game', sortSince = 0;
  const keptOf = (d: Device): Kept => ({ id: d.id, kind: d instanceof Pad || d instanceof Awaited ? d.make : '', name: deviceName(d) });
  /** Who sat here before the page was loaded. Saved by an older version there are only numbers. Null if that cannot be used. */
  function seatsOf(kept: unknown): Device[] | null {
    if (!Array.isArray(kept)) return null;
    const all = kept.map((k: string | Partial<Kept>): Device | null => {
      const { id, kind, name } = typeof k === 'string' ? { id: k } as Partial<Kept> : k ?? {};
      const d = typeof id === 'string' ? inputs.device(id) : null;
      return d instanceof Pad ? new Awaited(d.id, typeof kind === 'string' ? kind : '', cleanName(typeof name === 'string' ? name : store.get(nameKey(d)))) : d;
    });
    const ids = all.map((d) => d?.id);
    return all.some((d) => !d) || new Set(ids).size !== ids.length ? null : all as Device[];
  }
  function beginSorting(seats: Device[]): void {
    joined = seats;
    sorting = new Sorting(() => joined, (i, pad) => {
      const { called } = joined[i] as Awaited;
      joined[i] = pad;
      if (called) rename(pad, called); // names are kept by the number of a controller, and that one is new
      sendProfile(pad);
      if (mode === 'sort') { sortSince = performance.now(); sound.ui('ok'); pad.rumble(0.4, 90); }
    });
  }
  /** Where it goes on after loading, once everybody who has to be asked has their controller */
  function goOnWith(m: Screen): void {
    sorted = m;
    sortSince = performance.now();
    if (sorting && sorting.now !== null) { setMode('sort'); return; }
    if (m === 'pause') openMenu(null); else setMode(m);
  }
  const tooEarly = () => performance.now() - sortSince < LATE;
  function skipSort(): void {
    if (mode !== 'sort' || tooEarly()) return;
    sorting!.skip();
    sortSince = performance.now();
    sound.ui('move');
  }
  function sortAgain(): void {
    if (mode !== 'sort' || tooEarly() || !sorting!.done.length) return;
    sorting!.again((i, back) => { joined[i] = back; });
    sortSince = performance.now();
    sound.ui('no');
  }
  /** Before anything else hears of the buttons */
  function sortPads(): void {
    if (!sorting) return;
    const free = inputs.devices.filter((d): d is Pad => d instanceof Pad && d.connected && !joined.includes(d));
    sorting.step(free, mode === 'sort' && !tooEarly());
    if (mode !== 'sort' && !joined.some((d) => d instanceof Awaited)) sorting = null;
  }
  function sortMenu(now: number): void {
    const read = inputs.devices.map((d) => [d, d.menu(now)] as const), knows = (d: Device) => !isPad(d) || joined.includes(d);
    // The upper button of any controller, and going back of those who have theirs already
    const skips = read.some(([, m]) => m.extra);
    if (skips) skipSort();
    if (!skips && read.some(([d, m]) => knows(d) && m.back)) sortAgain();
    const seat = sorting?.now ?? null;
    if (seat === null) {
      // The button is still down when the game is there
      for (const [d] of read) d.hush();
      goOnWith(sorted);
      return;
    }
    const pidAt = (i: number) => net?.own[i] ?? i, chars = (pid: number) => sim.players[pid]?.char ?? toCharacter(net?.chars[pid]);
    ui.sort(pidAt(seat), sorting!.done.map(pidAt), demo ? (pid) => toCharacter(net?.chars[pid]) : chars, lastPad ?? (touch.active ? null : inputs.keyboard), tooEarly());
  }

  // ── People from the lobby ────────────────────────────────────────

  /** By player: who it is, null for bots and for places somebody has left. Only from the lobby. */
  let cast: (string | null)[] = [], called: string[] = [];
  /** Seconds that somebody is away already */
  const awayFor = new Map<string, number>();
  const chosen = new Map<string, CharacterId>();
  /** What the only person at their own device has used last, whatever they came with */
  let handy: Device | null = null;
  const deviceOf = (m: Member): Device => (company?.alone && handy) || inputs.device(m.device)!;
  /** Between two runs everybody has a seat, in the order of the lobby */
  function seatEverybody(): void {
    if (!company) return;
    const all = company.members();
    if (all.length !== joined.length || all.some((m, i) => cast[i] !== m.id)) { cast = all.map((m) => m.id); detailed.clear(); keepCursor(); }
    joined = all.map(deviceOf);
    called = all.map((m) => m.name);
    all.forEach((m, i) => { if (!chosen.has(m.id)) chosen.set(m.id, choice(i)); });
  }
  if (company) ui.visit = (seat) => { const all = company.members(), m = away ? all.find((x) => x.id === net?.people[seat]) : all[seat]; if (away) return m?.choosing ? t.lobby.choosing : ''; return !m || m.there ? '' : m.choosing ? t.lobby.choosing : t.lobby.away; };
  /** Somebody has come, gone or changed places with a bot */
  function recast(): void {
    lookAfterPeople();
    ui.refresh();
    if (mode === 'shop') ui.shop.open(locals());
    saveRun();
  }
  /** In the middle of a run it goes on like online: a bot looks after whoever is away, whoever leaves is out, and whoever comes gets the place of a bot or a new one */
  function followPeople(dt: number): void {
    if (!company) return;
    if (away) { followOwn(away); return; }
    if (demo) { seatEverybody(); return; }
    const all = company.members();
    cast.forEach((id, pid) => {
      const m = all.find((x) => x.id === id);
      if (id && !m) leaveRun(pid);
      if (m) { joined[pid] = deviceOf(m); called[pid] = m.name; }
    });
    if (sim.phase === 'over' || sim.lab) return;
    for (const m of all) if (!cast.includes(m.id)) joinRun(m);
    const nobody = !all.some((m) => m.there);
    if (nobody) pause(null); // nobody would see what the bots do
    for (const m of all) followOne(m, nobody ? 0 : dt);
  }
  /** Controllers that were there in the last frame */
  let plugged: Device[] = [];
  /** On their own device: the server knows who has which place, this screen only who sits here with what */
  function followOwn(visit: Company): void {
    const used = visit.alone ? inputs.devices.find((d) => d instanceof Pad && d.connected && d.busy) : null;
    if (used) handy = used;
    const all = visit.members(), seats = net?.own.length ? net.own.map((pid) => all.find((m) => m.id === net!.people[pid])) : all, before = joined;
    joined = seats.map((m) => (m ? deviceOf(m) : NOBODY));
    if (joined.some((d, i) => d.kind !== before[i]?.kind)) net?.tell(); // the others see what everybody plays with
    if (plugged.some((d) => !d.connected && joined.includes(d))) pause(null);
    plugged = joined.filter((d) => d instanceof Pad && d.connected);
    if (demo) keepCursor();
  }
  function leaveRun(pid: number): void {
    const who = called[pid]!;
    cast[pid] = null;
    joined[pid] = NOBODY;
    if (sim.phase !== 'over') sim.removePlayer(pid);
    ui.toast(t.online.left(who));
    recast();
  }
  function joinRun(m: Member): void {
    const { players } = sim, bot = players.findIndex((p, i) => p.cpu && !p.gone && !cast[i]), free = players.findIndex((p) => p.gone), pid = [bot, free, players.length].find((i) => i >= 0)!;
    if (pid >= MAX_PLAYERS) return;
    if (pid === bot) wake(pid); else sim.addPlayer(pid, chosen.get(m.id) ?? choice(pid));
    while (joined.length < pid) { joined.push(NOBODY); cast.push(null); called.push(''); }
    cast[pid] = m.id;
    joined[pid] = deviceOf(m);
    called[pid] = m.name;
    chosen.set(m.id, sim.players[pid]!.char);
    ui.toast(t.online.joined(m.name));
    recast();
  }
  /** From a bot to a person. What is held down right now does nothing. */
  const wake = (pid: number) => Object.assign(sim.players[pid]!, { cpu: null, ready: false, buttons: BTN_ALL });
  function followOne(m: Member, dt: number): void {
    const pid = cast.indexOf(m.id), p = sim.players[pid];
    if (!p || p.gone) return;
    const away = m.there ? 0 : (awayFor.get(m.id) ?? 0) + dt;
    awayFor.set(m.id, away);
    if (m.there && p.cpu) { wake(pid); ui.toast(t.online.returned(m.name)); recast(); return; }
    if (away <= (sim.phase === 'shop' ? AWAY.shop : AWAY.fight) || p.cpu) return;
    p.cpu = 'normal';
    ui.toast(t.lobby.dropped(m.name));
    recast();
  }

  // ── Characters ───────────────────────────────────────────────────

  /** Everything about this device that the server has to know, see Visit in protocol.ts. null: nobody sits here at the moment */
  function hello(visit: Company): Visit | null {
    const all = visit.members();
    if (!all.length) return null;
    return {
      visit: visit.visit, group: visit.group, settings: net?.seats.length ? net.settings : settings,
      seats: all.map((m, i) => ({ id: m.id, key: m.key, char: choice(i), profile: { name: m.name, device: deviceOf(m).kind, color: m.color } })),
    };
  }

  /** Remembered per seat at this screen, and per person as long as the lobby knows them */
  const choice = (i: number) => chosen.get(cast[i] ?? '') ?? toCharacter(store.get(`char${i}`));
  const choices = () => joined.map((_, i) => choice(i));
  /** Left and right while the players get ready, or in the lobby. i counts the players at this screen. */
  function changeCharacter(i: number, step: number): void {
    const pid = mode === 'lobby' ? net?.own[i] : undefined;
    const from = pid === undefined ? choice(i) : toCharacter(net!.chars[pid]);
    const next = CHARACTER_IDS[(CHARACTER_IDS.indexOf(from) + step + CHARACTER_IDS.length) % CHARACTER_IDS.length]!;
    store.set(`char${i}`, next);
    if (cast[i]) chosen.set(cast[i], next);
    if (pid !== undefined) net!.choose(pid, next);
    sound.ui('move');
  }

  // ── Ready, where everybody chooses ───────────────────────────────

  /** Before a local game: who has chosen, by person, or by device without the lobby. Online the server knows, see Room.missing. */
  const chose = new Set<string>();
  const choosing = () => mode === 'setup' || mode === 'lobby';
  const whoIs = (i: number) => cast[i] ?? joined[i]!.id;
  /** Nobody waits for somebody whose controller or phone is gone */
  const isHere = (i: number) => (company ? !!company.members().find((m) => m.id === (away ? net?.people[net.own[i]!] : cast[i]))?.there : joined[i]!.connected);
  function isReady(d: Device): boolean {
    const i = joined.indexOf(d);
    return i >= 0 && (mode === 'lobby' && net ? net.ready.has(net.own[i]!) : chose.has(whoIs(i)));
  }
  function setReady(d: Device, on: boolean): void {
    const i = joined.indexOf(d), pid = net?.own[i];
    if (i < 0 || (net && pid === undefined) || isReady(d) === on) return;
    if (on) { chose.add(whoIs(i)); d.rumble(0.4, 90); } else chose.delete(whoIs(i));
    net?.setReady(pid!, on);
  }
  /** Whom the page waits for, by player */
  const missing = (): number[] => (net ? net.missing : joined.flatMap((_, i) => (isHere(i) && !chose.has(whoIs(i)) ? [i] : [])));
  /** Who has the cursor of the menu at this screen and decides what counts for all: whoever leads in the lobby, otherwise the first one here */
  function leader(): Device | null {
    const here = joined.filter((d, i) => d !== NOBODY && isHere(i)), host = company && joined.find((_, i) => (away ? net?.people[net.own[i]!] : cast[i]) === company.host);
    return (host && here.includes(host) ? host : here[0]) ?? null;
  }
  /** In the lobby also a keyboard that belongs to nobody */
  const leads = (d: Device) => d === leader() || (!!company && !isPad(d) && !joined.includes(d));
  /** Whether the buttons of somebody are about their own card, and not about the entry or the bot their cursor is on */
  const atCard = (d: Device) => joined.includes(d) && (ui.menuIndex === 0 || cursorOf !== d);
  /** go: everybody is ready, or the only one there just holds. anyway: whoever leads is ready and may begin without the others. */
  function beginning(): 'go' | 'waits' | 'anyway' {
    const all = missing(), first = leader();
    if (!all.length || (all.length === 1 && joined.length === 1 && (net ? net.own[0] : 0) === all[0])) return 'go';
    return (!net || net.host) && first && isReady(first) ? 'anyway' : 'waits';
  }
  /** Names while there are few of them */
  const waitsFor = () => { const all = missing(); return t.setup.waitsFor(all.length > 2 ? String(all.length) : all.map((pid) => playerName(pid)).join(t.setup.and)); };
  ui.ready = (pid) => (net ? net.ready.has(pid) : !!joined[pid] && isReady(joined[pid]));
  ui.atCard = atCard;
  /** The button that confirms, at the own card: it never changes the choice. Whoever was the last one just keeps holding, whoever leads presses once more to go ahead. */
  function confirmCard(d: Device): void {
    const again = isReady(d);
    setReady(d, true);
    sound.ui(again && missing().length && beginning() !== 'anyway' ? 'no' : 'ok');
    if (!missing().length || (again && leads(d) && beginning() === 'anyway')) hold(d);
  }
  /** The button that goes back takes this away first. True: that was all. */
  function takeBack(d: Device): boolean {
    if (!isReady(d)) return false;
    setReady(d, false);
    if (cursorOf === d) ui.menuIndex = 0;
    sound.ui('move');
    return true;
  }
  /** A click or a tap on the button that begins */
  function tapBegin(): void {
    // Whoever is the only one here may click for the controller they play with
    const said = beginning(), d = joined.find((x) => x === pointer()) ?? (joined.length === 1 ? joined[0] : null), was = !d || isReady(d);
    if (d) setReady(d, true);
    if (!missing().length || (said === 'anyway' && was && (!d || leads(d)))) { pick(0); return; }
    sound.ui(was ? 'no' : 'ok');
  }
  /** The server hears who of this screen is gone */
  function followGone(): void {
    if (net && mode === 'lobby') joined.forEach((_, i) => { const pid = net!.own[i]; if (pid !== undefined) net!.setGone(pid, !isHere(i)); });
  }

  // ── The two pages of a card ──────────────────────────────────────

  /** Only a view, so it stays at this screen: the devices whose card shows the details, and whether the card of the nth bot does */
  const detailed = new Set<Device>(), botDetails: boolean[] = [];
  ui.detailed = (who) => (typeof who === 'number' ? !!botDetails[who] : detailed.has(who));
  function turnPage(who: Device | number): void {
    if (typeof who === 'number') { botDetails[who] = !botDetails[who]; return; }
    if (!detailed.delete(who)) detailed.add(who);
  }
  /** The button for details: the own card, or that of the bot the cursor is on */
  function pageButton(d: Device, m: MenuInput): void {
    if (!m.details) return;
    const bot = busyWithBot(d) ? cursorAtBot() : -1;
    if (bot >= team().length) return; // at the button for another one
    turnPage(bot < 0 ? d : bot);
    sound.ui('move');
  }
  /** The card a player is at: their own, or that of the bot the cursor is on */
  const cardOf = (d: Device) => (busyWithBot(d) && cursorAtBot() < team().length ? '.slot.bot.cur' : `.slot:has([data-device="${d.id}"])`);
  /** The right stick or its keys move the details of that card */
  function scrollCard(d: Device, m: MenuInput): void {
    if (m.scroll) document.querySelector(`#${mode === 'lobby' ? 'lobbySeats' : 'slots'} ${cardOf(d)} .exact`)?.scrollBy(0, m.scroll * SCROLL_SPEED);
  }
  /** Whoever comes next to a seat starts with the overview */
  function forgetPages(): void {
    for (const d of detailed) if (!joined.includes(d)) detailed.delete(d);
    botDetails.length = Math.min(botDetails.length, team().length);
  }

  /** Whose values and keys the info box shows. Before a game: what the chosen character starts with. */
  function owner(pid: number): Owner | null {
    const labels = locals().find((l) => l.pid === pid)?.device.labels;
    if (!playing()) {
      const char = team()[openSeats().indexOf(pid)]?.char ?? (net ? toCharacter(net.chars[pid]) : choice(pid));
      return { gear: starter(char), labels, wave: 0, through: ui.forArena() ? arenaShare(char, Math.max(2, fighters()), 1) : undefined };
    }
    const gear = sim.players[pid];
    return gear ? { gear, labels, wave: sim.wave, through: shareOf(sim, gear) } : null;
  }
  const mouseInfo = new InfoBox((ref) => describe(ref, owner));

  // ── Controllers in menus ─────────────────────────────────────────

  /** The controller used last, the hints show what is printed on it */
  let lastPad: Pad | null = null;
  const pidOf = (d: Device) => locals().find((l) => l.device === d)?.pid ?? 0;
  /** Whether this device can turn to the details and back right now */
  function turnsPage(d: Device): boolean {
    switch (mode) {
      case 'setup': case 'lobby': return joined.includes(d) && !(busyWithBot(d) && cursorAtBot() >= team().length);
      case 'shop': return joined.includes(d) && ui.shop.hasDetails(pidOf(d));
      default: return false;
    }
  }
  const padMenu = new PadMenu({
    turns: turnsPage,
    describe: (ref) => describe(ref, owner),
    sound: (k) => sound.ui(k),
    colour: (d) => PLAYER_CSS[pidOf(d)]!,
    crowded: () => locals().length > 1,
    scope: (d) => {
      switch (mode) {
        // On the card of a bot it is about that one
        case 'setup': case 'lobby': return joined.includes(d) ? cardOf(d) : '';
        case 'shop': return joined.includes(d) ? `.col[data-p="${pidOf(d)}"]` : '';
        case 'pause': case 'over': return '#players';
        case 'catalogue': return '#catalogue .entries';
        case 'game': return '#lab,#showcase';
        default: return '';
      }
    },
  });
  ui.ownerOf = owner;
  ui.typing = (d) => padMenu.keyboardOf(d);
  /** Nobody plays with the real keyboard, so it may help with typing */
  const keysFree = () => !joined.includes(inputs.keyboard);
  /** Into the field of the own card. Controllers get a keyboard on the screen there. */
  function typeName(d: Device): void {
    const field = () => document.querySelector<HTMLInputElement>(`#${mode === 'lobby' ? 'lobbySeats' : 'slots'} input[data-device="${d.id}"]`);
    if (!isPad(d)) { field()?.select(); return; }
    const text = deviceName(d);
    padMenu.type(d, { field, text, max: NAME_LENGTH, keys: keysFree() && !touch.active, done: (name) => { rename(d, name ?? text); sendProfile(d); } });
  }
  /** The note of a card in the lab */
  function typeNote(d: Device, input: HTMLInputElement): void {
    const k = input.dataset.k!, text = input.value, write = (note: string) => showcase.note(k, note);
    const field = () => document.querySelector<HTMLInputElement>(`#showcase input[data-k="${k}"]`);
    document.getElementById('showcase')!.append(padMenu.type(d, { field, text, max: NOTE_LENGTH, preview: true, keys: keysFree() && !touch.active, change: write, done: (note) => write(note ?? text) }).root);
  }
  /** The note in the sound lab. The real keyboard writes into the field itself. */
  function typeSoundNote(d: Device, input: HTMLInputElement, write: (note: string) => void): void {
    if (!isPad(d)) { input.focus(); return; }
    const text = input.value;
    input.after(padMenu.type(d, { field: () => input, text, max: NOTE_LENGTH, preview: true, keys: keysFree() && !touch.active, change: write, done: (note) => write(note ?? text) }).root);
  }
  const codeKeys = document.getElementById('codeKeys')!, codeFocus = new Focus(() => [...document.querySelectorAll<HTMLElement>('#code button')].filter(isShown), { wrap: true });
  const CODE_ROW = 8; // as many columns as in seats.css
  codeKeys.innerHTML = Array.from({ length: Math.ceil(CODE_ALPHABET.length / CODE_ROW) }, (_, y) => `<div>${[...CODE_ALPHABET.slice(y * CODE_ROW, (y + 1) * CODE_ROW)].map((c) => `<button tabindex="-1" data-c="${c}">${c}</button>`).join('')}</div>`).join('');

  /** The buttons that do something else than playing while no menu is open */
  function inFight(now: number): void {
    if (net?.pause) { confirmPause(inputs.devices, (d) => d.menu(now)); return; }
    if (startsIn <= 0) { operatePanels(now); return; }
    for (const d of inputs.devices) d.menu(now); // what is pressed before a round does nothing later
  }
  /** The panels of the lab, while the game goes on */
  function operatePanels(now: number): void {
    if (demo || !sim.lab) return;
    for (const d of joined) if (isPad(d) && d.pagePressed()) padMenu.operate(d);
    const d = padMenu.operator;
    if (d) padMenu.panel(padMenu.take(d, d.menu(now)), (step) => showcase.turn(step), (field) => typeNote(d, field));
  }

  type Hint = readonly [readonly string[], string];
  /** The right stick, as long as one of these is longer than its room */
  const scrolls = (what: string): Hint[] => ([...document.querySelectorAll(what)].some(canScroll) ? [[[t.keys.rightStick], t.hints.scroll]] : []);
  /** Where the cursor of a player is on the overview decides what the buttons do: in the menu, at a bot, at the button for another one */
  function atOverview(d: Pad): Hint[] {
    const h = t.hints, name: Hint = [[d.sign('extra')], h.name], rename = company ? [] : [name], page = (who: Device | number): Hint => [[d.sign('details')], ui.detailed(who) ? h.overview : h.details], sides = (what: string): Hint => [['ArrowLeft', 'ArrowRight'], what], confirm = (what: string): Hint => [[d.sign('confirm')], what], text = scrolls(`.screen ${cardOf(d)} .exact`);
    if (busyWithBot(d)) return cursorAtBot() < team().length ? [sides(h.character), page(cursorAtBot()), ...text, confirm(h.skill), [[d.sign('extra')], h.remove]] : [confirm(t.setup.addBot)];
    // Somebody else is at the bots: up and down take the cursor from there
    const first = leads(d), ready = isReady(d), at = entries()[ui.menuIndex], turns = ready ? [] : [sides(h.character)];
    if (onCard()) return [...(ready ? [] : [confirm(t.shop.ready)]), ...(first ? [[['ArrowUp', 'ArrowDown'], h.menu] as const] : []), ...turns, page(d), ...text, ...rename];
    // What has to be held says so itself
    const does = atCard(d) ? (ready ? [] : [confirm(t.shop.ready)]) : at && forAll.has(at) ? [] : [confirm(at && changing.has(at) ? h.change : h.select)];
    return [...does, ...turns, page(d), ...text, ...rename, ...(first && botEntries().length ? [[['ArrowUp'], h.bots] as const] : [])];
  }
  /** What the buttons of this controller do right now. Only what works at the moment. */
  function hints(d: Pad): Hint[] {
    const h = t.hints, on = (b: MenuButton, what: string): Hint => [[d.sign(b)], what], sides = (what: string): Hint => [['ArrowLeft', 'ArrowRight'], what];
    const info = padMenu.canLook(d) ? [on('details', turnsPage(d) ? h.infoHeld : h.info)] : [];
    if (padMenu.keyboardOf(d)) return [on('confirm', h.type)];
    if (padMenu.isLooking(d)) return [[['ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight'], h.look], on('back', h.close)];
    if (inputs.asking) return [on('start', h.cancel)];
    if (leaving.has(d)) return [on('confirm', t.ask.stay), on('extra', t.ask.giveUp)];
    const chosen = entries()[ui.menuIndex], selects = chosen && forAll.has(chosen) ? [] : [on('confirm', h.select)]; // what has to be held says so itself
    const own = joined.includes(d), acts = inPause() && !demo ? hands().includes(d) || (!menuOf && seatFor(d) >= 0) : own || demo;
    switch (mode) {
      case 'title': return [on('confirm', changing.has(entries()[ui.menuIndex]!) ? h.change : h.select)];
      case 'setup': return own ? [...atOverview(d), ...(busyWithBot(d) ? [on('back', h.self)] : isReady(d) ? [on('back', h.undo)] : mayLeave(d) ? [on('back', joined.length > 1 && !company ? t.setup.leave : h.back)] : []), ...info] : joined.length < MAX_PLAYERS ? [on('confirm', h.join)] : [];
      case 'lobby': return own ? [...atOverview(d), ...(busyWithBot(d) ? [on('back', h.self)] : isReady(d) ? [on('back', h.undo)] : !company && mayLeave(d) ? [on('back', joined.length > 1 ? t.setup.leave : t.online.leave)] : []), ...info] : !company && net?.seats.some(isOpen) ? [on('confirm', h.join)] : [];
      case 'connecting': return [on('back', h.cancel)];
      case 'pads': case 'sort': return []; // says it itself
      case 'soundlab': return [
        soundLab.slides ? sides(h.change) : on('confirm', h.select), [[d.sign('prev'), d.sign('next')], h.section],
        ...(soundLab.judges ? [on('alt', t.soundlab.up), on('extra', t.soundlab.down)] : []), ...scrolls('#soundlab .entries, #soundlab .cards'), on('back', h.back),
      ];
      case 'parts': return [sides(h.change), ...scrolls('#parts .entries'), on('back', h.back)];
      case 'code': return [on('confirm', h.select), ...(letters.length === CODE_LENGTH ? [on('start', t.online.join)] : []), on('back', letters ? h.erase : h.back)];
      case 'catalogue': return [[[d.sign('prev'), d.sign('next')], h.section], [[t.keys.rightStick], h.scroll], ...info, on('back', h.back)];
      case 'shop': return own ? [[[d.sign('prev'), d.sign('next')], h.page], ...scrolls(`.col[data-p="${pidOf(d)}"] .page`), ...(ui.shop.isElsewhere(pidOf(d)) ? [on('back', t.shop.pages.offers)] : []), ...info, on('start', h.menu)] : [];
      case 'game': {
        if (!sim.lab || demo) return [];
        if (padMenu.operator !== d) return own && !padMenu.operator ? [on('page', h.panels)] : [];
        return [on('confirm', h.select), [[d.sign('prev'), d.sign('next')], h.section], ...scrolls('#lab, #showcase .cards'), ...info, on('back', h.toGame)];
      }
      case 'over': return own ? [...selects, ...info] : [];
      default: {
        if (!acts) return [];
        const change = entries()[ui.menuIndex]?.[2];
        return [...(change ? [sides(h.change)] : selects), ...info, on('back', mode === 'pause' ? h.resume : h.back)];
      }
    }
  }
  /** Controllers and the mouse do not get in each other's way */
  function followPads(): void {
    const active = inputs.devices.find((d): d is Pad => d instanceof Pad && d.connected && d.busy);
    if (active) lastPad = active;
    if (active && keysFree()) mouseInfo.sleep();
    if (lastPad && !lastPad.connected) lastPad = null;
    const all = inputs.devices.filter((d): d is Pad => d instanceof Pad);
    // The lobby knows whose controller it is before anything was pressed on it, so its signs are there from the first picture on
    ui.pad = lastPad ?? all.find((d) => d.connected) ?? (company && all.find((d) => d.profile.model !== 'unknown')) ?? null;
    padMenu.update();
    const guided = lastPad ?? (company && ui.pad);
    ui.guide(guided && (joined.some(isPad) || !joined.length || (demo && !SEATED.has(mode))) ? hints(guided) : null);
  }

  // ── Starting and leaving games ───────────────────────────────────

  function newSim(players: number, prepare?: (s: Sim) => void, setup?: Partial<GameSetup>): void {
    const s = Number(query.get('seed')) || (Math.random() * 2 ** 31) | 0, next = new Sim(s, players, setup);
    prepare?.(next);
    showSim(next, s);
  }
  /** With computer players on the team the camera stays with the people */
  function lookAfterPeople(): void {
    renderer.focus = sim.players.some((p) => p.cpu) ? new Set(sim.players.filter((p) => !p.cpu).map((p) => p.id)) : null;
  }
  function showSim(next: Sim, nextSeed: number): void {
    sim = next;
    seed = nextSeed;
    bots = new Bots(seed);
    lookAfterPeople();
    renderer.reset(sim);
    inputs.keyboard.aimByKeys();
    acc = 0;
    counted = warned = startsIn = beat = 0;
  }
  function startDemo(): void {
    waveEnd.stop();
    demo = true;
    newSim(DEMO.players);
    show = beginDemo(sim);
  }
  /** Ends whatever is going on, the demo runs behind the menus again */
  function endGame(): void {
    net?.leave();
    net = null;
    waiting = [];
    // Whoever has not come back with their controller has no seat for the next game
    sorting = null;
    joined = joined.filter((d) => !(d instanceof Awaited));
    settings = storedSettings(); // those of an online game may have been somebody else's
    ui.status(null);
    startDemo();
    seatEverybody();
  }
  /** Whoever has just played keeps their seat for the next game */
  function title(): void {
    endGame();
    setMode('title');
  }
  /** The run is over, and everybody can choose again. Seats, characters, bots and options stay as they were. */
  function chooseOthers(): void {
    forgetRun();
    endGame();
    setMode('setup');
  }
  /** Asks first if the run could still go on */
  function wantOthers(by?: Device): void {
    if (sim.phase !== 'over') ask(net ? 'all' : 'others'); else playOthers(by);
  }
  /** Online the server leads everybody back to the lobby */
  function playOthers(by?: Device): void {
    if (net) net.send({ t: 'lobby', pid: net.own[Math.max(0, by ? seatFor(by) : menuSeat())]! }); else chooseOthers();
  }
  /** Online the run belongs to everybody: the host decides, after a defeat anybody. In the lab characters are changed without it. */
  const othersEntry = (): Entry[] => (isLabRun() || (net && !net.host && sim.phase !== 'over') ? [] : [[t.menu.others, wantOthers]]);
  const isInvited = () => invited.length === CODE_LENGTH;
  /** Where online games begin, also after one that did not come about */
  function openOnlineMenu(at: Entry): void {
    setMode('online');
    ui.menuIndex = entries().indexOf(at);
  }
  /** Back from the attempt to get into a game. The cursor is on what was tried. */
  function stopConnecting(): void {
    if (company) { company.leave(); return; }
    endGame();
    openOnlineMenu(attempt);
  }
  /** How many would take part. The arena needs two. */
  const fighters = () => (net ? net.seats.filter((s) => s !== 'empty').length : Math.max(1, joined.length) + team().length);
  const lonely = () => (net?.settings ?? settings).mode === 'arena' && fighters() < 2;
  /** Instead of an empty match: says what is missing and offers a bot */
  function needSomebody(): void {
    sound.ui('no');
    ui.toast(t.arena.needTwo, true);
    if (mode === 'over' || !botEntries().length) return;
    cursorOf = leader();
    ui.menuIndex = entries().length - 1;
  }
  /** Online again with the same people, or from the lobby */
  function startOnline(): void {
    if (lonely()) { needSomebody(); return; }
    fillOnce();
    net?.send({ t: 'start' });
  }
  function startLocal(): void {
    // The stress test and the autoplayer start right away and without extras
    const plain = stress > 0 || autoplay;
    if (!plain && lonely()) { needSomebody(); return; }
    if (!plain) fillOnce();
    seatEverybody();
    demo = false;
    match = newMatch();
    const mates = plain ? [] : team(), asleep = company?.members().map((m) => !m.there) ?? [];
    const enlist = (s: Sim) => {
      mates.forEach((b, i) => { s.players[joined.length + i]!.cpu = b.skill; });
      if (asleep.includes(false)) asleep.forEach((is, i) => { if (is) s.players[i]!.cpu = 'normal'; });
    };
    newSim(joined.length + mates.length, enlist, { characters: [...choices(), ...mates.map((b) => b.char)], friendlyFire: !plain && settings.friendlyFire, ...(plain ? {} : { mode: settings.mode, rounds: settings.rounds, difficulty: settings.difficulty, fields: settings.fields, theme: THEME ?? settings.theme }) });
    sim.endless = plain;
    if (stress) {
      sim.god = true;
      sim.toSpawn = 0;
      while (sim.zn < stress) {
        const x = 40 + Math.random() * 2320, y = 40 + Math.random() * 1520;
        if (!sim.map.isSolid(x, y)) sim.spawnZombie([0, 0, 0, 1, 2, 3, 4][(Math.random() * 7) | 0]!, x, y, 0);
      }
    }
    sound.ui('start');
    sound.tracks.rewind();
    shopWave = 0;
    setMode('game');
    saveRun();
  }
  function startLab(characters = choices()): void {
    fillOnce();
    demo = false;
    newSim(joined.length, openLab, { characters });
    sound.ui('start');
    setMode('game');
  }
  /** code: null for a new game, and in a visit. token: this page has a place there already */
  function goOnline(code: string | null, token = ''): void {
    if (code && !token && !autoplay) fillOnce(); // whoever joins does not tap again when the host starts
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
    waiting = [];
    attempt = code ? joinGame : createGame;
    let hosting = false;
    const score = query.has('score') ? Number(query.get('score')) : undefined;
    const game: NetGame = new NetGame(connection({ url, build: __BUILD__, direct: direct && !query.has('server'), lag: Number(query.get('lag')) || 0, score }), {
      seats: () => {
        while (waiting.length && joined.length < game.own.length) joined.push(waiting.shift()!);
        if (!game.seats.some(isOpen)) waiting = [];
        if (away) hosting &&= game.host; // whoever was the host may have changed something meanwhile
        if (game.host && !hosting) {
          hosting = true;
          // Whoever creates a game brings their settings along, whoever takes over later goes on with those of the game
          if (code || away) settings = game.settings; else game.send({ t: 'settings', settings });
        }
        renderer.focus = game.sim && !demo ? new Set(game.own) : null;
        ui.refresh();
        if (away) paint(game.profiles.map((p) => p.color)); else gesture.address(`${location.pathname}${location.search}#${game.code}`);
        if (mode === 'connecting') goOnWith('lobby');
      },
      run: (s) => {
        forgetRun();
        const begins = demo;
        demo = false;
        sim = s;
        match = game.match;
        warned = beat = 0;
        renderer.reset(s);
        inputs.keyboard.aimByKeys();
        renderer.focus = new Set(game.own);
        shopWave = 0;
        sound.ui('start');
        sound.tracks.rewind();
        if (begins || !inPause()) goOnWith('game');
      },
      lobby: (lost) => {
        if (lost) ui.toast(t.online.errors.closed, true);
        startDemo();
        releaseKeys();
        reopenedAt = performance.now();
        goOnWith('lobby');
      },
      notice: (kind, pid) => {
        ui.toast((kind === 'dropped' && game.sim?.arena ? t.arena : t.online)[kind as 'dropped'](names.of(pid) || t.hud.player(pid + 1)));
        // Somebody has ended our pause: the menu goes with it, otherwise it would ask for the next one
        if (kind === 'continued' && !demo && inPause()) setMode('game');
      },
      status: (s) => {
        // Before anybody was in, the whole screen says that it is being tried
        const lines: Record<typeof s, string | null> = {
          connected: null,
          stalled: t.online.stalled,
          reconnecting: mode === 'connecting' ? null : t.online.reconnecting,
          full: t.lobby.full,
        };
        ui.status(lines[s]);
      },
      end: (error) => {
        if (away) { endVisit(error); return; }
        const stays = error === 'idle' || error === 'refused';
        if (!stays) ui.toast(t.online.errors[error], true);
        sound.ui('no');
        // The newer page goes back there by itself
        if (error === 'version') keepPlace();
        net = null;
        if (error === 'notFound' || error === 'lost' || error === 'closed' || error === 'idle') { invited = ''; gesture.address(location.pathname + location.search); }
        // Nobody may be looking right now, so this waits for them
        if (stays) { endOnline(error); return; }
        if (mode === 'connecting') stopConnecting(); else title();
      },
    });
    net = game;
    game.setHidden(document.hidden);
    setMode('connecting');
    ui.connecting(null);
    if (away) { away.onChange(() => game.tell()); game.visit(() => hello(away)); return; }
    const profiles = joined.map(profile);
    if (token) { game.resume(token, code ?? '', joined.length, choices(), profiles); return; }
    if (code) { game.join(code, joined.length, choices(), profiles); return; }
    game.create(joined.length, choices(), profiles);
  }
  /** The place in an online game waits for this page while it is loaded again. Only written down while it is not looked at: a copy of the page gets a place of its own. */
  const PLACE = 'rotbox.place';
  function keepPlace(gone = true): void {
    if (!net) return;
    if (gone && net.place?.code) sessionStorage.setItem(PLACE, JSON.stringify({ ...net.place, devices: joined.map(keptOf) }));
    else sessionStorage.removeItem(PLACE);
  }
  /** Returns whether there is one to go back to */
  function takePlace(): boolean {
    const kept = sessionStorage.getItem(PLACE);
    sessionStorage.removeItem(PLACE);
    try {
      const { code, token, devices } = JSON.parse(kept ?? '{}') as { code?: string; token?: string; devices?: unknown };
      const seats = seatsOf(devices);
      if (company || !token || !code || code !== invited || !seats) return false;
      beginSorting(seats);
      goOnline(code, token);
      return true;
    } catch { return false; }
  }
  const LOADED = 'rotbox.loaded';
  /** This page is of no use any more, and trying again by itself would not help */
  function endVisit(error: ErrorCode): void {
    net = null;
    // The server is newer: so is the page, once it is loaded again. Only one try for each version, or it might never end.
    if (error === 'version' && sessionStorage.getItem(LOADED) !== __BUILD__) {
      sessionStorage.setItem(LOADED, __BUILD__);
      location.reload();
      return;
    }
    endOnline(error);
  }
  /** Says why until somebody goes back */
  function endOnline(error: ErrorCode): void {
    endGame();
    ui.connecting(t.online.errors[error]);
    setMode('connecting');
  }

  // ── Results for the evening ──────────────────────────────────────

  const newMatch = () => Array.from({ length: 3 }, () => Math.random().toString(36).slice(2)).join('');
  /** Which run this is. Online the server says so, and it is the same on every device. */
  let match = '', told = '';
  /** The lobby hears about a match as soon as it is decided, once */
  function tellResult(): void {
    if (!company || demo || told === match) return;
    const result = resultOf(sim, match, net ? net.people : cast);
    if (!result) return;
    told = match;
    company.result(result);
  }

  // ── The saved run ────────────────────────────────────────────────

  /** In the lobby a run belongs to the visit, the one of this browser is left alone */
  const RUN = company ? 'visit' : 'run';
  /** Keeps a local run in the browser, so that it survives a reload */
  function saveRun(): void {
    if (throwaway || demo || net || isLabRun()) return;
    if (sim.phase === 'over') { forgetRun(); return; }
    try {
      store.set(RUN, JSON.stringify({ seed, ...(company ? { visit: company.visit, cast, match } : { devices: joined.map(keptOf) }), sim: saveSim(sim) }));
    } catch {
      forgetRun(); // storage is full: rather no save than an outdated one
    }
  }
  function forgetRun(): void {
    if (!throwaway) store.remove(RUN);
  }
  /** Brings the saved run back, paused. False if there is none that can be used. */
  function restoreRun(): boolean {
    try {
      const run = JSON.parse(store.get(RUN) ?? 'null');
      const saved = loadSim(run?.sim);
      if (!saved || saved.phase === 'over' || typeof run.seed !== 'number') return false;
      saved.map.recognise({ theme: 'yard', seed: run.seed >>> 0 });
      if (company) return restoreVisit(run, saved);
      const devices = seatsOf(run.devices);
      // People come first, then the computer players
      const people = saved.players.filter((p) => !p.cpu).length;
      if (devices?.length !== people || saved.players.slice(0, people).some((p) => p.cpu)) return false;
      demo = false;
      beginSorting(devices);
      shopWave = 0; // resuming in the shop has to build it again
      showSim(saved, run.seed);
      if (touch.active) takeSeatByTouch();
      goOnWith('pause');
      return true;
    } catch {
      return false;
    }
  }
  /** The page was loaded again. Whoever has left meanwhile goes in followPeople(). */
  function restoreVisit(run: { visit?: unknown; cast?: unknown; match?: unknown; seed: number }, saved: Sim): boolean {
    const all = company!.members();
    if (run.visit !== company!.visit || !Array.isArray(run.cast) || !run.cast.some((id) => all.some((m) => m.id === id))) return false;
    demo = false;
    match = typeof run.match === 'string' ? run.match : newMatch();
    cast = run.cast.map((id) => (typeof id === 'string' ? id : null));
    joined = cast.map((id) => { const m = all.find((x) => x.id === id); return m ? deviceOf(m) : NOBODY; });
    called = cast.map((id) => all.find((m) => m.id === id)?.name ?? '');
    shopWave = 0;
    showSim(saved, run.seed);
    cast.forEach((id, pid) => { if (id) chosen.set(id, saved.players[pid]!.char); });
    openMenu(null);
    return true;
  }
  function quitRun(): void {
    forgetRun();
    title();
  }
  /** A controller that was unplugged may come back under another number: it takes over the seat of the missing one. */
  function reclaimPads(): void {
    joined.forEach((d, i) => {
      if (!(d instanceof Pad) || d.connected) return;
      const free = inputs.devices.find((x) => x instanceof Pad && x.connected && !joined.includes(x));
      if (free) joined[i] = free;
    });
  }

  // ── Whose menu it is ─────────────────────────────────────────────

  const isPad = (d: Device) => d instanceof Pad;
  /**
   * The seat a device may open the menu for, or take a menu that nobody owns. -1: none. Whoever plays has their own.
   * The seat of a missing controller is looked after by the keyboard and by free controllers. For somebody who plays
   * alone the keyboard always works.
   */
  function seatFor(d: Device): number {
    const seats = locals().map((l) => l.device), own = seats.indexOf(d);
    if (own >= 0 || !d.connected) return own;
    // In the lobby a keyboard that belongs to nobody does what the host does
    if (company && !isPad(d)) return Math.max(0, locals().findIndex((l) => cast[l.pid] === company.host));
    const missing = seats.findIndex((x) => !x.connected);
    return missing < 0 && !isPad(d) && seats.length === 1 ? 0 : missing;
  }
  /** Devices that control the open menu: whoever has the seat, whoever opened it (they may have switched since), and who else acts for the seat */
  function hands(): Device[] {
    if (!menuOf) return [];
    const { seat, by } = menuOf;
    return inputs.devices.filter((d) => d.connected && (d === by || seatFor(d) === seat));
  }
  /** The seat the menu is about: that of the owner, or the only one. -1 while nobody knows. */
  const menuSeat = () => menuOf?.seat ?? (locals().length === 1 ? 0 : -1);
  /** The entry for the device comes and goes with the owner, the cursor stays where it is */
  function setOwner(next: typeof menuOf): void {
    const before = entries().length;
    menuOf = next;
    if (mode === 'pause' && ui.menuIndex > 0) ui.menuIndex = Math.max(1, ui.menuIndex + entries().length - before);
  }
  const claim = (d: Device) => setOwner({ seat: seatFor(d), by: d });
  /** Whoever clicks right now: a finger or the mouse, which belongs to the keyboard */
  const pointer = (): Device => (touch.active ? touch : inputs.keyboard);
  /** The mouse belongs to whoever plays with the keyboard. If nobody does, everybody may click. */
  const mouseSeat = () => { const own = locals().findIndex((l) => l.device === pointer()); return own >= 0 ? own : locals().findIndex((l) => !isPad(l.device)); };
  const mayClick = () => demo || !menuOf || mouseSeat() < 0 || mouseSeat() === menuOf.seat;
  /** Whose presses answer the question for a new key. Whoever holds no such device needs somebody else's. */
  function mayAnswer(d: Device): boolean {
    const own = hands();
    if (demo || !menuOf || own.includes(d) || (!isPad(d) && mayClick())) return true;
    return isPad(d) === (editing === 'pad') && !own.some((x) => isPad(x) === isPad(d));
  }
  /** The menus outside of a game are for everybody, nobody needs a seat there */
  const operators = () => inputs.devices.filter((d) => d.connected);
  const realPads = () => inputs.devices.filter((d): d is Pad => d instanceof Pad && !d.isPhone && d.connected);
  /** Who operates the menus with seats. In the lobby also whoever has come after the end of the run, and a keyboard that belongs to nobody. */
  const seated = () => (company ? [...new Set([...company.members().map(deviceOf), inputs.keyboard])] : joined);

  function enterCode(): void {
    letters = '';
    cursor = 0;
    codeInput.value = '';
    setMode('code');
    // The letters on the screen are enough, the keyboard of a phone would cover the whole window
    if (!touch.active) codeInput.focus();
    codeFocus.set(codeKeys.querySelector('button'));
  }
  function codeLetters(next: string): void {
    letters = codeInput.value = normalizeCode(next);
    cursor = Math.min(letters.length, CODE_LENGTH - 1);
  }
  /** From the keys on the screen. After the last letter only joining is left to do. */
  function addLetter(c: string): void {
    if (letters.length >= CODE_LENGTH) { sound.ui('no'); return; }
    codeLetters(letters + c);
    sound.ui('move');
    if (letters.length === CODE_LENGTH) codeFocus.set(document.getElementById('codeJoin'));
  }
  function submitCode(): void {
    if (letters.length < CODE_LENGTH) { sound.ui('no'); return; }
    codeInput.blur();
    goOnline(letters);
  }

  const act: ShopActions = {
    buy: (pid, index, slot) => (net ? net.send({ t: 'buy', pid, index, slot }) : void sim.buy(pid, index, slot)),
    lock: (pid, index, on) => (net ? net.send({ t: 'lock', pid, index, on }) : void sim.lock(pid, index, on)),
    heal: (pid) => (net ? net.send({ t: 'heal', pid }) : void sim.heal(pid)),
    level: (pid, place, rung) => (net ? net.send({ t: 'level', pid, place, rung }) : void sim.levelUp(pid, place, rung)),
    reroll: (pid) => (net ? net.send({ t: 'reroll', pid }) : void sim.reroll(pid)),
    ready: (pid, on) => (net ? net.send({ t: 'ready', pid, on }) : sim.setReady(pid, on)),
  };

  // ── Menus ────────────────────────────────────────────────────────

  /** by: the device that confirmed, none after a click. change: what left and right do, remove: what the fourth button does */
  type Entry = [label: string, run: (by?: Device) => void, change?: (step: number) => void, remove?: () => void];
  const onOff = (b: boolean) => (b ? t.menu.on : t.menu.off);
  function storedSettings(): MatchSettings {
    try {
      return fromDevice(JSON.parse(store.get('setup') ?? 'null'));
    } catch {
      return fromDevice(null);
    }
  }
  function changeSettings(next: MatchSettings): void {
    settings = next;
    store.set('setup', JSON.stringify(forDevice(next)));
    net?.send({ t: 'settings', settings });
  }
  /** Entries of the overview that confirming changes instead of opening something, the hints say so */
  const changing = new WeakSet<Entry>();
  /** What begins from where everybody chooses a character. A button has to be held for these, everything else is a press, see hold.ts. */
  const forAll = new WeakSet<Entry>();
  function begins(label: string, run: (by?: Device) => void): Entry {
    const sign = (d: Device | null) => d?.sign('confirm') ?? '';
    const says = { go: () => holdLabel(label, sign(holdsHere())), waits: () => holdLabel(waitsFor(), ''), anyway: () => holdLabel(t.setup.anyway, sign(leader())) };
    const e: Entry = [says[beginning()](), run];
    forAll.add(e);
    return e;
  }
  /** Whose button the entries above show: that of the controller in use, otherwise of somebody who sits here and has buttons */
  function holdsHere(): Device | null {
    const pad = lastPad ?? (company ? ui.pad : null), plays = (d: Device) => !SEATED.has(mode) || !!company || !joined.length || joined.includes(d);
    if (pad && plays(pad)) return pad;
    return joined.find((d) => d.kind !== 'touch') ?? (joined.length || touch.active ? null : inputs.keyboard);
  }
  /** What they are held for: with other people, or with more of them who are not ready, nothing of it counts any more */
  let heldFor = '', heldAt = 0, awaited = 0;
  function hold(d: Device): void {
    holds.set(d, new Hold());
    awaited = missing().length;
  }
  /** The button on this page that has to be held, from every card */
  const holdButtons = () => [...document.querySelectorAll<HTMLElement>(`#${mode} .list button:has(> u)`)];
  /** Whoever has held the button for long enough */
  function followHolds(read: Pressed, now: number): Device | null {
    const what = `${mode} ${fighters()}`, ms = now - heldAt;
    heldAt = now;
    if (what !== heldFor || missing().length > awaited) holds.clear();
    heldFor = what;
    for (const [d, hold] of holds) switch (hold.step((read.get(d) ?? IDLE).confirming, ms)) {
      case 'done': holds.clear(); return d;
      case 'short': holds.delete(d); nudge(holdButtons()[0]);
    }
    return null;
  }
  /** Fills the selected button, and keeps clicks away from those that have only just come */
  function drawHolds(now: number): void {
    const all = holdButtons(), share = Math.max(0, ...[...holds.values()].map((h) => h.share));
    settling.look(`${all.map(placeOf).join()} ${beginning()}`, now);
    for (const b of all) {
      fillUp(b, share);
      b.setAttribute('aria-disabled', String(!settling.isOver(now)));
    }
    if (mode === 'over') for (const b of document.querySelectorAll('#overList button')) b.setAttribute('aria-disabled', String(justEnded(now)));
  }
  const setting = (label: string, run: () => void): Entry => { const e: Entry = [label, run]; changing.add(e); return e; };
  /** Not with left and right: those change the own character here */
  const chooseMode = (): Entry => setting(
    `<span class="modes">${MODES.map((m) => `<i class="${m === settings.mode ? 'on' : ''}">${icon('ui', m === 'arena' ? 'swords' : 'dead')}${t.arena.modes[m]}</i>`).join('')}</span>`,
    () => changeSettings({ ...settings, mode: next(MODES, settings.mode, 1) }),
  );
  /** What else there is to choose depends on the mode: in the arena everybody is an enemy anyway */
  const modeOption = (): Entry => (settings.mode === 'arena' ? setting(t.arena.rounds(settings.rounds), () => changeSettings({ ...settings, rounds: next(ARENA.rounds, settings.rounds, 1) })) : friendlyFire());
  /** One press goes to the next one, a click or a finger takes the one it is on, see pointed() */
  const chooseDifficulty = (): Entry => setting(
    `<span class="modes three" data-difficulties>${DIFFICULTIES.map((d) => `<i class="${d === settings.difficulty ? 'on' : ''}">${t.difficulty.names[d]}</i>`).join('')}</span><small class="means">${t.difficulty.means[settings.difficulty]}</small>`,
    () => changeSettings({ ...settings, difficulty: next(DIFFICULTIES, settings.difficulty, 1) }),
  );
  /** Which one of the three lies there. The whole height of the row counts, so that a finger hits it. */
  function pointed(row: HTMLElement, e: MouseEvent): Difficulty | null {
    const all = row.querySelector('[data-difficulties]')?.getBoundingClientRect();
    if (!all || !e.detail) return null;
    const n = Math.floor(((e.clientX - all.left) / all.width) * DIFFICULTIES.length);
    return DIFFICULTIES[Math.max(0, Math.min(DIFFICULTIES.length - 1, n))]!;
  }
  /** What can be chosen for a run or a match, below what kind it is */
  const options = (): Entry[] => (settings.mode === 'arena' ? [modeOption()] : [chooseDifficulty(), chooseMap(), chooseField(), modeOption()]);
  /** These two share a row, see .half */
  const chooseMap = (): Entry => setting(`<span class="half">${t.setup.map}: <span>${t.setup.maps[settings.theme]}</span></span>`, () => changeSettings({ ...settings, theme: next(THEME_CHOICES, settings.theme, 1) }));
  const chooseField = (): Entry => setting(`<span class="half">${t.setup.newMap}: <span>${t.setup.newMaps[settings.fields]}</span></span>`, () => changeSettings({ ...settings, fields: next(FIELD_CHOICES, settings.fields, 1) }));
  const friendlyFire = (): Entry => setting(`${t.setup.friendlyFire}: ${onOff(settings.friendlyFire)}`, () => changeSettings({ ...settings, friendlyFire: !settings.friendlyFire }));

  // ── Bots on the overview of the players ──────────────────────────

  const mayChangeBots = () => !net || net.host;
  /** Seats that people leave to bots. At this screen the first one always waits for a person. */
  const openSeats = () => (net ? net.seats.flatMap((s, i) => (isOpen(s) ? [i] : [])) : Array.from({ length: MAX_PLAYERS }, (_, i) => i).slice(Math.max(1, joined.length)));
  /** The bots that have a seat */
  const team = () => (mayChangeBots() ? settings : net!.settings).bots.slice(0, openSeats().length);
  const setTeam = (next: BotChoice[]) => changeSettings({ ...settings, bots: next });
  const removeBot = (n: number) => { botDetails.splice(n, 1); setTeam(team().filter((_, i) => i !== n)); };
  const changeBot = (n: number, change: Partial<BotChoice>) => setTeam(team().map((b, i) => (i === n ? { ...b, ...change } : b)));
  const stepBot = (n: number, step: number) => changeBot(n, { char: next(CHARACTER_IDS, team()[n]!.char, step) });
  /** With a character nobody has yet, as good as the bot before */
  function addBot(): void {
    const bots = team(), people = net ? net.chars.filter((_, i) => !isOpen(net!.seats[i]!)) : [choice(0), ...choices()];
    if (bots.length >= openSeats().length) return;
    const taken = [...people, ...bots.map((b) => b.char)];
    setTeam([...bots, { char: CHARACTER_IDS.find((c) => !taken.includes(c))!, skill: bots.at(-1)?.skill ?? 'normal' }]);
  }
  /** Come after the menu, but are above it on the screen: up from the first entry leads to them */
  function botEntries(): Entry[] {
    if (!mayChangeBots()) return [];
    const bots = team(), skills = Object.keys(BOT_SKILLS) as BotChoice['skill'][];
    const cards = bots.map((b, n): Entry => ['', () => changeBot(n, { skill: next(skills, b.skill, 1) }), (step) => stepBot(n, step), () => removeBot(n)]);
    return bots.length < openSeats().length ? [...cards, ['', addBot]] : cards;
  }
  /** Entries of the menu itself, without the bots */
  const menuLength = () => entries().length - botEntries().length;
  /** Where the cursor is among them, below 0: in the menu */
  const cursorAtBot = () => ui.menuIndex - menuLength();
  const onCard = () => (mode === 'setup' || mode === 'lobby') && cursorAtBot() >= 0;
  const busyWithBot = (d: Device) => d === cursorOf && onCard();
  /** Milliseconds left for those who were at the bots just now. Pressing back twice, or right after somebody else has taken the cursor, is meant for the bots. */
  const atBots = new Map<Device, number>();
  const mayLeave = (d: Device) => !((atBots.get(d) ?? 0) > 0);
  /** Once per frame. A long frame counts as a short one, otherwise a slow computer would not notice a second press in time. */
  function followBots(now: number): void {
    for (const [d, left] of atBots) atBots.set(d, left - Math.min(50, now - botsSeen));
    botsSeen = now;
    if (cursorOf && onCard()) atBots.set(cursorOf, BACK_AGAIN_MS);
  }
  let botsSeen = 0;
  /** Bots go when people come, and people take their cursor along */
  function keepCursor(): void {
    // Somebody else leads now
    if (ui.menuIndex > 0 && cursorOf && !leads(cursorOf)) ui.menuIndex = 0;
    if (!onCard()) return;
    const last = entries().length - 1;
    if (!botEntries().length || !cursorOf || !joined.includes(cursorOf)) ui.menuIndex = 0;
    ui.menuIndex = Math.min(ui.menuIndex, last);
  }
  function toggleFps(): void {
    showFps = !showFps;
    debugEl.textContent = '';
    store.set('fps', showFps ? '1' : '0');
  }
  function togglePing(): void {
    showPing = !showPing;
    debugEl.textContent = '';
    store.set('ping', showPing ? '1' : '0');
  }
  function toggleDirect(): void {
    direct = !direct;
    store.set('lan', direct ? '1' : '0');
    net?.allowDirect(direct);
  }
  const language = setting('', () => { nextLang(); ui.refresh(); });
  const openSetup: Entry = ['', withPlayer(() => setMode('setup'))], openOnline: Entry = ['', () => setMode('online')], openDev: Entry = ['', () => setMode('dev')];
  const createGame: Entry = ['', withPlayer(() => goOnline(null))], joinGame: Entry = ['', withPlayer(() => { if (isInvited()) goOnline(invited); else enterCode(); })];
  /** Which of the two is on its way */
  let attempt = createGame;
  const openSettings: Entry = ['', () => setMode('settings')], openSteering: Entry = ['', () => setMode('steering')], openKeys: Entry = ['', openControls], openTest: Entry = ['', openPads], openListening: Entry = ['', openSoundLab], openParts: Entry = ['', openGallery], resume: Entry = ['', () => { fillOnce(); setMode('game'); }];
  /** The lobby asks whether only one person goes, or everybody */
  const openLobby: Entry = ['', () => company?.leave()], toLobby = (): Entry[] => (company ? [openLobby] : []);
  const openCatalogue: Entry = ['', () => { setMode('catalogue'); catalogue.open(); }];

  /** Everything this player could switch to: what is there and not in use by somebody else */
  const choosable = (d: Device) => inputs.devices.filter((x) => x === d || (x.connected && !joined.includes(x)));
  /** Another device takes over the seat, also in the middle of a game */
  function changeDevice(i: number, step: number): void {
    const old = joined[i]!, all = choosable(old), next = all[(all.indexOf(old) + step + all.length) % all.length]!;
    giveSeat(i, next);
    next.rumble(0.4, 90);
  }
  function giveSeat(i: number, next: Device): void {
    const old = joined[i]!;
    // The name goes along. Devices that were only passed on the way get back the one they had.
    const name = lent?.seat === i ? lent.name : deviceName(old);
    if (name && lent?.seat === i) rename(lent.device, lent.before);
    lent = { seat: i, name, device: next, before: deviceName(next) };
    if (name) rename(next, name);
    joined[i] = next;
    if (detailed.delete(old)) detailed.add(next);
    sendProfile(next);
    saveRun();
  }
  /**
   * There are only fingers, but the seat belongs to a keyboard that nobody has used: a run saved by a version without
   * touch, or on another day with a keyboard. Without this there would be nothing to play with.
   */
  function takeSeatByTouch(): void {
    if (company) return;
    const i = joined.indexOf(inputs.keyboard);
    if (i >= 0 && !joined.includes(touch) && !inputs.keyboard.used) giveSeat(i, touch);
  }
  function deviceEntry(i: number, label: string): Entry {
    const d = joined[i]!;
    return [`${label}: ${choosable(d).length > 1 ? chooser(d.name) : d.name}`, () => changeDevice(i, 1), (step) => changeDevice(i, step)];
  }
  /** One level up, where the cursor is on the entry that led here */
  function up(to: Screen, from: Entry): void {
    setMode(to);
    ui.menuIndex = Math.max(0, entries().indexOf(from));
  }
  /** Whoever turns back before a game gives up their seat, so nobody takes part without knowing */
  function upToTitle(from: Entry): void {
    if (!company) joined = [];
    up('title', from);
  }
  /** least: so many seats may go without a question */
  const leaveSetup = (least: number) => { if (!company && joined.length > least) ask('table'); else closeSetup(); };
  const closeSetup = () => upToTitle(openSetup), closeOnline = () => upToTitle(openOnline), closeDev = () => up('title', openDev);
  const closeSettings = () => up(!demo ? 'pause' : net ? 'lobby' : 'title', openSettings), closeSteering = () => up('settings', openSteering);
  function closeCatalogue(): void { up('dev', openCatalogue); }
  const openGraphics: Entry = ['', () => setMode('graphics')], openSound: Entry = ['', () => setMode('sound')];
  const closeGraphics = () => up('settings', openGraphics), closeSound = () => up('settings', openSound);
  function changeGraphics(change: Partial<GraphicsSettings>): void {
    graphics = { ...graphics, ...change };
    store.set('graphics', JSON.stringify(graphics));
    renderer.setGraphics(graphics);
  }
  const openTouch: Entry = ['', () => setMode('touch')], openArranging: Entry = ['', () => { setMode('arrange'); arranger.open(); }];
  const closeTouch = () => up('steering', openTouch);
  function closeArranging(): void { up('touch', openArranging); }
  function changeTouch(change: Partial<TouchSettings>): void {
    fingers = { ...fingers, ...change };
    store.set('touch', JSON.stringify(fingers));
    touchView.changed();
  }
  function openControls(by?: Device): void {
    const d = by ?? joined[Math.max(0, menuSeat())];
    if (d && d.kind !== 'touch') editing = d.kind;
    setMode('controls');
  }
  const closeControls = () => up('steering', openKeys);
  /** The controller test, also from the panel of the lab. It leads back to where it was opened. */
  let padsFrom: Screen = 'steering';
  function openPads(): void {
    padsFrom = mode === 'game' ? 'game' : 'steering';
    padTest.open();
    setMode('pads');
  }
  function closePads(by: Pad | null): void {
    up(padsFrom, openTest);
    by?.hush(); // the button that was held does nothing in the game
  }
  /** The sound lab, also from the panel of the lab. It leads back to where it was opened. */
  let listeningFrom: Screen = 'dev';
  function openSoundLab(): void {
    listeningFrom = mode === 'game' ? 'game' : 'dev';
    const { track } = musicScene(performance.now());
    sound.unlock();
    setMode('soundlab');
    soundLab.open(track);
  }
  function closeSoundLab(): void { up(listeningFrom, openListening); }
  function openGallery(): void { setMode('parts'); gallery.open(); }
  function closeGallery(): void { up('dev', openParts); }
  function keepLayout(next: typeof layouts[LayoutId]): void {
    layouts[editing] = next;
    store.set('keys', JSON.stringify(layouts));
  }
  function askKey(action: Action): void {
    const id = editing;
    inputs.ask({
      id,
      from: mayAnswer,
      refuse: () => { sound.ui('no'); ui.toast(t.settings.refused); },
      answer: (key) => {
        asking = null;
        if (key === null) return;
        keepLayout(rebind(layouts[id], action, key));
        sound.ui('ok');
      },
    });
    asking = action;
  }
  function closeOver(): void {
    if (justEnded(performance.now())) return;
    if (net) leaveRoom(); else leaveEnd();
  }
  /** The screen at the end has come by itself: what is pressed now was still meant for the fight, whatever it is pressed with */
  const justEnded = (now: number) => mode === 'over' && now - overAt < LATE;
  /** Out of the screen at the end. At the goal the run could still go on, so there it asks first. */
  function leaveEnd(): void {
    if (net) { leaveGame(); return; }
    if (sim.phase === 'goal') ask('stop'); else quitRun();
  }
  /** Out of an online game by going back */
  function leaveRoom(): void {
    if (company) company.leave(); else ask('leave');
  }
  /** The same by an entry of the menu */
  function leaveGame(): void {
    if (company) { company.leave(); return; }
    if (othersHere()) ask('leave'); else leaveOnline();
  }
  const openPause = () => pause(seatFor(pointer()) >= 0 ? pointer() : null);
  /**
   * One step back from every screen, for the gesture of phones and the back button of browsers. menu: the button in the
   * corner, Escape and the back button of a controller do the same there. corner: only the button does, the others are
   * about the own seat. Elsewhere those have something else to do.
   */
  const steps: Record<Screen, { back: () => void; menu?: true | 'corner' }> = {
    title: { back: () => (company ? company.leave() : ask('quit')) },
    setup: { back: () => leaveSetup(1), menu: 'corner' },
    online: { back: closeOnline, menu: true },
    dev: { back: closeDev, menu: true },
    code: { back: () => up('online', joinGame), menu: true },
    connecting: { back: stopConnecting, menu: true },
    lobby: { back: leaveRoom },
    game: { back: openPause },
    shop: { back: openPause },
    pause: { back: () => setMode('game'), menu: true },
    settings: { back: closeSettings, menu: true },
    graphics: { back: closeGraphics, menu: true },
    sound: { back: closeSound, menu: true },
    steering: { back: closeSteering, menu: true },
    controls: { back: closeControls, menu: true },
    touch: { back: closeTouch, menu: true },
    arrange: { back: closeArranging, menu: true },
    pads: { back: () => padTest.escape(), menu: true },
    soundlab: { back: closeSoundLab, menu: true },
    parts: { back: closeGallery, menu: true },
    catalogue: { back: closeCatalogue, menu: true },
    over: { back: closeOver },
    ask: { back: stay, menu: true },
    sort: { back: sortAgain },
  };

  function entries(): Entry[] {
    language[0] = named(icon('flag', currentLang()), mode === 'title' ? spoken(t.languageShort, `${t.title.language}: ${t.languageName}`) : `${t.title.language}: ${t.languageName}`);
    openSetup[0] = t.title.play;
    openOnline[0] = t.online.title;
    openLobby[0] = t.lobby.back;
    openDev[0] = mode === 'title' ? named(icon('ui', 'flask'), t.dev.title) : t.dev.title;
    createGame[0] = t.online.create;
    joinGame[0] = isInvited() ? t.online.joinInvited(invited) : t.online.joinByCode;
    openSteering[0] = t.steering.title;
    openSettings[0] = t.settings.title;
    openCatalogue[0] = t.catalogue.title;
    openKeys[0] = t.settings.keys;
    openTest[0] = t.pads.title;
    openListening[0] = t.soundlab.title;
    openParts[0] = t.gallery.title;
    resume[0] = t.menu.resume;
    openGraphics[0] = t.graphics.title;
    openTouch[0] = t.touch.title;
    openArranging[0] = t.touch.arrange;
    openSound[0] = t.sound.title;
    switch (mode) {
      // The last two are in the corners, see TITLE_ENTRIES
      case 'title': return company ? [openSetup, openSettings, openLobby, openDev] : [openSetup, openOnline, openSettings, openDev, language];
      case 'setup': return [
        begins(t.setup.go, withPlayer(startLocal)),
        chooseMode(),
        ...options(),
        [t.settings.back, closeSetup],
        ...botEntries(),
      ];
      case 'online': return [createGame, joinGame, [`${t.menu.direct}: ${onOff(direct)}`, toggleDirect], [t.settings.back, closeOnline]];
      case 'dev': return [
        [t.dev.lab, withPlayer(() => startLab())],
        openListening,
        openCatalogue,
        openParts,
        [`${t.menu.fps}: ${onOff(showFps)}`, toggleFps],
        [`${t.menu.ping}: ${onOff(showPing)}`, togglePing],
        [t.settings.back, closeDev],
      ];
      case 'lobby': return [
        begins(t.online.start, startOnline),
        ...(net?.host ? [chooseMode(), ...options()] : []),
        ...(company ? [openSettings, ...toLobby()] : [[canShare() ? either(t.online.copy, t.online.shareLink) : t.online.copy, copyLink], [t.online.leave, leaveOnline]] satisfies Entry[]),
        ...botEntries(),
      ];
      case 'pause': return [
        resume,
        ...(company || menuSeat() < 0 ? [] : [deviceEntry(menuSeat(), t.menu.device)]),
        ...(!company && touch.active && isPhone() && couldFill() ? [[t.menu.fullscreen, fullscreen] satisfies Entry] : []),
        openSettings,
        ...othersEntry(),
        ...outOfRun(),
        ...toLobby(),
      ];
      case 'settings': return [
        openSteering,
        openSound,
        openGraphics,
        ...(net ? [[`${t.menu.direct}: ${onOff(direct)}`, toggleDirect], [`${t.menu.ping}: ${onOff(showPing)}`, togglePing]] satisfies Entry[] : []),
        // Both are up to the lobby, if there is one
        ...(isApp() || company ? [] : [[t.menu.fullscreen, fullscreen] satisfies Entry]),
        ...(company ? [] : [language]),
        [t.settings.back, closeSettings],
      ];
      case 'steering': return [
        // During a game everybody finds their own in the pause menu
        ...(demo && !company ? locals().map(({ pid }, i) => deviceEntry(i, t.settings.plays(ui.name(pid)))) : []),
        openKeys,
        ...(touch.connected && (!company || away) ? [openTouch] : []),
        ...(!company || realPads().length ? [openTest] : []),
        [t.settings.back, closeSteering],
      ];
      case 'touch': {
        const option = (label: string, change: (step: number) => void): Entry => [label, () => change(1), change];
        const toggle = (label: string, k: 'help' | 'second' | 'mirrored'): Entry => [`${label}: ${onOff(fingers[k])}`, () => changeTouch({ [k]: !fingers[k] })];
        return [
          toggle(t.touch.help, 'help'),
          option(`${t.touch.size}: ${chooser(`${fingers.size} %`)}`, (step) => changeTouch({ size: next(SIZES, fingers.size, step) })),
          option(`${t.touch.opacity}: ${chooser(`${fingers.opacity} %`)}`, (step) => changeTouch({ opacity: next(OPACITIES, fingers.opacity, step) })),
          toggle(t.touch.second, 'second'),
          toggle(t.touch.mirrored, 'mirrored'),
          openArranging,
          [t.touch.back, closeTouch],
        ];
      }
      case 'graphics': {
        const option = (label: string, change: (step: number) => void): Entry => [label, () => change(1), change];
        return [
          option(`${t.graphics.limit}: ${chooser(graphics.fps ? `${graphics.fps} FPS` : t.graphics.display)}`, (step) => changeGraphics({ fps: next(FPS_LIMITS, graphics.fps, step) })),
          option(`${t.graphics.resolution}: ${chooser(`${graphics.resolution} % (${renderer.pixels})`)}`, (step) => changeGraphics({ resolution: next(RESOLUTIONS, graphics.resolution, step) })),
          option(`${t.graphics.effects}: ${chooser(t.graphics.levels[graphics.effects])}`, (step) => changeGraphics({ effects: next(EFFECTS, graphics.effects, step) })),
          [`${t.menu.shake}: ${onOff(renderer.shakeOn)}`, () => { renderer.shakeOn = !renderer.shakeOn; store.set('shake', renderer.shakeOn ? '1' : '0'); }],
          [t.settings.back, closeGraphics],
        ];
      }
      case 'sound': {
        const volume = (bus: Bus): Entry => {
          const now = sound.volumes[bus], change = (step: number, wrap = false) => sound.setVolume(bus, stepVolume(now, step, wrap));
          return [`${t.sound[bus]}: ${chooser(`${(now * 100) / VOLUME_STEPS} %`)}`, () => change(1, true), change];
        };
        return [
          volume('music'),
          volume('effects'),
          [`${t.sound.all}: ${onOff(!sound.muted)}`, () => sound.toggle()],
          [t.settings.back, closeSound],
        ];
      }
      case 'controls': {
        const change = (step: number) => { editing = LAYOUT_IDS[(LAYOUT_IDS.indexOf(editing) + step + LAYOUT_IDS.length) % LAYOUT_IDS.length]!; };
        return [
          [`${t.settings.keysFor}: ${chooser(t.devices[editing])}`, () => change(1), change],
          ...actionsOf(DEFAULTS[editing]).map((a): Entry => ['', () => askKey(a)]),
          [t.settings.reset, () => keepLayout(DEFAULTS[editing])],
          [t.settings.back, closeControls],
        ];
      }
      case 'ask': return [
        [t.ask.stay, stay],
        ...(question === 'quit' ? [[t.ask.yes, quit] satisfies Entry] : []),
        ...(question === 'leave' ? [[t.online.leave, leaveOnline] satisfies Entry] : []),
        ...(question === 'stop' ? [[t.menu.toTitle, quitRun] satisfies Entry] : []),
        ...(question === 'table' ? [[t.menu.toTitle, closeSetup] satisfies Entry] : []),
        ...((question === 'others' || question === 'all') && othersEntry().length ? [[t.menu.others, playOthers] satisfies Entry] : []),
      ];
      case 'over': return sim.phase === 'goal' ? atGoal() : [
        [sim.arena ? t.arena.rematch : t.menu.again, () => (net ? startOnline() : startLocal())],
        ...othersEntry(),
        ...outOfRun(),
        ...toLobby(),
      ];
      default: return [];
    }
  }
  /** On their own devices there is only one way out, the one to the lobby */
  const outOfRun = (): Entry[] => (away ? [] : [net ? [t.online.leave, leaveOnline] : [t.menu.toTitle, quitRun]]);
  /** Online only the host decides. Whoever leaves the others behind is asked first: there is nothing else to press. */
  function atGoal(): Entry[] {
    const leave: Entry = away ? openLobby : [net ? t.online.leave : t.menu.toTitle, leaveEnd];
    if (net && !net.host) return [leave];
    return [[t.over.goOn, () => (net ? net.send({ t: 'goOn' }) : sim.goOn())], [t.menu.again, () => (net ? startOnline() : startLocal())], ...othersEntry(), leave, ...(away ? [] : toLobby())];
  }
  /** Below the result while the others wait for the host */
  const goalNote = () => (net && sim.phase === 'goal' ? `${net.host ? t.over.decide : t.over.hostDecides} ${t.shop.timeLeft(net.shopLeft)}` : '');
  /** Whoever confirms takes part. Clicking without anybody there means: play with the keyboard, or by touch after a tap. */
  function withPlayer(run: () => void): (by?: Device) => void {
    return (by) => {
      if (company) { run(); return; } // everybody has a seat already
      joined = joined.filter((d) => d.connected);
      const next = by ?? (joined.length ? null : pointer());
      if (next && !joined.includes(next) && joined.length < MAX_PLAYERS) { joined.push(next); next.rumble(0.4, 90); }
      run();
    };
  }
  /** by: the device, if it was one. Its buttons do nothing in a game that starts or goes on, until they are pressed again. */
  function pick(i: number, by?: Device): void {
    const entry = entries()[i], begun = mode === 'over' || mode === 'ask' || (!!entry && forAll.has(entry));
    sound.unlock(); // a restored run may never have seen the join screen
    sound.ui('ok');
    entry?.[1](by);
    // The button is still down when the game is there
    if (by && (isPad(by) || begun)) by.hush();
  }
  function leaveOnline(): void {
    invited = '';
    gesture.address(location.pathname + location.search);
    if (demo) { endGame(); openOnlineMenu(createGame); } else title(); // out of the lobby it is only one level up
  }
  function copyLink(): void {
    const link = `${location.origin}${location.pathname}#${net?.code ?? ''}`;
    if (touch.active && canShare()) { navigator.share({ title: document.title, url: link }).catch(() => {}); return; } // whoever closes the sheet wants nothing else
    navigator.clipboard?.writeText(link).then(() => ui.toast(t.online.copied), () => ui.toast(link));
  }
  /** The first tap that leads into a game takes the whole screen of a phone. Only once: whoever leaves fullscreen has the button in the pause menu. */
  function fillOnce(): void {
    if (company || filled || !touch.active || !isPhone()) return;
    filled = true;
    if (couldFill()) void fillScreen();
  }
  function fullscreen(): void {
    if (company) return;
    filled = true;
    if (document.fullscreenElement) { void document.exitFullscreen(); return; }
    if (touch.active) void fillScreen().then((ok) => { if (!ok) ui.toast(t.menu.homeScreen, false, 12_000); });
    else document.documentElement.requestFullscreen?.().catch(() => ui.toast(t.menu.noFullscreen));
  }
  /** Whatever somebody holds down right now must not press anything in the menu that opens */
  function releaseKeys(): void {
    for (const d of inputs.devices) d.menu(performance.now());
  }
  /** by: null if nobody opened it on purpose */
  function pause(by: Device | null): void {
    if (mode !== 'game' && mode !== 'shop') return;
    releaseKeys();
    openMenu(by);
  }
  function openMenu(by: Device | null): void {
    setMode('pause');
    menuOf = by && { seat: seatFor(by), by };
  }

  /** Players at this screen who could continue the online pause: not whoever has paused, nor those who operate the open menu */
  function waitingHere(): LocalPlayer[] {
    const busy = hands(), by = net?.pause?.by;
    return by === undefined ? [] : locals().filter((l) => l.pid !== by && l.device.connected && !busy.includes(l.device));
  }
  /** The confirm button continues the pause of somebody else, as soon as the server allows it. */
  function continueFor(pid: number | undefined): void {
    const pause = net?.pause;
    if (!pause || pause.countdown || pid === undefined || pid === pause.by) return;
    if (!pause.wait) net!.send({ t: 'continue', pid });
    sound.ui(pause.wait ? 'no' : 'ok');
  }
  /** What is pressed in a pause does nothing later. Only confirming counts, for every device in the list. */
  function confirmPause(devices: readonly Device[], read: (d: Device) => MenuInput): void {
    for (const d of devices) if (read(d).confirm) continueFor(net?.own[seatFor(d)]);
  }

  /** Somebody else has just ended the run: what is pressed now was meant for the fight, and must neither start a game nor give up a seat */
  const justReopened = () => mode === 'lobby' && performance.now() - reopenedAt < TAP_LOCK_MS;
  /** What every device has pressed in this frame, for the menus */
  type Pressed = ReadonlyMap<Device, MenuInput>;
  /** Escape is no button to start with, on controllers Start is */
  const escapes = (d: Device, m: MenuInput) => m.start && !m.enter && !isPad(d);
  /** The corners are next to each other */
  function titleMenu(read: Pressed): void {
    for (const m of read.values()) {
      const to = Math.min(TITLE_ENTRIES + (m.right ? 1 : 0), entries().length - 1);
      if (!(m.left || m.right) || ui.menuIndex < TITLE_ENTRIES || ui.menuIndex === to) continue;
      ui.menuIndex = to;
      sound.ui('move');
    }
  }
  /** Whoever is asked whether they give up their seat answers that and nothing else. Another button than the one that asked, so pressing twice does nothing. */
  function answerLeaving(read: Map<Device, MenuInput>): void {
    for (const d of [...leaving]) {
      if (!joined.includes(d) || !d.connected) { leaving.delete(d); continue; }
      const m = read.get(d) ?? IDLE;
      read.set(d, IDLE);
      if (m.extra) { giveUpSeat(d); sound.ui('no'); continue; }
      if (m.confirm || m.back || m.start) { leaving.delete(d); sound.ui('move'); }
    }
  }
  function setupMenu(read: Pressed): void {
    for (const [d, m] of read) {
      const i = joined.indexOf(d);
      if (i < 0) {
        if (escapes(d, m)) { leaveSetup(0); return; }
        if (company || !m.join || joined.length >= MAX_PLAYERS) continue;
        joined.push(d);
        m.confirm = false;
        sound.unlock(); sound.ui('ok'); d.rumble(0.4, 90);
        continue;
      }
      if (d.connected && m.back && mayLeave(d) && takeBack(d)) continue;
      if (d.connected && m.back && mayLeave(d)) { sound.ui('no'); if (company || joined.length < 2) { closeSetup(); return; } leaving.add(d); continue; }
      if (company && !d.connected) continue; // they keep their seat
      if (!d.connected) { padMenu.drop(d); joined = joined.filter((x) => x !== d); sound.ui('no'); continue; }
      if (m.extra && !company && !busyWithBot(d)) typeName(d);
      pageButton(d, m);
      scrollCard(d, m);
      if ((m.left || m.right) && !busyWithBot(d) && !isReady(d)) changeCharacter(i, m.right ? 1 : -1);
    }
    keepCursor();
  }
  function lobbyMenu(read: Pressed, game: NetGame): void {
    for (const [d, m] of read) {
      const i = joined.indexOf(d);
      if (i < 0) {
        if (company || !m.join || waiting.includes(d) || !game.seats.some(isOpen)) continue;
        game.send({ t: 'add', char: choice(joined.length + waiting.length), profile: profile(d) });
        waiting.push(d);
        m.confirm = false;
        continue;
      }
      if (m.back && mayLeave(d) && !busyWithBot(d) && takeBack(d)) continue;
      if (!company && m.back && mayLeave(d)) { sound.ui('no'); if (joined.length < 2) { leaveRoom(); return; } leaving.add(d); continue; }
      if (company && m.back && !busyWithBot(d) && leads(d)) { ui.menuIndex = menuLength() - 1; cursorOf = d; } // it only points at the way to the lobby
      if (m.extra && !company && !busyWithBot(d)) typeName(d);
      pageButton(d, m);
      scrollCard(d, m);
      if (busyWithBot(d)) continue;
      if (i < game.own.length && !game.running && !isReady(d) && (m.left || m.right)) changeCharacter(i, m.right ? 1 : -1);
    }
    keepCursor();
  }
  function codeMenu(read: Pressed): void {
    // Before anything moves: the selection leaves what cannot be seen
    codeKeys.hidden = !touch.active && !inputs.devices.some((d) => isPad(d) && d.connected);
    // Letters come from the text field, only controllers are read here
    for (const [d, m] of read) {
      if (!(d instanceof Pad)) continue;
      const dir = direction(m);
      if (dir && codeFocus.move(dir)) sound.ui('move');
      if (m.start) { submitCode(); return; }
      if (m.back && !letters) { steps.code.back(); return; }
      if (m.back) { codeLetters(letters.slice(0, -1)); sound.ui('move'); }
      if (m.confirm) { codeFocus.current?.click(); return; }
    }
    codeFocus.update();
    ui.code(letters, cursor);
  }
  function soundLabMenu(read: Pressed, now: number): void {
    const leaving = operators().find((d) => soundLab.input(d, read.get(d)!));
    if (!leaving) { soundLab.update(now); return; }
    steps.soundlab.back();
    if (isPad(leaving)) leaving.hush(); // the button does nothing in the game
  }
  function shopMenu(read: Pressed, now: number): void {
    // Escape goes back first, as long as there is something to go back to
    const goesBack = (d: Device, m: MenuInput) => m.back && !net?.pause && !sim.players[pidOf(d)]?.cpu && ui.shop.goesBack(pidOf(d));
    for (const [d, m] of read) if (m.start && !m.enter && seatFor(d) >= 0 && !goesBack(d, m)) { pause(d); return; }
    if (net?.pause || !waveEnd.stands(now)) ui.shop.letGo();
    if (net?.pause) { confirmPause(inputs.devices, (d) => read.get(d)!); }
    for (const { pid, device } of net?.pause || !waveEnd.stands(now) ? [] : locals())
      if (sim.phase === 'shop' && sim.players[pid]) ui.shop.input(sim, pid, sim.players[pid]!.cpu ? IDLE : read.get(device) ?? IDLE, act, now - shopAt);
    shopAt = now;
    if (autoplay && !net && sim.phase === 'shop') botShop(sim, 0);
    if (!net && now - shopSince > BOT_SHOP_MS) bots.shop(sim);
    // Whoever was the last to be ready has started the wave already: it leaves as it was
    if (sim.phase === 'shop') ui.shop.draw(sim, locals(), net?.shopLeft ?? 0);
  }

  const pressed = (m: MenuInput) => m.up || m.down || m.left || m.right || m.confirm || m.alt || m.back || m.extra || m.start;
  function menus(now: number): void {
    if (mode === 'sort') { sortMenu(now); return; }
    if (mode === 'pads') {
      // Every button is being tried out in there, so none of them does what it usually does
      const read = inputs.devices.map((d) => [d, d.menu(now)] as const);
      if (read.some(([d, m]) => !isPad(d) && m.start && !m.enter)) { steps.pads.back(); return; }
      // A phone has nothing to test, but whoever holds one gets out again
      if (read.some(([d, m]) => d instanceof Pad && d.isPhone && m.back)) { steps.pads.back(); return; }
      padTest.update(realPads(), now);
      return;
    }
    const read = new Map<Device, MenuInput>(inputs.devices.map((d) => [d, inputs.asking ? d.menu(now) : padMenu.take(d, d.menu(now))]));
    if (inputs.asking) { draw(); return; }
    followBots(now);
    answerLeaving(read);
    const before = mode;
    switch (mode) {
      case 'title': titleMenu(read); break;
      case 'setup': setupMenu(read); break;
      case 'lobby': if (net && !justReopened()) lobbyMenu(read, net); break;
      case 'code': codeMenu(read); return;
      case 'catalogue':
        if (operators().some((d) => !padMenu.isLooking(d) && catalogue.input(read.get(d)!))) steps.catalogue.back(); else catalogue.update(now);
        return;
      case 'shop': shopMenu(read, now); return;
      case 'soundlab': soundLabMenu(read, now); return;
      case 'parts': if (operators().some((d) => gallery.input(read.get(d)!))) steps.parts.back(); return;
    }
    // What has led to another screen or to a question does not answer there as well
    if (mode !== before) { draw(); return; }

    if (mode === 'connecting') { if ([...read.values()].some((m) => m.back || (m.start && !m.enter))) steps.connecting.back(); return; }
    if (justReopened()) { draw(); return; }
    followGone();
    const step = steps[mode], ingame = inPause() && !demo, holder = followHolds(read, now);
    if (holder) { pick(0, holder); draw(); return; }
    if (ingame && !menuOf) {
      const first = inputs.devices.find((d) => pressed(read.get(d)!) && seatFor(d) >= 0);
      if (first) claim(first); // and the press counts already
    }
    if (ingame) { const own = hands(); confirmPause(inputs.devices.filter((d) => !own.includes(d)), (d) => read.get(d)!); }
    if (mode === 'arrange') {
      if ((demo ? operators() : hands()).some((d) => arranger.input(read.get(d)!))) steps.arrange.back(); else arranger.update();
      return;
    }
    for (const d of ingame ? hands() : SEATED.has(mode) ? seated() : operators()) {
      const m = read.get(d) ?? IDLE, n = entries().length;
      if (!n) break;
      // Whoever does not lead only has their own card
      if ((m.up || m.down) && (!choosing() || leads(d))) { ui.menuIndex = (ui.menuIndex + (m.down ? 1 : n - 1)) % n; cursorOf = d; sound.ui('move'); }
      if (choosing() && atCard(d)) {
        if (m.confirm || (m.start && !escapes(d, m))) confirmCard(d);
        continue;
      }
      if (choosing() && !leads(d)) continue;
      if (onCard() && d !== cursorOf) continue;
      const leaves = (m.start && !m.enter) || m.back;
      // From the bots it goes back to the own card and the menu, nobody leaves and nobody is removed
      if (onCard() && leaves) { ui.menuIndex = 0; sound.ui('move'); break; }
      if (step.menu === true && leaves) { step.back(); if (isPad(d)) d.hush(); break; }
      const [, , change, remove] = entries()[ui.menuIndex] ?? [];
      if (remove && m.extra) { remove(); sound.ui('no'); break; }
      if (change && (m.left || m.right)) { change(m.right ? 1 : -1); sound.ui('move'); }
      if ((m.confirm || (m.start && !escapes(d, m))) && !justEnded(now)) {
        const held = forAll.has(entries()[ui.menuIndex]!), may = beginning() !== 'waits';
        if (!held) pick(ui.menuIndex, d);
        if (held && may) hold(d);
        if (held && !may) sound.ui('no');
        break;
      }
      if (m.up || m.down || m.left || m.right) break; // two devices can share a key
    }
    draw();
  }

  /** Below the settings while online: how the game runs right now. Why it does not run directly is not known here, so it is not said. */
  function lineText({ computes, way }: NetGame): string {
    return t.menu.line(t.menu.lines[computes], computes === 'me' ? null : way);
  }
  /** Below the seats of the lobby: what the host has chosen, and what is missing for the arena */
  function settingsText({ host, settings: chosen }: NetGame): string {
    if (chosen.mode === 'arena' && fighters() < 2) return t.arena.needTwo;
    if (beginning() === 'anyway') return waitsFor();
    if (host) return chosen.mode === 'arena' ? t.arena.about : '';
    return chosen.mode === 'arena' ? t.arena.summary(chosen.rounds) : t.setup.summary(t.difficulty.names[chosen.difficulty], t.setup.maps[chosen.theme], t.setup.newMaps[chosen.fields], onOff(chosen.friendlyFire));
  }

  function askText(): string {
    switch (question) {
      case 'quit': return store.get('run') && !throwaway ? `${t.ask.saved} ${t.ask.quitText}` : t.ask.quitText;
      case 'leave': return othersHere() ? t.ask.leaveText : t.ask.leaveAlone;
      default: return t.ask[`${question}Text`];
    }
  }
  /** Shows the entries of the current menu */
  function draw(): void {
    glass.here = touch.connected;
    closeButton.setAttribute('aria-label', t.ask.close);
    forgetPages();
    const inMenu = mode === 'setup' || mode === 'lobby' ? entries().slice(0, menuLength()) : entries(), labels = inMenu.map((e) => e[0]);
    const shown = (): Team => ({ bots: team(), change: mayChangeBots(), at: mayChangeBots() ? cursorAtBot() : -1, by: cursorOf });
    if (inPause()) {
      // Online the others can have paused before us. Then closing this menu does not continue the game.
      ui.menuHead(menuOf && locals().length > 1 ? locals()[menuOf.seat]!.pid : null, !net || demo ? '' : ui.pauseNote(net.pause, net.own, net.seats, waitingHere()));
    }
    switch (mode) {
      case 'title': ui.title(best[settings.difficulty], made[settings.difficulty], settings.difficulty, labels, TITLE_ENTRIES); break;
      case 'setup': ui.setup(joined, inputs.devices, choices(), shown(), labels, layouts, { waits: beginning() === 'anyway', text: lonely() ? t.arena.needTwo : beginning() === 'anyway' ? waitsFor() : settings.mode === 'arena' ? t.arena.about : company ? t.lobby.note : touch.active ? t.setup.hold : t.setup.othersJoin, urgent: lonely() }); break;
      case 'online': ui.list('onlineList', labels); break;
      case 'dev': ui.list('devList', labels); break;
      case 'lobby': {
        if (!net) break;
        const summary = settingsText(net);
        document.getElementById('lobbySettings')!.classList.toggle('waits', beginning() === 'anyway');
        ui.lobby(net.code, net.seats, net.chars, net.profiles, locals(), shown(), labels, summary);
        break;
      }
      case 'pause': ui.pause(labels); break;
      case 'settings': ui.settings(labels, net ? lineText(net) : ''); break;
      case 'steering': ui.steering(labels, inputs.devices.filter((d) => isPad(d) && d.connected).length); break;
      case 'graphics': ui.graphics(labels); break;
      case 'touch': ui.touch(labels); break;
      case 'sound': ui.soundMenu(labels); break;
      case 'controls': ui.controls(editing, layouts, asking, labels[0]!, labels.slice(-2)); break;
      case 'over': ui.over(sim, record, labels, goalNote()); break;
      case 'ask': ui.ask(t.ask[question], askText(), labels); break;
    }
    drawHolds(performance.now());
  }

  /** The screen at the end is open, or the question whether to leave it. At the goal the host can go on, or let the time run out. */
  function followEnd(): void {
    const asked = mode === 'ask' && askedFrom === 'over';
    if (demo || (mode !== 'over' && !asked)) return;
    if (sim.phase !== 'goal' && sim.phase !== 'over') { if (asked) stay(); setMode('game'); return; }
    // Other entries stand there now, so nothing that was meant for the old ones may count
    if (sim.phase !== ending) { ending = sim.phase; overAt = performance.now(); if (!asked) ui.menuIndex = 0; }
  }
  /** Switches between fighting, shop and the end to match the state of the game. */
  function followPhase(): void {
    followEnd();
    if (demo || (mode !== 'game' && mode !== 'shop')) return;
    switch (sim.phase) {
      case 'shop':
        if (shopWave !== sim.wave) { shopWave = sim.wave; shopSince = performance.now(); ui.shop.open(locals()); waveEnd.opened(locals().map((l) => l.pid), shopSince); }
        if (mode !== 'shop') { releaseKeys(); setMode('shop'); }
        break;
      case 'goal': case 'over': {
        waveEnd.finished();
        // With computer players helping it would not be the same record
        const counts = !stress && !sim.arena && !isLabRun() && !sim.players.some((p) => p.cpu);
        record = counts && sim.wave > best[sim.difficulty];
        if (record) { best[sim.difficulty] = sim.wave; store.set(keyOf('best', sim.difficulty), String(sim.wave)); }
        if (counts && sim.phase === 'goal') { made[sim.difficulty] = true; store.set(keyOf('goal', sim.difficulty), '1'); }
        ending = sim.phase;
        overAt = performance.now();
        saveRun(); // at the goal it can still go on
        if (sim.phase === 'over') forgetRun();
        setMode('over');
        break;
      }
      default:
        if (mode === 'shop') { waveEnd.closed(performance.now()); setMode('game'); }
    }
  }

  /** Online: tells the server about our menu, closes it when the game goes on without us, and shows who has paused. */
  function followPause(): void {
    if (!net || demo) { ui.hold(!demo && startsIn > 0 && mode === 'game' ? { by: 0, countdown: Math.ceil(startsIn), wait: 0 } : null, [], startText()); return; }
    if (net.menuOver && inPause()) setMode('game');
    const open = inPause() || mode === 'sort', missing = joined.findIndex((d) => !d.connected), { own, pause } = net;
    // A menu without an owner stands for the player whose controller is missing
    net.setMenu(open || covered ? own[menuOf?.seat ?? Math.max(0, missing)] ?? null : null);
    ui.hold(pause && (pause.countdown || !(open || own.includes(pause.by))) ? pause : null, waitingHere(), startText());
  }

  // ── Rounds of the arena ──────────────────────────────────────────

  /** A round is about to begin */
  const isFresh = () => !demo && !!sim.arena && sim.phase === 'wave' && sim.arena.t === 0;
  const startText = () => (isFresh() ? `<h2>${roundName(sim)}</h2><span>${t.arena.lastStanding}</span>` : '');
  /** A round is being counted down: the seconds as they are on the screen. 0: no countdown, or somebody is in a menu */
  const countOf = () => (!isFresh() ? 0 : net ? net.pause?.countdown ?? 0 : mode === 'game' ? Math.ceil(startsIn) : 0);
  /** A beat for every second, and the signal when it begins */
  function beatCount(): void {
    const n = countOf();
    if (n && n !== beat) sound.ui('count');
    if (beat && !isFresh() && sim.phase === 'wave') sound.ui('fight');
    beat = isFresh() ? n || beat : 0;
  }
  /** What the arena has to say sounds different for winners and losers. The signal of a new wave comes too early here, see beatCount. */
  function arenaSounds(events: readonly GameEvent[], own: readonly LocalPlayer[]): readonly GameEvent[] {
    const { arena } = sim, mine = (pid: number) => own.some((l) => l.pid === pid);
    if (!arena) return events;
    return events.filter((e) => {
      if (e.t === 'cleared') sound.ui(mine(arena.winner) ? 'won' : 'lost');
      if (e.t === 'over') sound.ui(leaders(sim).some((p) => mine(p.id)) ? 'champion' : 'beaten');
      if (e.t === 'frag' && mine(e.by)) sound.ui('frag');
      return !['cleared', 'over', 'wave'].includes(e.t);
    });
  }
  /** Counts down before every round on this screen, and announces the ring */
  function followRound(dt: number): void {
    if (demo || !sim.arena) return;
    if (sim.phase === 'wave' && ringCloses(sim.arena) && warned !== sim.wave) { warned = sim.wave; ui.banner(t.arena.ringCloses, t.arena.stayInside, true); sound.ui('ring'); }
    beatCount();
    if (net || mode !== 'game') return;
    if (isFresh() && counted !== sim.wave) { counted = sim.wave; startsIn = ARENA.countdown; }
    else startsIn = Math.max(0, startsIn - dt);
  }

  /** The last wave after which there was time to collect: its end has been announced already */
  let claimed = 0;
  const waveEnd = new WaveEnd({ spot: (x, y, r) => renderer.spot(x, y, r), people: ownSpots, coinSound: (rate) => sound.ui('gather', rate), panelSound: (rate) => sound.ui('panels', rate) });
  /** Passes game events on to graphics, sound, rumble and banners. */
  function react(events: readonly GameEvent[]): void {
    if (!events.length) return;
    renderer.handle(events, sim);
    if (demo) return;
    const own = locals();
    // The coins that come along at the end are heard when they reach the middle
    const collected = sim.phase === 'cleared' && sim.claim <= 0 ? events.filter((e) => e.t !== 'coin') : events;
    sound.play(arenaSounds(collected, own), sim.players, own.map((l) => l.pid));
    for (const e of events) {
      switch (e.t) {
        case 'wave': {
          claimed = 0;
          const omens = notice(sim);
          if (!sim.arena) ui.banner(t.hud.wave(e.n), `${e.bosses.length ? t.hud.boss(bossNames(e.bosses), new Set(e.bosses).size > 1) : t.hud.zombies(sim.remaining)}${omens && `<i>${omens}</i>`}`);
          break;
        }
        case 'bet': if (own.some((l) => l.pid === e.player)) { ui.toast((e.won ? t.omens.won : t.omens.lost)(t.items[e.id])); sound.ui(e.won ? 'won' : 'no'); } break;
        case 'claim': claimed = sim.wave; waveEnd.say(t.shop.title(sim.wave), t.hud.claim, true); break;
        case 'award': ui.award(e.player, e.id); break;
        case 'cleared': {
          // Its number was said already before the time to collect
          const again = claimed === sim.wave, title = again ? (sim.isLast ? t.hud.cleared : t.hud.shopOpens) : t.shop.title(sim.wave);
          waveEnd.say(sim.arena ? roundWinner(sim) : title, e.lost >= 0.5 ? t.hud.coinsLost(num(e.lost, 0)) : '', sim.isLast && !again);
          waveEnd.begin(sim, own.map((l) => l.pid));
          break;
        }
        case 'gathered': ui.fed(e.player); break;
        case 'frag': ui.frag(e.player, e.by, own.some((l) => l.pid === e.by) ? e.gold : 0); break;
        case 'fury': ui.banner(t.hud.fury, t.hud.furyHint); break;
        case 'buy': if (own.some((l) => l.pid === e.player)) sound.ui(e.ok ? 'buy' : 'no'); break;
        case 'hurt': own.find((l) => l.pid === e.player)?.device.rumble(0.7, 160); break;
      }
    }
  }

  // ── Sound ────────────────────────────────────────────────────────

  /** The weapons and abilities that are going to be heard: of the game, or of the characters chosen for the next one */
  function carried(): string[] {
    if (!demo) return sim.players.flatMap((p) => [...p.weapons, ...p.abilities].map((w) => w.id));
    const chosen = net ? net.chars : [...choices(), ...team().map((b) => b.char)];
    return chosen.flatMap((c) => { const { weapons, abilities } = CHARACTERS[toCharacter(c)]; return [...weapons, ...abilities]; });
  }

  // ── Music ────────────────────────────────────────────────────────

  /** When there was last somebody to fight in the lab. The music does not change with every single enemy. */
  let foughtAt = -Infinity;
  /** Quiet before a round, loud with the ring, and calmer once it is decided */
  const roundIntensity = () => (isFresh() ? 0.15 : sim.phase === 'cleared' ? 0.3 : warned === sim.wave ? 1 : 0.6);
  function musicScene(now: number): Scene {
    if (sim.lab && (sim.zn || opponents(sim).length)) foughtAt = now;
    const s: Situation = { demo, phase: sim.phase, wave: sim.wave, fight: sim.lab && now - foughtAt < 4000, ring: sim.arena ? warned === sim.wave : null, over: (now - overAt) / 1000 };
    const own = locals().map((l) => sim.players[l.pid]), { arena } = sim;
    const down = !demo && sim.phase === 'wave' && own.length > 0 && own.every((p) => p && !p.alive);
    // Whoever changes the volume wants to hear the music as it is
    return { track: trackFor(s), next: trackAfter(s), intensity: arena ? roundIntensity() : 0.15 + sim.remaining / 90, muffled: mode !== 'sound' && ((held() && !countOf()) || (!demo && inPause()) || down) };
  }

  // ── Browser events ───────────────────────────────────────────────

  addEventListener('resize', () => {
    renderer.setGraphics(graphics); // the device scale changes with the zoom of the browser, too
    ui.resized();
    showcase.resized();
    if (mode === 'catalogue') catalogue.resized();
    if (mode === 'soundlab') soundLab.resized();
  });
  // Some phones move the page to show what is typed into. It has to be back afterwards.
  addEventListener('scroll', () => scrollTo(0, 0));
  // Phones only allow sound when the finger lifts
  for (const type of ['pointerdown', 'touchend', 'click']) addEventListener(type, () => sound.unlock(), { capture: true, passive: true });
  onTouch((target) => {
    noKeyboardLeft(target);
    if (mode === 'game' && !demo && target?.closest('#stage')) takeSeatByTouch();
  });
  // In a frame the keyboard only arrives once the frame has the focus
  if (company) addEventListener('pointerdown', () => window.focus(), { capture: true, passive: true });
  addEventListener('keydown', () => { sound.unlock(); handy = inputs.keyboard; });
  addEventListener('pointerdown', () => { handy = pointer(); });
  // Safari counts a controller as input only in this moment, the others with every button, see frame()
  addEventListener('gamepadconnected', () => { if (!document.hidden) sound.unlock(); });
  keepEscape();
  addEventListener('gamepaddisconnected', (e) => { if (!company && joined.some((d) => d instanceof Pad && d.index === e.gamepad.index)) pause(null); });
  // Online a bot takes over while the tab is hidden, a local game has to wait
  document.addEventListener('visibilitychange', () => {
    sound.sleep(document.hidden);
    net?.setHidden(document.hidden);
    keepPlace(document.hidden);
    if (!document.hidden) return;
    if (!stress && !net) pause(null);
    saveRun();
  });
  addEventListener('pageshow', () => net?.woke());
  addEventListener('pagehide', () => { saveRun(); keepPlace(); });
  inputs.onKey = (code) => {
    // A key that somebody plays with does nothing else
    if (inputs.binds(joined, code)) return;
    if (code === 'F3') { debug = !debug; debugEl.textContent = ''; }
    if (code === 'KeyM') sound.toggle();
    if (code === 'KeyF') fullscreen();
    if (mode !== 'game') return;
    if (code === SHOWCASE_KEY) showcase.toggle();
    if (code === BROWSE_KEYS[0]) showcase.browse(-1);
    if (code === BROWSE_KEYS[1]) showcase.browse(1);
  };
  for (const id of ['titleList', 'titleCorners', 'setupList', 'onlineList', 'devList', 'lobbyList', 'pauseList', 'settingsList', 'steeringList', 'graphicsList', 'touchList', 'soundList', 'controlsList', 'overList', 'askList'])
    document.getElementById(id)!.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-i]');
      if (!b) return;
      b.blur(); // Space and Enter belong to the game, not to the button clicked last
      const i = Number(b.dataset.i), change = touch.active && stepsBack(e) ? entries()[i]?.[2] : undefined;
      // What has only just come or moved was not what they wanted to hit
      if (forAll.has(entries()[i]!) && !settling.isOver(performance.now())) return;
      if (justEnded(performance.now()) || justReopened()) return;
      const wanted = pointed(b, e);
      if (wanted) { changeSettings({ ...settings, difficulty: wanted }); sound.ui('ok'); return; }
      if (forAll.has(entries()[i]!)) { tapBegin(); return; }
      if (SEATED.has(mode)) { pick(i); return; }
      if (!mayClick()) return;
      ui.menuIndex = i; // go on from there with the keys
      if (!demo && !menuOf && seatFor(pointer()) >= 0) claim(pointer());
      if (change) { change(-1); sound.ui('move'); return; }
      pick(ui.menuIndex);
    });
  /** For fingers, everybody else has a button of their own for it. Before a local game seats are this screen's players, in the lobby player ids. */
  function leaveSeat(seat: number): void {
    const d = locals().find((l) => l.pid === seat)?.device;
    if (!d || (net && joined.length < 2)) return;
    if (joined.length < 2) closeSetup(); else leaving.add(d);
  }
  function giveUpSeat(d: Device): void {
    const i = joined.indexOf(d);
    leaving.delete(d);
    if (i < 0 || (net && joined.length < 2)) return;
    if (joined.length < 2) { closeSetup(); return; }
    padMenu.drop(d);
    net?.send({ t: 'drop', pid: net.own[i]! });
    joined = joined.filter((x) => x !== d);
  }
  /** The buttons on the cards by data-do */
  const cardButtons: Record<string, (data: DOMStringMap) => void> = {
    // Before a local game seats are this screen's players, in the lobby player ids
    seat: ({ seat, step }) => { const i = mode === 'lobby' ? net?.own.indexOf(Number(seat)) ?? -1 : Number(seat); if (joined[i] && !isReady(joined[i])) changeCharacter(i, Number(step)); },
    leave: ({ seat }) => leaveSeat(Number(seat)),
    ready: ({ seat }) => { const d = locals().find((l) => l.pid === Number(seat))?.device; if (d) setReady(d, !isReady(d)); },
    giveUp: ({ seat }) => { const d = locals().find((l) => l.pid === Number(seat))?.device; if (d) giveUpSeat(d); },
    stay: ({ seat }) => { const d = locals().find((l) => l.pid === Number(seat))?.device; if (d) leaving.delete(d); },
    add: addBot,
    remove: ({ bot }) => removeBot(Number(bot)),
    skill: ({ bot, skill }) => changeBot(Number(bot), { skill: skill as BotChoice['skill'] }),
    turn: ({ bot, seat }) => { const who = bot ? Number(bot) : locals().find((l) => l.pid === Number(seat))?.device; if (who !== undefined) turnPage(who); },
    char: ({ bot, step }) => stepBot(Number(bot), Number(step)),
  };
  for (const id of ['slots', 'lobbySeats'])
    document.getElementById(id)!.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do]');
      if (!b || justReopened()) return;
      b.blur();
      if (b.dataset.do !== 'seat') sound.ui('ok');
      cardButtons[b.dataset.do!]!(b.dataset);
    });
  for (const id of ['slots', 'lobbySeats']) {
    const box = document.getElementById(id)!;
    const field = (e: Event) => (e.target instanceof HTMLInputElement ? e.target : null);
    box.addEventListener('change', (e) => {
      const input = field(e), d = joined.find((x) => x.id === input?.dataset.device);
      if (input && d) { rename(d, input.value); sendProfile(d); input.value = deviceName(d); }
    });
    box.addEventListener('keydown', (e) => {
      const input = field(e), d = joined.find((x) => x.id === input?.dataset.device);
      if (!input || !d || e.isComposing) return;
      if (e.key === 'Escape') input.value = deviceName(d);
      if (e.key === 'Escape' || e.key === 'Enter') input.blur();
    });
  }
  document.getElementById('hold')!.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    b.blur();
    continueFor((waitingHere().find((l) => !isPad(l.device)) ?? waitingHere()[0] ?? locals()[0])?.pid);
  });
  document.getElementById('shopCols')!.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    target.closest('button')?.blur();
    if (net?.pause || !waveEnd.stands(performance.now()) || (touch.active && performance.now() - shopSince < TAP_LOCK_MS)) return;
    ui.shop.click(sim, target, act, touch.active);
  });
  closeButton.innerHTML = icon('ui', 'cross');
  document.getElementById('shopMenu')!.addEventListener('click', openPause);
  document.getElementById('shopCols')!.addEventListener('mousemove', (e) => { if (!net?.pause && !touch.active) ui.shop.hover(e); });
  codeInput.addEventListener('input', () => codeLetters(codeInput.value));
  codeKeys.addEventListener('mousedown', (e) => e.preventDefault()); // the field keeps the real keys
  codeKeys.addEventListener('click', (e) => { const c = (e.target as HTMLElement).dataset.c; if (c) addLetter(c); });
  codeInput.addEventListener('keydown', (e) => {
    switch (e.key) {
      case 'Enter': submitCode(); break;
      case 'Escape': codeInput.blur(); steps.code.back(); break;
    }
  });
  closeButton.addEventListener('click', () => {
    closeButton.blur();
    if (inPause() && !mayClick()) return;
    sound.ui('ok');
    goBack();
  });
  document.getElementById('codeJoin')!.addEventListener('click', submitCode);
  document.getElementById('codeBack')!.addEventListener('click', steps.code.back);
  document.getElementById('codeErase')!.addEventListener('click', () => { codeLetters(letters.slice(0, -1)); sound.ui('move'); });
  document.getElementById('sortSkip')!.addEventListener('click', skipSort);
  document.getElementById('sortAgain')!.addEventListener('click', sortAgain);
  document.getElementById('connectingBack')!.addEventListener('click', steps.connecting.back);
  addEventListener('hashchange', () => {
    if (location.hash === GALLERY && mode === 'title') { openGallery(); return; }
    const code = hashCode();
    if (net || code === invited) return; // a step back between two addresses, nobody has typed anything
    invited = code;
    if (isInvited() && (mode === 'title' || mode === 'setup' || mode === 'online')) openOnlineMenu(joinGame);
  });

  // ── Main loop ────────────────────────────────────────────────────

  /** Thumbs on glass get help with aiming, on this screen and on a phone that is a controller */
  function aimed(d: Device, pid: number, own: PlayerInput): PlayerInput {
    if (d instanceof Pad) return d.assist(sim, pid, own, renderer.inView);
    return d === touch && fingers.help ? touch.assist(sim, pid, own, renderer.inView) : own;
  }
  /** Where somebody at this screen aims while the game is going on. null: the steps say it */
  function aimOf(p: Player, part: number): number | null {
    if (mode !== 'game' || held() || net?.frozen || covered || net?.bots.has(p.id) || (sim.phase !== 'wave' && sim.phase !== 'cleared')) return null;
    const all = locals(), i = all.findIndex((l) => l.pid === p.id), own = all[i];
    return !own || own.device === padMenu.operator || (i === 0 && (autoplay || showcase.drives(sim))) ? null : own.device.looks(p.face, part);
  }
  function readLocal(): PlayerInput[] {
    return locals().map(({ pid, device }, i) => {
      if (mode !== 'game' || net?.pause || covered) return NEUTRAL;
      if (device === padMenu.operator) return i === 0 ? showcase.drive(sim, NEUTRAL) : NEUTRAL;
      if (autoplay && i === 0) return botInput(sim, pid);
      // The demo of the lab plays for the first player
      const own = device.consume(), input = aimed(device, pid, own);
      return i === 0 ? showcase.drive(sim, input) : input;
    });
  }

  /** The game goes on by dt seconds, if it is running. Returns how far the picture is between the last two steps, 0 to 1. */
  function advance(dt: number): number {
    if (net && playing()) {
      const alpha = net.update(dt, readLocal);
      react(net.takeEvents());
      return alpha;
    }
    if (covered || (!demo && (mode !== 'game' || startsIn > 0))) return 1;
    acc = Math.min(acc + dt, TICK * 5);
    while (acc >= TICK && (demo || sim.phase === 'wave' || sim.phase === 'cleared')) {
      acc -= TICK;
      if (demo) stepDemo(sim, show!); else sim.step(bots.drive(sim, readLocal()));
    }
    return Math.min(1, acc / TICK);
  }

  /** The lobby shows something over the game: it stands still, online for everybody as in a menu, and what is pressed belongs to the lobby */
  let covered = false, soundAt = 0;
  function followCover(now: number): void {
    if (!company) return;
    const was = covered;
    covered = company.paused;
    if (covered) releaseKeys();
    if (was && !covered) { window.focus(); for (const d of inputs.devices) d.hush(); }
    // Somebody has touched the lobby, that is enough. After a while in the background it may need another try.
    if (now - soundAt > SOUND_AGAIN_MS && !document.hidden) { soundAt = now; sound.unlock(); }
  }
  /** Whoever is played here, bosses, and what somebody wants to fetch must be seen, also behind the displays */
  const behind = new Behind([document.getElementById('players')!, document.getElementById('bosses')!]);
  function ownSpots(): Spot[] { return locals().flatMap(({ pid }) => { const at = renderer.onScreen(pid); return at && sim.players[pid]?.alive ? [at] : []; }); }
  function letThrough(ms: number): void {
    const spots: Spot[] = mode === 'game' ? ownSpots() : [];
    if (mode === 'game') {
      for (let i = 0; i < sim.zn; i++) if (isBoss(sim.ztype[i]!) && sim.zhp[i]! > 0) spots.push(renderer.spot(sim.zx[i]!, sim.zy[i]!, ZOMBIES[sim.ztype[i]!]!.radius));
      for (const { x, y } of [...sim.crates, ...sim.finds, ...sim.trophies]) spots.push(renderer.spot(x, y, 20));
    }
    behind.update(spots, ms);
    waveEnd.letThrough(spots, ms);
  }
  /** The two behind the menus belong into the middle of what a menu leaves free. One that covers everything leaves nothing: then they are in the middle of it. */
  const beside = { left: 0, closer: CLOSER, at: -1e9 };
  function besideMenu(now: number): typeof beside {
    // Asking for a width makes the browser work the page out, so not in every picture
    if (now - beside.at > 250) {
      const wide = document.querySelector<HTMLElement>(`.screen.side#${mode}`)?.offsetWidth ?? 0;
      Object.assign(beside, { left: wide < innerWidth * 0.85 ? wide : 0, at: now });
    }
    return beside;
  }
  function frame(now: number): void {
    requestAnimationFrame(frame);
    if (!limiter.ready(now, graphics.fps)) return;
    const elapsed = now - last, dt = Math.min(0.1, elapsed / 1000);
    last = now;
    if (elapsed > 1000) net?.woke();
    if (net && demo) net.watch();
    inputs.keyboard.origin = playing() ? renderer.onScreen(locals()[mouseSeat()]?.pid ?? -1) : null;
    fps += (1 / Math.max(dt, 0.001) - fps) * 0.05;
    inputs.poll(joined);
    if (inputs.devices.some((d) => d instanceof Pad && d.fresh)) sound.unlock();
    // The owner's controller is gone: somebody else has to be able to close the menu
    if (menuOf && !menuOf.by.connected && !locals()[menuOf.seat]?.device.connected) { inputs.cancel(); setOwner(null); }
    sortPads();
    if (!demo && !net && !company && mode !== 'sort') reclaimPads();
    followPeople(dt);
    followCover(now);
    if (mode === 'game' && !covered) { for (const d of inputs.devices) if (!padMenu.isBusy(d) && d.startPressed() && seatFor(d) >= 0) { pause(d); break; } }
    if (!covered) { if (mode !== 'game') menus(now); else inFight(now); }
    followRound(covered ? 0 : dt);
    followPause();

    const t0 = performance.now();
    const alpha = advance(dt);
    if (!net || demo) { const ev = sim.events; sim.events = []; react(ev); }
    followPhase();
    tellResult();
    company?.playing(playing() && sim.phase !== 'over');
    simMs += (performance.now() - t0 - simMs) * 0.05;

    const byTouch = playing() ? locals().find((l) => l.device === touch) : undefined;
    touchView.update(!!byTouch, mode === 'game' ? sim : null, byTouch?.pid ?? 0, !!padMenu.operator);
    renderer.thumbs = touchView.room;
    renderer.stage = demo ? besideMenu(now) : null;
    renderer.coinsElsewhere = waveEnd.gathers;
    renderer.bossBars = document.body.classList.contains('touch');
    const t1 = performance.now();
    previews.update(mode === 'shop' ? document.getElementById('shopCols') : mode === 'parts' ? document.getElementById('parts') : null, now);
    renderer.render(sim, alpha, held() || net?.frozen || (covered && !net) ? 0 : dt);
    drawMs += (performance.now() - t1 - drawMs) * 0.05;
    if (playing()) { ui.hud(sim, locals(), net?.bots ?? new Set()); letThrough(elapsed); waveEnd.update(sim, held() || net?.frozen || (covered && !net) ? 0 : dt, now, mode === 'game' || mode === 'shop' || mode === 'over'); }
    labPanel.update(playing() && mode === 'game' ? sim : null, locals(), now);
    showcase.update(playing() && mode === 'game' ? sim : null, locals(), now);
    followPads();
    sound.time(mode === 'game' && inCalm(earsOf(sim.players, locals().map((l) => l.pid))));
    sound.music(mode === 'soundlab' ? soundLab.scene : musicScene(now));
    if (now - savedAt >= SAVE_EVERY) { savedAt = now; saveRun(); }
    // Count real frames and update twice per second, so the number stays readable
    frames++;
    if (now - framesSince >= 500) {
      if (!debug) {
        const parts: string[] = [];
        if (showFps) parts.push(`${Math.round((frames * 1000) / (now - framesSince))} FPS`);
        if (showPing && net) {
          parts.push(`${net.computes === 'me' ? 0 : Math.round(net.rtt * 1000)} ms · ${t.menu.computes[net.computes]}`);
        }
        debugEl.textContent = parts.join(' · ');
      }
      frames = 0;
      framesSince = now;
      sound.needs(carried());
    }
    if (debug) debugEl.textContent = `${fps.toFixed(0)} fps · logic ${simMs.toFixed(1)} ms · graphics ${drawMs.toFixed(1)} ms · ${sim.zn} zombies · ${sim.bn} bullets · ${renderer.effectCount} effects · ${renderer.backend}${net ? ` · ${net.computes} · ping ${(net.rtt * 1000).toFixed(0)} ms · correction ${net.correction.toFixed(1)}` : ''}`;
  }

  await pictures;
  // With an invite in the address the player came to join, the saved run waits
  function openFirst(): void {
    if (away) { startDemo(); goOnline(null); return; }
    if (throwaway || isInvited() || !restoreRun()) title();
  }
  openFirst();
  if (isInvited() && !takePlace()) openOnlineMenu(joinGame);
  if (location.hash === GALLERY && mode === 'title') openGallery();
  if (tryOut) { joined = [inputs.keyboard]; startLab([toCharacter(tryOut)]); }
  if (!away && (stress || autoplay)) { joined = [inputs.devices[0]!]; if (invited) goOnline(invited); else startLocal(); }
  // Read access for automated tests
  Object.assign(window, { __ROTBOX__: {
    get sim() { return sim; }, get mode() { return mode; }, get net() { return net; }, get perf() { return { fps, simMs, drawMs, backend: renderer.backend, holds: renderer.holds }; },
    get music() { return sound.tracks.state; }, get tracks() { return sound.tracks; }, get soundlab() { return soundLab.state; }, get effects() { return sound.effects; },
    at: (pid: number) => renderer.onScreen(pid),
  } });
  document.body.classList.add('loaded');
  // In a frame with allow="autoplay" the browser may allow it right away, otherwise the first input does it
  if (!document.hidden) sound.unlock();
  sound.needs(carried());
  requestAnimationFrame(frame);
  company?.ready();
}

boot().catch((e: unknown) => {
  console.error(e);
  const box = document.getElementById('fail')!;
  box.hidden = false;
  box.querySelector('pre')!.textContent = String(e);
});

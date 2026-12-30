import {
  ALONE,
  CHOICE,
  FIGHT6,
  MENU,
  PLAYERS,
  SHOP,
  SHOP2,
} from '../facts3.js';

const SIGN_IDS = [
  'up', 'down', 'right', 'left', 'check', 'cross', 'locked', 'heart',
  'one', 'shield', 'reach', 'swords', 'speed', 'move', 'bolt', 'sparkle',
  'heal', 'spikes', 'dice', 'blade', 'bullet', 'zombie', 'pause',
  'flask', 'crown', 'controller', 'play', 'press-stick',
];

const signs = {};
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];

const SHORT_SWAP_NAMES = {
  'Schaden/s, ein Ziel': 'Schaden/s (Ziel)',
  'Schaden/s, Menge': 'Schaden/s (Menge)',
  'Tempo beim Angreifen': 'Angriffstempo',
};

const loadSigns = () => Promise.all(
  SIGN_IDS.map(async (id) => {
    const res = await fetch(`/icons/ui-${id}.svg`);
    const raw = await res.text();
    signs[id] = raw.replace('<svg', '<svg class="sign" aria-hidden="true"');
  }),
);

const sign = (id) => signs[id] ?? '';
const icon = (id) => `<img class="icon" src="/icons/${id}.svg" alt="">`;
const key = (label) => `<kbd>${label === 'R3' ? sign('press-stick') : ''}${label}</kbd>`;
const coins = (n, poor = false) => `<span class="coins${poor ? ' poor' : ''}">${n}${icon('thing-coin')}</span>`;
const hasState = (o, name) => (o.state ?? '').split(' ').includes(name);
const glue = (text) => text.replace(/(\d) (%|s\b)/g, '$1\u00a0$2');
const fmtNum = (n) => n.toLocaleString('de-DE');

const pips = (rarity) => (
  rarity >= 0 ? `<span class="pips">${'<u></u>'.repeat(rarity + 1)}</span>` : ''
);

const sock = (id, extra = '') => `<span class="sock">${icon(id)}${extra}</span>`;

const secHead = (title) => `<div class="sec-head"><span>${title}</span><span class="rib"></span></div>`;

const hpBar = (now, then, full) => {
  const wNow = Math.max(0, Math.min(100, (now / full) * 100));
  const wThen = Math.max(0, Math.min(100 - wNow, ((then - now) / full) * 100));
  return `<span class="hp-bar"><u class="now" style="width:${wNow}%"></u>${wThen > 0 ? `<u class="then" style="width:${wThen}%"></u>` : ''}</span>`;
};

const hint = (k, text, more = '') => `<span class="hint">${key(k)}<span>${text}${more ? ` ${more}` : ''}</span></span>`;

const renderHintItem = (h) => {
  if (h.length === 3 && h[1] === 'RB') {
    return `<span class="hint"><span class="key-pair">${key(h[0])}${key(h[1])}</span><span>${h[2]}</span></span>`;
  }
  if (h.length === 3) {
    return `<span class="hint">${key(h[0])}<span>${h[1]} (${h[2]})</span></span>`;
  }
  return hint(h[0], h[1]);
};

const renderEffects = (o, compact = true) => o.does
  .slice(0, compact ? 2 : 3)
  .map((d) => `<span class="eff ${d.dir}">${sign(d.dir)}<span>${glue(d.by)} ${d.stat}</span></span>`)
  .join('');

const renderEffectsRich = (o) => o.does
  .map((d) => `<span class="eff ${d.dir}">${sign(d.dir)}<span>${glue(d.by)} ${d.stat}</span></span>`)
  .join('');

const renderPrice = (o) => {
  if (hasState(o, 'sold')) {
    return `<span class="sold-tag">${sign('check')}<span>Gekauft</span></span>`;
  }
  const locked = hasState(o, 'locked') ? sign('locked') : '';
  const poor = hasState(o, 'poor');
  return `${locked}${coins(o.price, poor)}`;
};

const renderOffer = (o, { dense = false, rich = false } = {}) => {
  const isOn = hasState(o, 'on');
  const isSold = hasState(o, 'sold');
  const isPoor = hasState(o, 'poor');
  const isLocked = hasState(o, 'locked');
  const cls = ['offer', isOn ? 'on' : '', isSold ? 'sold' : '', isPoor ? 'poor' : '', isLocked ? 'locked' : ''].filter(Boolean).join(' ');
  const effHtml = rich ? renderEffectsRich(o) : renderEffects(o, dense || o.does.length > 2);
  const metaHtml = rich ? `<span class="o-meta">${o.meta}</span>` : '';
  const weaponMark = o.weapon && !rich ? `<span class="o-kind-icon">${sign('swords')}</span>` : '';

  if (isOn) {
    return `<div class="${cls}">
      <div class="on-top">
        ${sock(o.icon, pips(o.rarity))}
        <span class="o-title-wrap">${weaponMark}<b class="o-name">${o.name}</b>${metaHtml}</span>
        <span class="o-price${isPoor ? ' is-poor' : ''}">${renderPrice(o)}</span>
      </div>
      <div class="on-bot">${effHtml}</div>
    </div>`;
  }

  return `<div class="${cls}">
    ${sock(o.icon, pips(o.rarity))}
    <span class="o-title-wrap">${weaponMark}<b class="o-name">${o.name}</b>${metaHtml}</span>
    <span class="o-price">${renderPrice(o)}</span>
    <div class="o-effects">${effHtml}</div>
  </div>`;
};

const renderOfferList = (offers, opts = {}) => {
  const out = [];
  let prevWeapon = false;
  for (const o of offers) {
    if (prevWeapon && !o.weapon) out.push('<div class="offer-sep"></div>');
    out.push(renderOffer(o, opts));
    prevWeapon = Boolean(o.weapon);
  }
  return out.join('');
};

const renderNameplate = (p) => `<div class="nameplate">
  <span class="face-tile">${icon(p.face)}</span>
  <div class="id-text">
    <b class="p-name">${p.name}</b>
    <span class="p-role">${p.role}</span>
  </div>
  <span class="purse">${coins(p.coins)}</span>
</div>`;

const renderHpStrip = (p, wide = false) => {
  const [now, then, full] = p.hp;
  const healEl = p.heal > 0
    ? `<span class="heal-tag">${wide ? '<span>Heilen</span>' : ''}<span class="heal-to">${sign('right')}${then}</span>${coins(p.heal)}</span>`
    : `<span class="heal-full">${wide ? 'Leben voll' : 'Voll'}</span>`;
  return `<div class="hp-strip">
    <span class="hp-num">${sign('heart')}<span>${now}</span><small>/${full}</small></span>
    ${hpBar(now, then, full)}
    ${healEl}
  </div>`;
};

const renderTabs = (activeTab) => {
  const ids = ['offers', 'stats', 'last'];
  return `<div class="tab-bar">
    ${key('LB')}
    <div class="tab-list">
      ${SHOP.tabs.map((lbl, idx) => `<span class="tab-item${ids[idx] === activeTab ? ' active' : ''}">${lbl}</span>`).join('')}
    </div>
    ${key('RB')}
  </div>`;
};

const renderTable = (pick, { maxRows = 99, showNotes = true, shortCols = false, shortenNames = false } = {}) => {
  const fromLbl = shortCols ? pick.from[0] : (pick.from[1] ?? pick.from[0]);
  const toLbl = shortCols ? pick.to[0] : (pick.to[1] ?? pick.to[0]);
  const rows = pick.rows.slice(0, maxRows).map((r) => {
    const hasNote = showNotes && Boolean(r.note);
    const diffIcon = r.dir ? sign(r.dir) : '';
    const name = shortenNames ? (SHORT_SWAP_NAMES[r.name] ?? r.name) : r.name;
    const mainRow = `<tr class="${r.dir}${hasNote ? ' has-note' : ''}">
      <td>${name}</td>
      <td>${glue(r.was)}</td>
      <td class="col-after">${glue(r.will)}</td>
      <td class="col-diff">${diffIcon}${glue(r.by)}</td>
    </tr>`;
    const noteRow = hasNote ? `<tr class="note-row"><td colspan="4">${glue(r.note)}</td></tr>` : '';
    return mainRow + noteRow;
  }).join('');

  return `<table class="val-table">
    <thead><tr><th>Wert</th><th>${fromLbl}</th><th>${toLbl}</th><th>Diff</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
};

const renderTotalLine = (pick) => {
  if (!pick.total) return '';
  const shown = pick.total.filter((t) => t[2]);
  if (!shown.length) return '';
  return `<div class="total-line">
    <span class="tl-head">Gesamt</span>
    ${shown.map(([lbl, val, dir]) => `<span class="tl-val ${dir}">${lbl} ${glue(val)}</span>`).join('')}
  </div>`;
};

const renderReachGrid = (pick, p) => {
  if (pick.total) {
    return `<div class="reach-box">
      ${secHead('Wirkung auf deine Ausrüstung')}
      <div class="reach-grid">
        ${pick.total.map(([lbl, val, dir]) => `<div class="reach-item">
          <span>${lbl}</span>
          <b class="${dir || 'same'}">${glue(val)}</b>
        </div>`).join('')}
      </div>
    </div>`;
  }
  const s = p.stats;
  const keyStats = [
    ['Nahkampf', s.melee, 'up'],
    ['Angriffstempo', s.attackSpeed, ''],
    ['Lauftempo', s.speed, 'up'],
    ['Krit. Chance', s.crit, ''],
  ];
  return `<div class="reach-box">
    ${secHead('Deine aktuellen Kampfwerte')}
    <div class="reach-grid">
      ${keyStats.map(([lbl, val, dir]) => `<div class="reach-item">
        <span>${lbl}</span>
        <b class="${dir}">${glue(val)}</b>
      </div>`).join('')}
    </div>
  </div>`;
};

const renderExactNormal = (p, { rich = false } = {}) => {
  const pk = p.pick;
  const stepHtml = pk.step ? `<span class="step">${pk.step[0]}${sign('right')}${pk.step[1]}</span>` : '';
  const missing = pk.poor ? pk.price - p.coins : 0;
  const metaText = pk.poor ? `${missing} Münzen fehlen · ${pk.meta}` : pk.meta;

  const gainHtml = pk.gain
    ? `<p class="callout"><span class="tag-k">Neu</span><b>${pk.gain[0]}:</b> ${glue(pk.gain[2])}</p>`
    : '';
  const keepHtml = pk.keep
    ? `<p class="callout kept"><span class="tag-k">Bleibt</span><b>${pk.keep[0]}:</b> ${glue(pk.keep[1])}</p>`
    : '';

  return `<div class="pick-head">
    ${sock(pk.icon)}
    <b class="pick-title"><span>${pk.name}</span>${stepHtml}</b>
    ${coins(pk.price, Boolean(pk.poor))}
    <span class="pick-meta${pk.poor ? ' poor-note' : ''}">${metaText}</span>
  </div>
  ${pk.step && !rich ? '' : `<p class="pick-say">${glue(pk.say)}</p>`}
  ${renderTable(pk, { maxRows: rich ? 10 : 4, showNotes: true })}
  ${gainHtml}
  ${keepHtml}
  ${rich ? renderReachGrid(pk, p) : renderTotalLine(pk)}`;
};

const renderExactSwap = (p, { maxRows = 5 } = {}) => {
  const pk = p.pick;
  const oldIcon = p.swap ? p.swap[1] : 'weapon-pistol';
  const oldName = pk.from[1] ?? 'Alt';
  const newName = pk.to[1] ?? pk.name;
  const lostLine = p.swap ? p.swap[0] : `${oldName} wird ersetzt`;

  return `<div class="swap-head">
    <div class="swap-side">${sock(oldIcon)}<b>${oldName}</b></div>
    <span class="swap-arrow">${sign('right')}</span>
    <div class="swap-side new-side">${sock(pk.icon)}<b>${newName}</b></div>
  </div>
  ${renderTable(pk, { maxRows, showNotes: false, shortCols: true, shortenNames: true })}
  <p class="callout lost"><span class="tag-k">Verliert</span>${glue(lostLine)}</p>
  ${pk.gain ? `<p class="callout"><span class="tag-k">Gewinnt</span><b>${pk.gain[0]}:</b> ${glue(pk.gain[2])}</p>` : ''}`;
};

const renderReadyCenter = (p) => `<div class="ready-wrap">
  <div class="ready-plate">
    <span class="ready-badge">${sign('check')}<span>Bereit</span></span>
    <p>${p.waitingText ?? SHOP.waiting}</p>
  </div>
  <div class="ready-summary">
    <div class="ready-stat"><span>Schaden</span><b>${glue(p.stats.damage)}</b></div>
    <div class="ready-stat"><span>Angriff</span><b>${glue(p.stats.attackSpeed)}</b></div>
    <div class="ready-stat"><span>Aufladen</span><b>${glue(p.stats.cooldown)}</b></div>
    <div class="ready-stat"><span>Glück</span><b>${p.stats.luck}</b></div>
  </div>
</div>`;

const STAT_NOTES_SHOWN = new Set(['Max. Leben', 'Rüstung', 'Nahkampf']);

const renderStatsTab = (p) => {
  const groups = (p.statsDetail ?? []).map((grp) => `<div>
    <div class="stat-group-title">${grp.group}</div>
    <table class="val-table">
      <thead><tr><th>Wert</th><th>Basis</th><th>Bonus</th><th>Gesamt</th></tr></thead>
      <tbody>
        ${grp.rows.map((r) => {
          const showNote = Boolean(r.note) && STAT_NOTES_SHOWN.has(r.name);
          return `<tr class="${r.dir}${showNote ? ' has-note' : ''}">
            <td>${r.name}</td>
            <td>${glue(r.base)}</td>
            <td>${glue(r.bonus)}</td>
            <td class="col-after">${glue(r.total)}</td>
          </tr>${showNote ? `<tr class="note-row"><td colspan="4">${glue(r.note)}</td></tr>` : ''}`;
        }).join('')}
      </tbody>
    </table>
  </div>`).join('');
  return `<div class="zone-stats">${groups}</div>`;
};

const renderGearRow = (g) => {
  const stateCls = `gear-row ${g.state}${g.on ? ' on' : ''}`;
  let lvlHtml = `<span class="g-lvl">${ROMAN[g.level]}</span>`;
  let endHtml = '';
  let subText = g.mark ?? g.next;

  switch (g.state) {
    case 'ready':
      lvlHtml = `<span class="step">${ROMAN[g.level]}${sign('right')}${ROMAN[g.level + 1]}</span>`;
      endHtml = coins(g.price);
      break;
    case 'learn':
      endHtml = `<span class="learn-wrap"><span class="learn-bar"><u style="width:${g.learnt}%"></u></span><span class="learn-pct">${g.learnt}\u00a0%</span></span>`;
      break;
    case 'leaves':
      endHtml = `<span class="leaves-tag">Ersetzt</span>`;
      subText = `Wird ersetzt · ${g.next}`;
      break;
    default:
      break;
  }

  return `<div class="${stateCls}">
    ${sock(g.icon)}
    <div class="g-head"><b class="g-name">${g.name}</b>${lvlHtml}</div>
    <span class="g-end">${endHtml}</span>
    <span class="g-sub">${glue(subText)}</span>
  </div>`;
};

const renderStash = (p) => `<div class="stash-strip">
  ${p.stash.map(([id, count]) => `<span class="stash-tile">${icon(id)}${count ? `<span class="cnt">${count}</span>` : ''}</span>`).join('')}
</div>`;

const renderFoot = (p, wide = false) => {
  if (p.ready) {
    return `<div class="zone-foot">
      <div class="acts-row">
        ${hint('X', 'Abbrechen')}
        ${hint('R3', 'Details')}
      </div>
      <div class="btns-row">
        <button class="btn off">${wide ? 'Neu würfeln' : 'Würfeln'} ${coins(SHOP.rerollCost)}</button>
        <button class="btn ready-done">${sign('check')}<span>Bereit</span></button>
      </div>
    </div>`;
  }

  if (p.situation === 'swap') {
    return `<div class="zone-foot">
      <div class="acts-row">
        ${hint('A', 'Tauschen')}
        ${hint('LT', 'Sperren')}
        ${hint('R3', 'Details')}
      </div>
      <div class="btns-row">
        <button class="btn">${key('X')}<span>Behalten</span></button>
        <button class="btn go">${key('A')}<span>Tauschen</span>${coins(p.pick.price)}</button>
      </div>
    </div>`;
  }

  if (p.tab === 'stats') {
    return `<div class="zone-foot">
      <div class="acts-row">
        <span class="hint"><span class="key-pair">${key('LB')}${key('RB')}</span><span>Seite</span></span>
        ${hint('R3', 'Details')}
      </div>
      <div class="btns-row">
        <button class="btn">${key('RT')}<span>${wide ? 'Neu würfeln' : 'Würfeln'}</span>${coins(SHOP.rerollCost)}</button>
        <button class="btn go">${key('Y')}<span>Bereit</span>${wide ? '<small>halten</small>' : ''}</button>
      </div>
    </div>`;
  }

  const isPoor = p.act.startsWith('Zu');
  const actHint = isPoor
    ? `<span class="hint no"><span>Zu wenig Münzen</span></span>`
    : hint('A', p.act);
  const lockHint = p.situation === 'upgrade' ? '' : hint('LT', 'Sperren');

  return `<div class="zone-foot">
    <div class="acts-row">
      ${actHint}
      ${lockHint}
      ${hint('R3', 'Details')}
    </div>
    <div class="btns-row">
      <button class="btn">${key('RT')}<span>${wide ? 'Neu würfeln' : 'Würfeln'}</span>${coins(SHOP.rerollCost)}</button>
      <button class="btn go">${key('Y')}<span>Bereit</span>${wide ? '<small>halten</small>' : ''}</button>
    </div>
  </div>`;
};

/* ============================================================================
   PAGE 1: SHOP6
   ============================================================================ */
const renderShop6 = () => {
  const cols = PLAYERS.map((p) => {
    const isStats = p.tab === 'stats';
    const isSwap = p.situation === 'swap';
    const middle = isStats
      ? renderStatsTab(p)
      : `<div class="zone-offers">
          ${secHead('Angebote')}
          <div class="offer-list${isSwap ? ' dense' : ''}">
            ${renderOfferList(p.offers, { dense: isSwap })}
          </div>
        </div>
        <div class="zone-exact">
          ${p.ready ? renderReadyCenter(p) : (isSwap ? renderExactSwap(p, { maxRows: 4 }) : renderExactNormal(p))}
        </div>`;

    return `<article class="player-col${p.ready ? ' is-ready' : ''}" style="--p:${p.color}">
      ${renderNameplate(p)}
      ${renderHpStrip(p)}
      ${renderTabs(p.tab)}
      ${middle}
      <div class="zone-gear">
        ${secHead('Deine Ausrüstung')}
        <div class="gear-list">${p.gear.map(renderGearRow).join('')}</div>
        ${renderStash(p)}
      </div>
      ${renderFoot(p)}
    </article>`;
  }).join('');

  return `<div class="page-shell">
    <header class="top-bar">
      <h1>${SHOP.title}</h1>
      <span class="sub">${SHOP.next}</span>
      <span class="spacer"></span>
      <div class="hints">${SHOP.hints.map(renderHintItem).join('')}</div>
    </header>
    <main class="shop6-grid">${cols}</main>
  </div>`;
};

/* ============================================================================
   PAGE 2: SHOP2
   ============================================================================ */
const renderShop2 = () => {
  const cols = SHOP2.map((p) => `<article class="player-col" style="--p:${p.color}">
    ${renderNameplate(p)}
    ${renderHpStrip(p, true)}
    ${renderTabs(p.tab)}
    <div class="shop2-body">
      <div class="shop2-left">
        <div class="zone-offers">
          ${secHead('Angebote')}
          <div class="offer-list">${renderOfferList(p.offers, { rich: true })}</div>
        </div>
        <div class="zone-gear">
          ${secHead('Deine Ausrüstung')}
          <div class="gear-list">${p.gear.map(renderGearRow).join('')}</div>
          ${renderStash(p)}
        </div>
      </div>
      <div class="shop2-right">
        ${secHead('Genaue Werte')}
        ${renderExactNormal(p, { rich: true })}
      </div>
    </div>
    ${renderFoot(p, true)}
  </article>`).join('');

  return `<div class="page-shell">
    <header class="top-bar">
      <h1>${SHOP.title}</h1>
      <span class="sub">${SHOP.next}</span>
      <span class="spacer"></span>
      <div class="hints">${SHOP.hints.map(renderHintItem).join('')}</div>
    </header>
    <main class="shop2-grid">${cols}</main>
  </div>`;
};

/* ============================================================================
   PAGE 3: FIGHT6
   ============================================================================ */
const renderFight6 = () => {
  const bossPct = (FIGHT6.boss.hp[0] / FIGHT6.boss.hp[1]) * 100;
  const units = FIGHT6.players.map((p) => {
    const [now, full] = p.hp;
    const pct = now / full;
    const gonePct = Math.round((1 - pct) * 100);
    const low = pct < 0.28;
    const isFull = now >= full;
    const slotsHtml = p.slots.map(([ico, lbl, wait, k], idx) => `<div class="hud-slot${idx === 0 ? ' primary' : ''}">
      <div class="hud-slot-box">
        ${icon(ico)}
        ${wait > 0 ? `<span class="cd-veil" style="height:${Math.round(wait * 100)}%"></span>` : ''}
        ${lbl ? `<span class="slot-val">${glue(lbl)}</span>` : ''}
      </div>
      ${key(k)}
    </div>`).join('');

    return `<div class="hud-unit${low ? ' low' : ''}${isFull ? ' full' : ''}" style="--p:${p.color};--gone:${gonePct}%">
      <div class="hud-portrait">
        <span class="face-layer face-pale">${icon(p.face)}</span>
        <span class="face-layer face-alive">${icon(p.face)}</span>
        <span class="hp-cut"></span>
      </div>
      <div class="hud-right">
        <div class="hud-top">
          <span class="hud-id">${p.short}</span>
          <span class="hud-hp">${sign('heart')}<span>${now}</span><small>/${full}</small></span>
          <span class="hud-coins"><span>${p.coins}</span>${icon('thing-coin')}</span>
        </div>
        ${hpBar(now, now, full)}
        <div class="hud-slots">${slotsHtml}</div>
      </div>
    </div>`;
  }).join('');

  return `<main class="fight fight-page">
    <div class="hud-wave">
      <div class="w-main"><span>Welle ${FIGHT6.wave}</span><small>/${FIGHT6.goal}</small></div>
      <div class="w-left">${FIGHT6.left} übrig</div>
    </div>
    <div class="hud-boss">
      <div class="boss-face">${icon(FIGHT6.boss.icon)}</div>
      <div class="boss-head">
        <b class="boss-name">${FIGHT6.boss.name}</b>
        <span class="boss-hp-text">${fmtNum(FIGHT6.boss.hp[0])} / ${fmtNum(FIGHT6.boss.hp[1])}</span>
      </div>
      <div class="boss-bar"><u style="width:${bossPct}%"></u></div>
    </div>
    <section class="hud-players">${units}</section>
  </main>`;
};

/* ============================================================================
   PAGE 4: MENU
   ============================================================================ */
const renderMenu = () => {
  const entries = MENU.entries.map((e) => `<div class="menu-entry${e.selected ? ' selected' : ''}">
    <span class="e-mark">${e.selected ? sign('play') : sign('right')}</span>
    <b class="e-label">${e.label}</b>
    <span class="e-short">${e.short}</span>
    <span class="e-key">${e.selected ? key('A') : ''}</span>
  </div>`).join('');

  const [dev, lang] = MENU.corners;

  return `<main class="menu-page">
    <div class="menu-veil">
      <div class="menu-center">
        <h1 class="menu-logo"><span class="part-a">${MENU.titleParts[0]}</span><span class="part-b">${MENU.titleParts[1]}</span></h1>
        <div class="menu-best">${sign('crown')}<span>${MENU.best}</span></div>
        <nav class="menu-entries">${entries}</nav>
      </div>
      <footer class="menu-foot">
        <button class="menu-corner">${sign('flask')}<span>${dev.label}</span><small>${dev.short}</small></button>
        <div class="menu-meta-bar">
          ${MENU.hints.map(renderHintItem).join('')}
          <span class="menu-version">${MENU.version}</span>
        </div>
        <button class="menu-corner">${icon(lang.icon)}<span>${lang.fullLabel}</span></button>
      </footer>
    </div>
  </main>`;
};

/* ============================================================================
   PAGE 5: CHOICE6
   ============================================================================ */
const renderChoice6 = () => {
  const cards = CHOICE.players.map((p) => {
    const isReady = p.state === 'ready';
    const stateHtml = isReady
      ? `<span class="status-chip is-ready">${sign('check')}<span>Bereit</span></span>`
      : `<span class="status-chip is-choosing"><span>Wählt …</span></span>`;

    const rightChip = p.bot
      ? `<span class="bot-skills">${p.skills.map((s) => `<span class="${s === p.skill ? 'on' : ''}">${s}</span>`).join('')}</span>`
      : '';

    const traits = [
      ...p.plus.map((t) => `<span class="trait-line up">${sign('up')}<span>${t}</span></span>`),
      ...p.minus.map((t) => `<span class="trait-line down">${sign('down')}<span>${t}</span></span>`),
    ].join('');

    const weapons = p.weapons.map((w) => `<div class="kit-row">
      ${sock(w.icon)}
      <div><div class="k-title"><b class="k-name">${w.name}</b><span class="k-kind">${w.kind}</span></div></div>
    </div>`).join('');

    const abilities = p.abilities.map((a) => `<div class="kit-row">
      ${sock(a.icon)}
      <div>
        <div class="k-title"><b class="k-name">${a.name}</b><span class="k-kind">${a.kind === 'Hilfsfähigkeit' ? 'Hilfe' : 'Spezial'}</span></div>
        <p class="k-short">${glue(a.short)}</p>
      </div>
    </div>`).join('');

    const passive = `<div class="kit-row">
      ${sock(p.passive.icon)}
      <div>
        <div class="k-title"><b class="k-name">${p.passive.name}</b><span class="k-kind">Passiv</span></div>
        <p class="k-short">${glue(p.passive.short)}</p>
      </div>
    </div>`;

    const bars = p.compared.map((c) => `<div class="cbar-row">
      <span class="cbar-lbl">${c.label}</span>
      <span class="cbar-track"><u style="width:${Math.round(c.share * 100)}%"></u></span>
      <span class="cbar-val">${glue(c.value)}</span>
    </div>`).join('');

    return `<article class="choice-card ${p.state}" style="--p:${p.color}">
      <div class="choice-head">
        <b class="p-name">${p.name}</b>
        <span class="dev-tag">${p.bot ? '' : sign('controller')}<span>${p.device}</span></span>
      </div>
      <div class="choice-hero">
        <div class="choice-picker">
          <span class="choice-arrow${isReady ? ' dim' : ''}">${sign('left')}</span>
          <span class="choice-face">${icon(p.face)}</span>
          <div class="choice-role-box">
            <b class="choice-role">${p.role}</b>
            <span class="choice-line">${p.line}</span>
          </div>
          <span class="choice-arrow${isReady ? ' dim' : ''}">${sign('right')}</span>
        </div>
        <div class="choice-state-row">${stateHtml}${rightChip}</div>
      </div>
      <div class="choice-traits">${traits}</div>
      <div class="choice-kit">
        <div class="kit-group">
          ${secHead('Waffen')}
          ${weapons}
        </div>
        <div class="kit-group">
          ${secHead('Fähigkeiten')}
          ${abilities}
        </div>
        <div class="kit-group">
          ${secHead('Passiv')}
          ${passive}
        </div>
      </div>
      <div class="choice-bars">${bars}</div>
      <div class="choice-card-foot">
        ${hint('R3', 'Details')}
        ${isReady ? hint('X', 'Ändern') : hint('Y', 'Bereit')}
      </div>
    </article>`;
  }).join('');

  const actionBtns = CHOICE.actions.map((a) => {
    const k = a.id === 'go' ? key('Start') : a.id === 'back' ? key('X') : '';
    return `<button class="btn${a.primary ? ' go' : ''}">${k}<span>${a.label}</span></button>`;
  }).join('');

  return `<div class="page-shell">
    <header class="top-bar">
      <h1>${CHOICE.title}</h1>
      <span class="sub">${CHOICE.note}</span>
      <span class="spacer"></span>
      <span class="hint">${sign('controller')}<span>${CHOICE.padsNote}</span></span>
    </header>
    <main class="choice-grid">${cards}</main>
    <footer class="choice-dock">
      <div class="choice-actions">${actionBtns}</div>
      <div class="choice-hints">${CHOICE.hints.map(renderHintItem).join('')}</div>
    </footer>
  </div>`;
};

/* ============================================================================
   PAGE 6: PHONE (915 x 412 landscape, touch >= 44px)
   ============================================================================ */
const renderPhone = () => {
  document.body.classList.add('is-phone');
  const p = ALONE;
  const [now, then, full] = p.hp;

  const offersHtml = p.offers.map((o) => {
    const isOn = hasState(o, 'on');
    const isPoor = hasState(o, 'poor');
    const isLocked = hasState(o, 'locked');
    const effs = renderEffects(o, true);
    if (isOn) {
      return `<button class="phone-offer on">
        <span class="on-top">
          ${sock(o.icon, pips(o.rarity))}
          <b class="o-name">${o.name}</b>
          <span class="o-price">${renderPrice(o)}</span>
        </span>
        <span class="on-bot">${effs}</span>
      </button>`;
    }
    return `<button class="phone-offer${isPoor ? ' poor' : ''}${isLocked ? ' locked' : ''}">
      ${sock(o.icon, pips(o.rarity))}
      <b class="o-name">${o.name}</b>
      <span class="o-price">${renderPrice(o)}</span>
      <span class="o-effects">${effs}</span>
    </button>`;
  }).join('');

  const gearHtml = p.gear.map((g) => {
    const isLeaves = Boolean(g.mark);
    const cls = isLeaves ? 'phone-gear leaves' : `phone-gear ${g.state}`;
    const lvl = isLeaves
      ? `<span class="g-lvl">${ROMAN[g.level]}</span>`
      : `<span class="step">${ROMAN[g.level]}${sign('right')}${ROMAN[g.level + 1]}</span>`;
    const end = isLeaves ? `<span class="leaves-tag">Ersetzt</span>` : coins(g.price);
    return `<button class="${cls}">
      ${sock(g.icon)}
      <span class="g-head"><b class="g-name">${g.name}</b>${lvl}</span>
      <span class="g-end">${end}</span>
      <span class="g-sub">${glue(g.mark ? `${g.kind} · wird getauscht` : g.next)}</span>
    </button>`;
  }).join('');

  const swapHtml = `
    <div class="swap-head">
      <div class="swap-side">${sock('weapon-pistol')}<b>${p.pick.from[1]}</b></div>
      <span class="swap-arrow">${sign('right')}</span>
      <div class="swap-side new-side">${sock(p.pick.icon)}<b>${p.pick.to[1]}</b></div>
    </div>
    ${renderTable(p.pick, { maxRows: 5, showNotes: false, shortCols: true, shortenNames: true })}
    <p class="callout"><span class="tag-k">Neu</span><b>${p.pick.gain[0]}:</b> ${glue(p.pick.gain[2])}</p>
    <button class="phone-btn" style="margin-top:auto">Alle Werte und Stufe III</button>
  `;

  return `<div class="phone-shell" style="--p:${p.color}">
    <header class="phone-top">
      <div class="phone-id">
        <span class="face-tile">${icon(p.face)}</span>
        <b>${p.name}</b>
        <span class="purse">${coins(p.coins)}</span>
      </div>
      <div class="phone-hp-wrap">
        <div class="phone-hp-col">
          <div class="phone-hp-row">
            <span class="hp-heart">${sign('heart')} ${now}/${full}</span>
            <span class="up">${sign('right')} ${then}</span>
          </div>
          ${hpBar(now, then, full)}
        </div>
        <button class="phone-btn"><span>Heilen</span>${coins(p.heal)}</button>
      </div>
      <nav class="phone-tabs">
        <button class="phone-btn tab-on">Angebote</button>
        <button class="phone-btn">Werte</button>
        <button class="phone-btn">Runde</button>
      </nav>
      <button class="phone-btn icon-only" aria-label="Menü">${sign('pause')}</button>
    </header>
    <main class="phone-main">
      <section class="phone-pane">
        ${secHead('Angebote')}
        ${offersHtml}
      </section>
      <section class="phone-pane exact-pane">
        ${secHead('Waffe tauschen')}
        ${swapHtml}
      </section>
      <section class="phone-pane">
        ${secHead('Deine Ausrüstung')}
        ${gearHtml}
        ${renderStash(p)}
      </section>
    </main>
    <footer class="phone-foot">
      <button class="phone-btn">${sign('locked')}<span>Sperren</span></button>
      <button class="phone-btn"><span>Würfeln</span>${coins(SHOP.rerollCost)}</button>
      <button class="phone-btn"><span>Details</span></button>
      <button class="phone-btn go"><span>Tauschen</span>${coins(p.pick.price)}</button>
      <button class="phone-btn ready-alt">${sign('check')}<span>Bereit</span></button>
    </footer>
  </div>`;
};

const PAGES = {
  shop6: renderShop6,
  shop2: renderShop2,
  fight6: renderFight6,
  menu: renderMenu,
  choice6: renderChoice6,
  phone: renderPhone,
};

const waitImages = () => Promise.all(
  [...document.images].map((img) => (
    img.complete ? Promise.resolve() : new Promise((r) => { img.onload = r; img.onerror = r; })
  )),
);

const run = async () => {
  const pageName = new URLSearchParams(location.search).get('page') ?? 'shop6';
  await loadSigns();
  const render = PAGES[pageName] ?? renderShop6;
  document.body.innerHTML = render();
  await Promise.all([document.fonts.ready, waitImages()]);
  document.body.dataset.ready = '1';
};

run();

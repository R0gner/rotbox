import { ALONE, CHOICE, COLORS, FIGHT6, MENU, PLAYERS, SHOP, SHOP2 } from '../facts3.js';

const SIGNS = [
  'up', 'down', 'right', 'left', 'check', 'cross', 'locked', 'unlocked',
  'heart', 'one', 'shield', 'reach', 'swords', 'speed', 'move', 'bolt',
  'sparkle', 'heal', 'spikes', 'dice', 'blade', 'bullet', 'zombie',
  'pause', 'dead', 'press-stick', 'flask', 'controller', 'crown',
];
const signs = {};

async function loadSigns() {
  await Promise.all(SIGNS.map(async (id) => {
    const res = await fetch(`/icons/ui-${id}.svg`);
    const txt = await res.text();
    signs[id] = txt.replace('<svg', '<svg class="sign" aria-hidden="true"');
  }));
}

const sign = (id) => signs[id] ?? '';
const icon = (id) => `<img class="icon" src="/icons/${id}.svg" alt="">`;
const kbd = (label) => `<kbd>${label === 'R3' ? sign('press-stick') : ''}${label}</kbd>`;
const coins = (n, cls = '') => `<span class="coins ${cls}">${n}${icon('thing-coin')}</span>`;
const has = (o, s) => (o.state ?? '').split(' ').includes(s);
const rare = (n) => `<span class="rare">${'<u></u>'.repeat(n + 1)}</span>`;
const slot = (id, extra = '') => `<span class="slot">${icon(id)}${extra}</span>`;
const portrait = (face) => `<span class="portrait">${icon(face)}</span>`;
const bar = ([now, then, full]) => `<span class="bar"><u class="now" style="width:${(now / full) * 100}%"></u><u class="then" style="width:${Math.max(0, (then - now) / full) * 100}%"></u></span>`;
const secHead = (title) => `<div class="sec-head"><span>${title}</span><i class="rule"></i></div>`;

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
const PURPOSE = { one: ['one', 'Einer'], safe: ['shield', 'Schutz'], reach: ['reach', 'Reichweite'] };
const purposeTag = (id) => (id && PURPOSE[id] ? `<span class="purpose-tag">${sign(PURPOSE[id][0])}${PURPOSE[id][1]}</span>` : '');
const glue = (text) => text.replace(/(\d) (%|s\b)/g, '$1\u00a0$2');
const fmtNum = (n) => n.toLocaleString('de-DE');

function shortStat(d) {
  const shortLabel = {
    'Schaden/s': 'Schaden',
    'Aufladung/Kill': 'Aufl./Kill',
    'Sammelradius': 'Radius',
    'Ausweichen': 'Ausw.',
  }[d.stat] ?? d.stat;
  return `<i class="${d.dir}">${sign(d.sign)}${d.by} ${shortLabel}</i>`;
}

function offerEndHtml(o) {
  const isOn = has(o, 'on');
  const isSold = has(o, 'sold');
  const isPoor = has(o, 'poor');
  const isLocked = has(o, 'locked');
  if (isSold) {
    return `<span class="sold-tag">${sign('check')}Gekauft</span>`;
  }
  const price = coins(o.price, isPoor ? 'poor' : '');
  const wrapped = isOn ? `<span class="price-box">${price}</span>` : price;
  return `${isLocked ? sign('locked').replace('class="sign"', 'class="sign lock-ico"') : ''}${wrapped}`;
}

function offerRow(o, { dense = true, showMeta = false, showWords = false, tag = 'div', extraCls = '' } = {}) {
  const wordsHtml = showWords
    ? `<div class="offer-words">${o.does.filter((d) => d.words).map((d) => `<i class="${d.dir}">${sign(d.dir)}${d.words}</i>`).join('')}</div>`
    : '';
  const effects = dense ? o.does.slice(0, 2).map(shortStat).join('') : o.does.map(shortStat).join('');
  const metaText = showMeta ? `<small class="offer-meta">${has(o, 'locked') ? 'gesperrt' : o.meta}</small>` : '';
  return `<${tag} class="${extraCls || 'offer-row'} ${o.state ?? ''}">
    ${slot(o.icon, rare(o.rarity))}
    <div class="offer-body">
      <div class="offer-line1">
        <span class="offer-name-wrap"><b class="offer-name">${o.name}</b>${metaText}</span>
        <span class="offer-end">${offerEndHtml(o)}</span>
      </div>
      ${wordsHtml}
      <div class="offer-does">${effects}</div>
    </div>
  </${tag}>`;
}

function exactTable(pick, { maxRows = 6, notes = true, compactHead = false } = {}) {
  const fromLbl = compactHead ? pick.from[0] : (pick.from[1] ?? pick.from[0]);
  const toLbl = compactHead ? pick.to[0] : (pick.to[1] ?? pick.to[0]);
  const rows = pick.rows.slice(0, maxRows).map((r) => `
    <tr class="${r.dir}">
      <td>${r.name}</td>
      <td class="was">${r.was}</td>
      <td class="will">${r.will}</td>
      <td class="diff">${r.dir ? sign(r.dir) : ''}${r.by}</td>
    </tr>
    ${notes && r.note ? `<tr class="note-row"><td colspan="4">${glue(r.note)}</td></tr>` : ''}
  `).join('');
  return `<table class="stat-table">
    <thead><tr><th>Wert</th><th>${fromLbl}</th><th>${toLbl}</th><th>Diff.</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}

function gearRow(g, { showFullSub = false, shortReplace = false, tag = 'div', cls = 'gear-row' } = {}) {
  const isReady = g.state === 'ready';
  const isLeaves = g.state === 'leaves' || Boolean(g.mark);
  const isLearn = g.state === 'learn' && !isLeaves;
  const stateCls = isLeaves ? 'leaves' : g.state;
  const step = `<span class="gear-step">${ROMAN[g.level]}${sign('right')}${ROMAN[g.level + 1]}</span>`;
  let midCol = '';
  let endCol = '';
  if (isLeaves) {
    midCol = `<span class="gear-lvl">${ROMAN[g.level]}</span>`;
    endCol = `<span class="leaves-mark">${shortReplace ? 'Ersetzt' : 'Würde ersetzt'}</span>`;
  } else if (isReady) {
    midCol = step;
    const price = coins(g.price);
    endCol = g.on ? `<span class="price-box">${price}</span>` : price;
  } else if (isLearn) {
    midCol = `<span class="gear-lvl">${ROMAN[g.level]}</span>`;
    endCol = `<span class="learn-wrap"><span class="learn-bar"><u style="width:${g.learnt}%"></u></span><span class="learn-pct">${g.learnt} %</span></span>`;
  }
  const sub = showFullSub && !isLeaves ? g.next : g.kind;
  return `<${tag} class="${cls} ${stateCls} ${g.on ? 'on' : ''}">
    ${slot(g.icon)}
    <div class="gear-mid">
      <b class="gear-name">${g.name}</b>
      <small class="gear-sub">${sub}</small>
    </div>
    ${midCol}
    ${endCol}
  </${tag}>`;
}

function stashStrip(p) {
  return `<div class="stash">${p.stash.map(([id, n]) => slot(id, n ? `<b class="many">${n}</b>` : '')).join('')}</div>`;
}

function healthStrip(p, healLabel = 'Heilen') {
  const [now, then, full] = p.hp;
  const canHeal = p.heal > 0 && then > now;
  const numHtml = canHeal
    ? `<span class="health-num">${sign('heart')}${now}<span class="heal-to">${sign('right')}${then}</span><small>/ ${full}</small></span>`
    : `<span class="health-num">${sign('heart')}${now}<small>/ ${full}</small></span>`;
  const rightHtml = canHeal
    ? `<span class="heal-tag">${healLabel} ${coins(p.heal)}</span>`
    : `<span class="heal-full">Leben voll</span>`;
  return `<div class="health-top">${numHtml}${rightHtml}</div>${bar(p.hp)}`;
}

function topbarShop() {
  return `<header class="topbar">
    <h1>${SHOP.title}</h1>
    <span class="sub">${SHOP.next}</span>
    <i class="spacer"></i>
    <div class="hints">
      <span class="hint-pair">${kbd('LB')}${kbd('RB')}Seite</span>
      <span class="hint-pair">${kbd('R3')}Details</span>
      <span class="hint-pair">${kbd('X')}Zurück</span>
      <span class="hint-pair">${kbd('Start')}Menü</span>
    </div>
  </header>`;
}

/* ==========================================================================
   PAGE: shop6
   ========================================================================== */
function exactPanelShop6(p) {
  if (p.ready) {
    return `<div class="col-exact">
      <div class="ready-box">
        <span class="ready-stamp">${sign('check')}</span>
        <b>Bereit</b>
        <p>${p.waitingText ?? SHOP.waiting}</p>
      </div>
    </div>`;
  }
  if (p.swap) {
    const swapRows = p.pick.rows.slice(0, 5).map((r) => ({
      ...r,
      name: r.name.replace('Tempo beim Angreifen', 'Angriffstempo'),
    }));
    return `<div class="col-exact">
      <div class="swap-pair">
        <div class="swap-side">${slot(p.swap[1])}<b>Pistole II</b></div>
        <span class="swap-arrow">${sign('right')}</span>
        <div class="swap-side new">${slot(p.pick.icon)}<b>${p.pick.name}</b></div>
      </div>
      ${exactTable({ ...p.pick, rows: swapRows }, { maxRows: 5, notes: false, compactHead: true })}
      <p class="exact-note lost"><span class="lbl">Verlierst</span>Pistole II (Platz da!)</p>
      <p class="exact-note gain"><span class="lbl">Gewinnst</span><strong>${p.pick.gain[0]}</strong> ${purposeTag(p.pick.gain[1])}${glue(p.pick.gain[2])}</p>
    </div>`;
  }
  const pk = p.pick;
  const stepHtml = pk.step ? `<span class="step-inline">${pk.step[0]}${sign('right')}${pk.step[1]}</span>` : '';
  const totalHtml = pk.total
    ? `<div class="exact-total"><small>Insgesamt</small>${pk.total.filter((t) => t[2]).map(([a, b, dir]) => `<span class="${dir}">${a} <b>${b}</b></span>`).join('')}</div>`
    : '';
  const gainHtml = pk.gain
    ? `<p class="exact-note gain"><span class="lbl">Neu</span><strong>${pk.gain[0]}</strong> ${purposeTag(pk.gain[1])}${glue(pk.gain[2])}</p>`
    : '';
  const keepHtml = pk.keep
    ? `<p class="exact-note kept"><span class="lbl">Bleibt</span><strong>${pk.keep[0]}</strong> ${glue(pk.keep[1])}</p>`
    : '';
  const shortMeta = pk.meta.split(' · ').slice(0, 2).join(' · ');
  const compactRows = pk.rows.map((r) => ({
    ...r,
    name: r.name.replace('Schaden/s, ein Ziel', 'Schaden/s Ziel').replace('Schaden/s, Menge', 'Schaden/s Menge'),
  }));
  return `<div class="col-exact">
    <div class="exact-head">
      ${slot(pk.icon)}
      <div class="exact-title">
        <b>${pk.name} ${stepHtml}</b>
        <small>${shortMeta}</small>
      </div>
      ${coins(pk.price, pk.poor ? 'poor' : '')}
    </div>
    ${pk.step ? '' : `<p class="exact-say">${pk.say}</p>`}
    ${exactTable({ ...pk, rows: compactRows }, { maxRows: 4, notes: !pk.step, compactHead: true })}
    ${totalHtml}
    ${gainHtml}
    ${keepHtml}
  </div>`;
}

function statsTabShop6(p) {
  const showNotesFor = new Set(['Rüstung', 'Nahkampf', 'Tempo']);
  const groups = (p.statsDetail ?? []).map((g) => `
    <div class="stat-group">
      <h4>${g.group}</h4>
      <table class="stat-table">
        <thead><tr><th>Wert</th><th>Basis</th><th>Bonus</th><th>Ges.</th></tr></thead>
        <tbody>
          ${g.rows.map((r) => `
            <tr class="${r.dir}">
              <td>${r.name}</td>
              <td class="was">${r.base}</td>
              <td class="was">${r.bonus}</td>
              <td class="will">${r.total}</td>
            </tr>
            ${r.note && showNotesFor.has(r.name) ? `<tr class="note-row"><td colspan="4">${glue(r.note)}</td></tr>` : ''}
          `).join('')}
        </tbody>
      </table>
    </div>
  `).join('');
  return `<div class="col-stats-tab">${groups}</div>`;
}

function tabsStrip(activeTab, full = false) {
  const labels = full
    ? [['offers', 'Angebote'], ['stats', 'Meine Werte'], ['last', 'Letzte Runde']]
    : [['offers', 'Angebote'], ['stats', 'Werte'], ['last', 'Runde']];
  return `<div class="${full ? 'shop2-tabs' : 'col-tabs'}">
    ${kbd('LB')}
    <div class="tab-list">
      ${labels.map(([id, txt]) => `<span class="tab-item ${activeTab === id ? 'on' : ''}">${txt}</span>`).join('')}
    </div>
    ${kbd('RB')}
  </div>`;
}

function footShop6(p) {
  if (p.swap) {
    return `<div class="col-foot">
      <div class="col-acts">
        <span class="hint">${kbd('R3')}Details</span>
      </div>
      <div class="col-btns">
        <button class="btn">${kbd('X')}Behalten</button>
        <button class="btn go">${kbd('A')}Tauschen ${coins(p.pick.price)}</button>
      </div>
    </div>`;
  }
  if (p.ready) {
    return `<div class="col-foot">
      <div class="col-acts">
        <span class="hint">${kbd('X')}Abbrechen</span>
        <span class="hint">${kbd('R3')}Details</span>
      </div>
      <div class="col-btns">
        <button class="btn off">${kbd('RT')}Würfeln</button>
        <button class="btn ready-done">${sign('check')}Bereit</button>
      </div>
    </div>`;
  }
  const isPoor = p.act.startsWith('Zu');
  const isUpgrade = p.act === 'Verbessern';
  const actHtml = isPoor
    ? `<span class="hint no">Zu wenig Münzen</span>`
    : `<span class="hint">${kbd('A')}${p.act}</span>`;
  const lockHtml = isUpgrade || p.tab === 'stats' ? '' : `<span class="hint">${kbd('LT')}Sperren</span>`;
  const detailsHtml = `<span class="hint">${kbd('R3')}Details</span>`;
  return `<div class="col-foot">
    <div class="col-acts">${p.tab === 'stats' ? '' : actHtml}${lockHtml}${detailsHtml}</div>
    <div class="col-btns">
      <button class="btn">${kbd('RT')}Würfeln ${coins(SHOP.rerollCost)}</button>
      <button class="btn go">${kbd('Y')}Bereit <small>halten</small></button>
    </div>
  </div>`;
}

function renderShop6() {
  const cols = PLAYERS.map((p) => {
    const isStats = p.tab === 'stats';
    const compactOffers = p.offers.length > 5;
    const middle = isStats
      ? statsTabShop6(p)
      : `<div class="col-offers ${compactOffers ? 'compact' : ''}">
          ${secHead('Angebote')}
          ${p.offers.map((o) => offerRow(o, { dense: true })).join('')}
        </div>
        ${exactPanelShop6(p)}`;
    return `<article class="col ${p.ready ? 'is-ready' : ''}" style="--p:${p.color}">
      <div class="col-head">
        ${portrait(p.face)}
        <div class="col-id"><b>${p.name}</b><small>${p.role}</small></div>
        <span class="col-purse">${coins(p.coins)}</span>
      </div>
      <div class="col-health">${healthStrip(p)}</div>
      ${tabsStrip(p.tab, false)}
      ${middle}
      <div class="col-gear">
        ${secHead('Deine Ausrüstung')}
        ${p.gear.map((g) => gearRow(g)).join('')}
        ${stashStrip(p)}
      </div>
      ${footShop6(p)}
    </article>`;
  }).join('');
  return `<div class="screen">${topbarShop()}<main class="shop6-grid">${cols}</main></div>`;
}

/* ==========================================================================
   PAGE: shop2
   ========================================================================== */
function renderShop2() {
  const summaryKeys = [
    ['Max. Leben', 'hp'],
    ['Rüstung', 'armor'],
    ['Regeneration', 'regen'],
    ['Tempo', 'speed'],
    ['Nahkampf', 'melee'],
    ['Angriffstempo', 'attackSpeed'],
    ['Stacheln', 'thorns'],
    ['Glück', 'luck'],
  ];
  const cols = SHOP2.map((p) => {
    const pk = p.pick;
    const stepHtml = pk.step ? `<span class="step-inline">${pk.step[0]}${sign('right')}${pk.step[1]}</span>` : '';
    let reachHtml = '';
    if (pk.total) {
      const pairs = [];
      for (let i = 0; i < pk.total.length; i += 2) {
        const a = pk.total[i], b = pk.total[i + 1];
        pairs.push(`<tr>
          <td class="r-lbl">${a[0]}</td><td class="r-val ${a[2] || 'same'}">${a[1]}</td>
          ${b ? `<td class="r-lbl">${b[0]}</td><td class="r-val ${b[2] || 'same'}">${b[1]}</td>` : '<td></td><td></td>'}
        </tr>`);
      }
      reachHtml = `<div>${secHead('Wirkt auf')}<table class="reach-table"><tbody>${pairs.join('')}</tbody></table></div>`;
    }
    const gainHtml = pk.gain
      ? `<p class="exact-note gain"><span class="lbl">Neu</span><strong>${pk.gain[0]}</strong> ${purposeTag(pk.gain[1])}${glue(pk.gain[2])}</p>`
      : '';
    const keepHtml = pk.keep
      ? `<p class="exact-note kept"><span class="lbl">Bleibt</span><strong>${pk.keep[0]}</strong> ${glue(pk.keep[1])}</p>`
      : '';
    const ownStats = `<div class="shop2-own-stats">
      ${secHead('Deine Werte')}
      <div class="own-stats-grid">
        ${summaryKeys.map(([lbl, key]) => `<div class="own-stat-row"><span>${lbl}</span><b>${p.stats[key]}</b></div>`).join('')}
      </div>
    </div>`;
    const isUpgrade = p.act === 'Verbessern';
    return `<article class="col shop2-col" style="--p:${p.color}">
      <div class="shop2-head">
        <div class="shop2-who">
          ${portrait(p.face)}
          <div class="col-id"><b>${p.name}</b><small>${p.role}</small></div>
        </div>
        <div class="shop2-health">${healthStrip(p, `Heilen auf ${p.hp[1]}`)}</div>
        <span class="shop2-purse">${coins(p.coins)}</span>
      </div>
      ${tabsStrip(p.tab, true)}
      <div class="shop2-body">
        <div class="shop2-left">
          <div class="shop2-offers">
            ${secHead('Angebote')}
            ${p.offers.map((o) => offerRow(o, { dense: false, showMeta: true, showWords: true })).join('')}
          </div>
          <div class="shop2-gear">
            ${secHead('Deine Ausrüstung')}
            ${p.gear.map((g) => gearRow(g, { showFullSub: true })).join('')}
            ${stashStrip(p)}
          </div>
        </div>
        <div class="shop2-right">
          ${secHead('Genaue Werte')}
          <div class="exact-head">
            ${slot(pk.icon)}
            <div class="exact-title">
              <b>${pk.name} ${stepHtml}</b>
              <small>${pk.meta}</small>
            </div>
            ${coins(pk.price, pk.poor ? 'poor' : '')}
          </div>
          <p class="exact-say">${pk.say}</p>
          ${exactTable(pk, { maxRows: 8, notes: true, compactHead: false })}
          ${reachHtml}
          ${gainHtml}
          ${keepHtml}
          ${ownStats}
        </div>
      </div>
      <div class="shop2-foot">
        <div class="hints-row">
          <span class="hint">${kbd('A')}${p.act}</span>
          ${isUpgrade ? '' : `<span class="hint">${kbd('LT')}Sperren</span>`}
          <span class="hint">${kbd('R3')}Details</span>
        </div>
        <div class="btns-row">
          <button class="btn">${kbd('RT')}Neu würfeln ${coins(SHOP.rerollCost)}</button>
          <button class="btn go">${kbd('Y')}Bereit <small>halten</small></button>
        </div>
      </div>
    </article>`;
  }).join('');
  return `<div class="screen">${topbarShop()}<main class="shop2-grid">${cols}</main></div>`;
}

/* ==========================================================================
   PAGE: fight6
   ========================================================================== */
function renderFight6() {
  const b = FIGHT6.boss;
  const bossPct = (b.hp[0] / b.hp[1]) * 100;
  const units = FIGHT6.players.map((p) => {
    const [now, full] = p.hp;
    const share = now / full;
    const gone = (1 - share) * 100;
    const low = share < 0.25;
    const tools = p.slots.map(([ico, val, wait, key], idx) => `
      <div class="hud-tool ${idx === 0 && !wait ? 'main' : ''} ${wait ? 'waits' : ''}">
        <div class="hud-tile">
          ${icon(ico)}
          ${wait ? `<u class="wait" style="height:${wait * 100}%"></u>` : ''}
          ${val ? `<b class="val">${val}</b>` : ''}
        </div>
        <kbd>${key}</kbd>
      </div>
    `).join('');
    return `<div class="hud-unit ${low ? 'low' : ''}" style="--p:${p.color}">
      <div class="hud-face" style="--gone:${gone}%">
        <span class="face-pale">${icon(p.face)}</span>
        <span class="face-alive">${icon(p.face)}</span>
        ${gone > 0 ? '<u></u>' : ''}
      </div>
      <div class="hud-right">
        <div class="hud-top">
          <span class="hud-life">
            <b class="hud-id">${p.short}</b>
            <span class="hud-heart">${sign('heart')}</span>
            <b class="hud-hp">${now}</b>
            <small class="hud-hp-max">/${full}</small>
          </span>
          <span class="hud-coins">${p.coins}${icon('thing-coin')}</span>
        </div>
        <span class="bar hud-bar"><u class="now" style="width:${share * 100}%"></u></span>
        <div class="hud-slots">${tools}</div>
      </div>
    </div>`;
  }).join('');

  return `<main class="fight">
    <img class="fight-bg" src="${FIGHT6.field}" alt="" data-free>
    <div class="fight-wave">
      <b>Welle ${FIGHT6.wave}<small>/${FIGHT6.goal}</small></b>
      <p>${FIGHT6.left} übrig</p>
    </div>
    <div class="fight-boss">
      <span class="boss-mask">${icon(b.icon)}</span>
      <div class="boss-head">
        <b>${b.name}</b>
        <span>${fmtNum(b.hp[0])} / ${fmtNum(b.hp[1])}</span>
      </div>
      <span class="boss-bar"><u style="width:${bossPct}%"></u></span>
    </div>
    <section class="hud-strip">${units}</section>
  </main>`;
}

/* ==========================================================================
   PAGE: menu
   ========================================================================== */
function renderMenu() {
  const entries = MENU.entries.map((e) => `
    <div class="menu-entry ${e.selected ? 'on' : ''}" style="--p:${COLORS[0]}">
      <div class="menu-entry-text">
        <b>${e.label}</b>
        <small>${e.short}</small>
      </div>
      ${e.selected ? kbd('A') : ''}
    </div>
  `).join('');
  const [dev, lang] = MENU.corners;
  return `<main class="menu-screen">
    <img class="fight-bg" src="${FIGHT6.field}" alt="" data-free>
    <div class="menu-veil" data-free></div>
    <section class="menu-center">
      <div class="menu-logo">
        <h1><span>${MENU.titleParts[0]}</span><span class="box">${MENU.titleParts[1]}</span></h1>
        <span class="menu-best">${sign('crown')}${MENU.best}</span>
      </div>
      <nav class="menu-list">${entries}</nav>
    </section>
    <footer class="menu-foot">
      <button class="menu-corner">${sign('flask')}<span>${dev.label}</span></button>
      <div class="menu-mid-foot">
        ${MENU.hints.map(([k, txt]) => `<span class="hint">${kbd(k)}${txt}</span>`).join('')}
        <span class="menu-ver">${MENU.version}</span>
      </div>
      <button class="menu-corner right">${icon(lang.icon)}<span>${lang.label}</span></button>
    </footer>
  </main>`;
}

/* ==========================================================================
   PAGE: choice6
   ========================================================================== */
function renderChoice6() {
  const cols = CHOICE.players.map((p) => {
    const isReady = p.state === 'ready';
    const kit = [
      ...p.weapons.map((k) => `
        <div class="kit-item">
          ${slot(k.icon)}
          <div><div class="kit-item-top"><b>${k.name}</b><small>${k.kind}</small></div></div>
        </div>
      `),
      ...p.abilities.map((k) => `
        <div class="kit-item">
          ${slot(k.icon)}
          <div>
            <div class="kit-item-top"><b>${k.name}</b><small>${k.kind.replace('Hilfsfähigkeit', 'Hilfe').replace('Spezialfähigkeit', 'Spezial')}</small></div>
            <p>${k.short}</p>
          </div>
        </div>
      `),
    ].join('');
    const traits = [
      ...p.plus.map((t) => `<div class="ch-trait up">${sign('up')}<span>${t}</span></div>`),
      ...p.minus.map((t) => `<div class="ch-trait down">${sign('down')}<span>${t}</span></div>`),
    ].join('');
    const bars = p.compared.map((c) => `
      <div class="ch-bar-row">
        <span>${c.label}</span>
        <span class="bar"><u class="stat-fill" style="width:${c.share * 100}%"></u></span>
        <b>${c.value}</b>
      </div>
    `).join('');
    let foot = '';
    if (p.bot) {
      foot = `<div class="bot-skills">${p.skills.map((s) => `<span class="bot-skill ${s === p.skill ? 'on' : ''}">${s}</span>`).join('')}</div>
        <button class="btn ready-done">${sign('check')}Bereit</button>`;
    } else if (isReady) {
      foot = `<div class="ch-foot-hint"><span class="hint">${kbd('X')}Ändern</span><span class="hint">${kbd('R3')}Details</span></div>
        <button class="btn ready-done">${sign('check')}Bereit</button>`;
    } else {
      foot = `<div class="ch-foot-hint"><span class="hint">${kbd('A')}Wählen</span><span class="hint">${kbd('R3')}Details</span></div>
        <button class="btn go">${kbd('Y')}Bereit <small>halten</small></button>`;
    }
    return `<article class="col ${isReady ? 'is-ready' : 'is-choosing'}" style="--p:${p.color}">
      <div class="ch-head">
        <div class="ch-who"><b>${p.name}</b><small>${p.device}</small></div>
        <span class="ch-state ${p.state}">${isReady ? `${sign('check')}Bereit` : 'Wählt'}</span>
      </div>
      <div class="ch-hero">
        <div class="ch-picker">
          <span class="ch-arrow">${sign('left')}</span>
          ${portrait(p.face)}
          <span class="ch-arrow">${sign('right')}</span>
        </div>
        <b class="ch-role">${p.role}</b>
        <p class="ch-line">${p.line}</p>
      </div>
      <div class="ch-traits">${traits}</div>
      <div class="ch-kit">
        ${secHead('Ausrüstung')}
        ${kit}
      </div>
      <div class="ch-passive">
        ${slot(p.passive.icon)}
        <div><b>${p.passive.name}</b><p>${p.passive.short}</p></div>
      </div>
      <div class="ch-bars">${bars}</div>
      <div class="ch-foot">${foot}</div>
    </article>`;
  }).join('');

  return `<div class="screen">
    <header class="topbar">
      <h1>${CHOICE.title}</h1>
      <span class="sub">${CHOICE.note}</span>
      <i class="spacer"></i>
      <span class="choice-pads">${sign('controller')}${CHOICE.padsNote}</span>
    </header>
    <main class="choice6-grid">${cols}</main>
    <footer class="choice-bar">
      <div class="choice-actions">
        <button class="btn">${kbd('X')}Zurück</button>
        <button class="btn">${CHOICE.actions[1].label}</button>
        <button class="btn">${CHOICE.actions[2].label}</button>
      </div>
      <div class="choice-actions">
        <button class="btn go">${kbd('Start')}${CHOICE.actions[0].label}</button>
      </div>
      <div class="choice-hints">
        ${CHOICE.hints.slice(0, 4).map(([k, txt, more]) => `<span class="hint">${kbd(k)}${txt}${more ? ` (${more})` : ''}</span>`).join('')}
      </div>
    </footer>
  </div>`;
}

/* ==========================================================================
   PAGE: phone (915 x 412, touch-first, all buttons >= 44px, text >= 12px)
   ========================================================================== */
function renderPhone() {
  const p = ALONE;
  const pk = p.pick;
  const [now, then, full] = p.hp;
  const phoneRows = pk.rows.slice(0, 5).map((r) => ({
    ...r,
    name: r.name.replace('Tempo beim Angreifen', 'Angriffstempo').replace('Schaden/s, ein Ziel', 'Schaden/s Ziel').replace('Schaden/s, Menge', 'Schaden/s Menge'),
  }));
  return `<main class="phone-screen" style="--p:${p.color}">
    <header class="phone-top">
      <div class="phone-who">
        ${portrait(p.face)}
        <div class="phone-id">
          <b>${p.name}</b>
          ${coins(p.coins)}
        </div>
      </div>
      <div class="phone-hp">
        <span class="health-num">${sign('heart')}${now}<span class="heal-to">${sign('right')}${then}</span><small>/ ${full}</small></span>
        ${bar(p.hp)}
      </div>
      <button class="phone-btn">Heilen ${coins(p.heal)}</button>
      <div class="phone-tabs">
        <button class="phone-btn tab on">Angebote</button>
        <button class="phone-btn tab">Werte</button>
        <button class="phone-btn tab">Runde</button>
      </div>
      <button class="phone-btn pause" aria-label="Menü">${sign('pause')}</button>
    </header>
    <section class="phone-body">
      <div class="phone-panel">
        ${secHead('Angebote')}
        <div class="phone-offers">
          ${p.offers.map((o) => offerRow(o, { dense: true, tag: 'button', extraCls: 'phone-offer-btn' })).join('')}
        </div>
      </div>
      <div class="phone-panel exact-col">
        <div class="phone-exact-top">
          <div class="exact-head">
            ${slot(pk.icon)}
            <div class="exact-title">
              <b>${pk.name}</b>
              <small>ersetzt Pistole I · Episch</small>
            </div>
            ${coins(pk.price)}
          </div>
          ${exactTable({ ...pk, rows: phoneRows }, { maxRows: 5, notes: false, compactHead: true })}
          <p class="exact-note gain"><span class="lbl">Neu</span><strong>${pk.gain[0]}</strong> ${purposeTag(pk.gain[1])}${glue(pk.gain[2])}</p>
        </div>
        <button class="phone-btn phone-more-btn">Alle Werte &amp; Stufe III</button>
      </div>
      <div class="phone-panel">
        ${secHead('Deine Ausrüstung')}
        <div class="phone-gear-list">
          ${p.gear.map((g) => gearRow(g, { shortReplace: true, tag: 'button', cls: 'phone-gear-btn' })).join('')}
        </div>
        ${stashStrip(p)}
      </div>
    </section>
    <footer class="phone-foot">
      <button class="phone-btn">${sign('locked')}Sperren</button>
      <button class="phone-btn">Neu würfeln ${coins(SHOP.rerollCost)}</button>
      <button class="phone-btn pick-act">Tauschen ${coins(pk.price)}</button>
      <button class="phone-btn go">Bereit</button>
    </footer>
  </main>`;
}

const PAGES = {
  shop6: renderShop6,
  shop2: renderShop2,
  fight6: renderFight6,
  menu: renderMenu,
  choice6: renderChoice6,
  phone: renderPhone,
};

async function boot() {
  const page = new URLSearchParams(location.search).get('page') || 'shop6';
  await loadSigns();
  document.body.className = `page-${page}`;
  document.body.innerHTML = (PAGES[page] ?? renderShop6)();
  await document.fonts.ready;
  await Promise.all([...document.images].map((img) => img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; })));
  document.body.dataset.ready = '1';
}

boot();

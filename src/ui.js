import { CONTROLS, LANDMARKS, MAIN_QUESTS, ROADS, WATER_LEVEL } from './config.js';
import { biomeAt, clamp, formatTime, heightAt } from './math.js';
import { getMainObjective, xpNeeded } from './state.js';

const ICON_PATHS = {
  coin: '<circle cx="12" cy="12" r="8"/><path d="M14.8 8.7c-.7-.6-1.6-.9-2.7-.9-1.5 0-2.6.7-2.6 1.8 0 2.8 5.4 1.3 5.4 4.2 0 1.3-1.1 2.2-2.9 2.2-1.3 0-2.4-.4-3.2-1.2M12 6.2v11.6"/>',
  herb: '<path d="M19.5 4.5C12 4.2 6.3 7.1 5.2 12.3c-.6 3.1 1.4 5.7 4.5 5.7 5.8 0 8.9-6.2 9.8-13.5Z"/><path d="M4 20c2.4-4.4 5.8-7.5 10.5-9.5M9 14.5l-.3-3.2m3.4 1.1 3 .2"/>',
  wood: '<path d="m5 19 14-14M7.5 4.5l12 12M4 16l4 4M16 4l4 4"/><path d="m8 12 4 4m0-8 4 4"/>',
  crystal: '<path d="m12 3 7 6-7 12-7-12 7-6Z"/><path d="m5 9 7 3 7-3M12 3v9m0 0v9"/>',
  potion: '<path d="M9 3h6M10 3v5l-5 8c-1.2 2 .2 5 2.8 5h8.4c2.6 0 4-3 2.8-5l-5-8V3"/><path d="M7.5 15h9"/>',
  heart: '<path d="M20.8 5.8a5.2 5.2 0 0 0-7.4 0L12 7.2l-1.4-1.4a5.2 5.2 0 0 0-7.4 7.4L12 22l8.8-8.8a5.2 5.2 0 0 0 0-7.4Z"/>',
  stamina: '<path d="m13 2-8 12h7l-1 8 8-12h-7l1-8Z"/>',
  star: '<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/>',
  scroll: '<path d="M6 3h12v18H6a3 3 0 0 1 0-6h12"/><path d="M6 15V3M9 7h6m-6 4h6"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z"/><path d="M9 3v15m6-12v15"/>',
  bag: '<path d="M5 8h14l1 13H4L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/>',
  sound: '<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15 8a5 5 0 0 1 0 8m3-11a9 9 0 0 1 0 14"/>',
  muted: '<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="m16 9 5 5m0-5-5 5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  play: '<path d="m8 5 11 7-11 7V5Z"/>',
  save: '<path d="M5 3h12l3 3v15H4V3h1Z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>',
  home: '<path d="m3 11 9-8 9 8"/><path d="M5 10v11h14V10M9 21v-7h6v7"/>',
  waystone: '<path d="m12 2 6 7-2 11H8L6 9l6-7Z"/><path d="m12 7 2 4-2 5-2-5 2-4Z"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
  sword: '<path d="m14 4 6-2-2 6-9 9-3-3 8-10Z"/><path d="m5 13 6 6m-8-2 4 4m-1-6-3-3"/>',
  paw: '<path d="M8.2 11.2c-1.7.2-3.5-1.2-3.7-3.3-.2-1.8.8-3.1 2.2-3 1.6.1 2.8 1.9 2.7 3.8m5.4 2.5c1.7.2 3.5-1.2 3.7-3.3.2-1.8-.8-3.1-2.2-3-1.6.1-2.8 1.9-2.7 3.8M12 10c-3 0-5.5 4.1-5.5 6.6 0 2.2 1.7 3.2 3.5 2.5 1.3-.5 2.7-.5 4 0 1.8.7 3.5-.3 3.5-2.5C17.5 14.1 15 10 12 10Z"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  arrow: '<path d="M12 3v18m-6-6 6 6 6-6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.1"/>',
};

function icon(name, className = '') {
  return `<svg class="wf-icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ICON_PATHS.info}</svg>`;
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function finite(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function entityPosition(entity) {
  const position = entity?.position || entity?.mesh?.position || entity?.group?.position || entity || {};
  return { x: finite(position.x), z: finite(position.z) };
}

function asArray(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  try {
    return Array.from(value);
  } catch {
    return [];
  }
}

function makeElement(document, tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

export class GameUI {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.document = globalThis.document;
    this.app = this.document?.getElementById('app');
    if (!this.app) throw new Error('GameUI requires an #app element.');
    this.window = this.document.defaultView || globalThis.window;
    this.mode = 'title';
    this.muted = false;
    this.saveAvailable = false;
    this.lastState = null;
    this.lastInfo = {};
    this.mapHitAreas = [];
    this.discoveryTimer = null;
    this.damageTimer = null;

    const controls = CONTROLS.map(([key, label]) => (
      `<div class="wf-control"><kbd>${escapeHTML(key)}</kbd><span>${escapeHTML(label)}</span></div>`
    )).join('');

    this.root = this.document.createElement('div');
    this.root.id = 'wilderfall-ui';
    this.root.className = 'wf-ui';
    this.root.innerHTML = `
      <div id="damage-flash" class="wf-damage-flash" aria-hidden="true"></div>

      <div id="hud" class="wf-hud" hidden>
        <section class="wf-quest-tracker wf-glass" aria-label="Current quest">
          <div class="wf-eyebrow"><span class="wf-quest-rune">◆</span> Current journey</div>
          <h2 id="quest-title">A Spark in the Wild</h2>
          <p id="quest-objective">Speak with Elder Mira in Hearthaven.</p>
          <div class="wf-tracker-hint"><kbd>J</kbd><span>Quest journal</span></div>
        </section>

        <div id="compass" class="wf-compass" role="img" aria-label="Facing north, 0 degrees">
          <div class="wf-compass__window">
            <div id="compass-tape" class="wf-compass__tape" aria-hidden="true"></div>
            <span class="wf-compass__needle" aria-hidden="true"></span>
          </div>
          <div class="wf-compass__heading"><strong id="compass-direction">N</strong><span id="compass-degrees">000°</span></div>
        </div>

        <aside class="wf-minimap-wrap" aria-label="Area information">
          <div class="wf-place wf-glass">
            <div class="wf-place__time"><span class="wf-sun" aria-hidden="true">☼</span><span id="time-text">07:40</span></div>
            <div id="location-text" class="wf-place__name">Hearthaven</div>
          </div>
          <div class="wf-minimap-frame">
            <canvas id="minimap" class="wf-minimap" width="192" height="192" role="img" aria-label="North-up local area map"></canvas>
            <span class="wf-minimap__north" aria-hidden="true">N</span>
            <span class="wf-minimap__corner wf-minimap__corner--tl" aria-hidden="true"></span>
            <span class="wf-minimap__corner wf-minimap__corner--br" aria-hidden="true"></span>
          </div>
          <div class="wf-map-hint"><kbd>M</kbd><span>World map</span></div>
        </aside>

        <section id="boss-panel" class="wf-boss" aria-label="Boss health" hidden>
          <div class="wf-boss__heading"><span id="boss-name">The Hollow Warden</span><span id="boss-health-text">100%</span></div>
          <div class="wf-boss__track" role="progressbar" aria-label="Boss health" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100">
            <div id="boss-health-bar" class="wf-boss__fill"></div>
          </div>
        </section>

        <section class="wf-vitals wf-glass" aria-label="Player status">
          <div class="wf-vitals__topline">
            <div class="wf-level"><span class="wf-level__badge" id="level-text">1</span><span><small>Wanderer</small><strong>Level <span id="level-label">1</span></strong></span></div>
            <div class="wf-resource wf-resource--gold" title="Gold">${icon('coin')}<span id="gold-count">0</span></div>
          </div>
          <div class="wf-vital">
            <div class="wf-vital__label">${icon('heart')}<span>Health</span><strong id="health-text">100 / 100</strong></div>
            <div class="wf-bar wf-bar--health" role="progressbar" aria-label="Health" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100"><div id="health-bar" class="wf-bar__fill"></div></div>
          </div>
          <div class="wf-vital">
            <div class="wf-vital__label">${icon('stamina')}<span>Stamina</span><strong id="stamina-text">100</strong></div>
            <div class="wf-bar wf-bar--stamina" role="progressbar" aria-label="Stamina" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100"><div id="stamina-bar" class="wf-bar__fill"></div></div>
          </div>
          <div class="wf-vital wf-vital--xp">
            <div class="wf-vital__label"><span>Experience</span><strong id="xp-text">0 / 80</strong></div>
            <div class="wf-bar wf-bar--xp" role="progressbar" aria-label="Experience" aria-valuemin="0" aria-valuemax="80" aria-valuenow="0"><div id="xp-bar" class="wf-bar__fill"></div></div>
          </div>
          <div class="wf-resource-row" aria-label="Resources">
            <div class="wf-resource" title="Potions — press Q to use">${icon('potion')}<span id="potion-count">2</span><kbd>Q</kbd></div>
            <div class="wf-resource" title="Herbs">${icon('herb')}<span id="herb-count">0</span></div>
            <div class="wf-resource" title="Wood">${icon('wood')}<span id="wood-count">0</span></div>
            <div class="wf-resource" title="Crystals">${icon('crystal')}<span id="crystal-count">0</span></div>
            <button id="inventory-shortcut" class="wf-inventory-hint" type="button" aria-label="Open inventory"><kbd>I</kbd>${icon('bag')}</button>
          </div>
        </section>

        <div id="interaction-prompt" class="wf-interaction" role="status" hidden>
          <kbd id="interaction-key">E</kbd><span id="interaction-text">Interact</span>
        </div>
      </div>

      <div id="crosshair" class="wf-crosshair" aria-hidden="true" hidden><span></span><span></span><span></span><span></span><i></i></div>

      <section id="title-screen" class="wf-screen wf-title" aria-labelledby="game-title">
        <div class="wf-title__veil" aria-hidden="true"></div>
        <div class="wf-title__layout">
          <div class="wf-title__brand">
            <div class="wf-title__sigil" aria-hidden="true">
              <svg viewBox="0 0 120 140" fill="none"><path d="M60 5 103 112 60 88 17 112 60 5Z"/><path d="m60 30 20 59-20-13-20 13 20-59Z"/><path d="M31 119h58M42 130h36"/></svg>
            </div>
            <p class="wf-title__overline">An open-world odyssey</p>
            <h1 id="game-title">WILDERFALL</h1>
            <div class="wf-title__rule" aria-hidden="true"><span></span><i>◆</i><span></span></div>
            <p class="wf-title__subtitle">Where old roads wake,<br>and the wild remembers.</p>
            <p class="wf-title__lore">Cross untamed highlands, rekindle the ancient waystones, and uncover what stirs beneath the Shattered Crown.</p>
          </div>
          <div class="wf-title__menu wf-glass">
            <p class="wf-eyebrow">Your journey awaits</p>
            <button id="new-game-button" class="wf-button wf-button--primary wf-button--large" type="button">${icon('play')}<span>New Journey</span><small>Begin in Hearthaven</small></button>
            <button id="continue-button" class="wf-button wf-button--secondary wf-button--large" type="button" hidden>${icon('arrow')}<span>Continue</span><small>Return to the wild</small></button>
            <div class="wf-menu-divider"><span>Field guide</span></div>
            <div class="wf-controls" aria-label="Game controls">${controls}</div>
            <p class="wf-title__tip">Headphones recommended · Mouse & keyboard</p>
          </div>
        </div>
        <footer class="wf-title__footer"><span>Original world · Three.js</span><span>Every road leads somewhere.</span></footer>
      </section>

      <section id="pause-screen" class="wf-screen wf-modal-screen" role="dialog" aria-modal="true" aria-labelledby="pause-title" hidden>
        <div class="wf-modal wf-modal--narrow wf-glass">
          <div class="wf-modal__sigil" aria-hidden="true">❧</div>
          <p class="wf-eyebrow">The wild waits</p>
          <h2 id="pause-title">Journey Paused</h2>
          <p class="wf-modal__intro">Take a breath. Your path will be here when you return.</p>
          <div class="wf-menu-stack">
            <button id="resume-button" class="wf-button wf-button--primary" type="button">${icon('play')}<span>Resume</span></button>
            <button id="save-button" class="wf-button wf-button--secondary" type="button">${icon('save')}<span>Save Journey</span></button>
            <button id="return-title-button" class="wf-button wf-button--quiet" type="button">${icon('home')}<span>Return to Title</span></button>
          </div>
          <p class="wf-key-hint"><kbd>Esc</kbd> to resume</p>
        </div>
      </section>

      <section id="death-screen" class="wf-screen wf-death" role="dialog" aria-modal="true" aria-labelledby="death-title" hidden>
        <div class="wf-death__content">
          <div class="wf-death__rune" aria-hidden="true">◇</div>
          <p class="wf-eyebrow">The ember fades</p>
          <h2 id="death-title">The Wild Claims You</h2>
          <p>Even fallen leaves return to the roots.<br>Your journey is not yet ended.</p>
          <button id="respawn-button" class="wf-button wf-button--primary wf-button--large" type="button">${icon('waystone')}<span>Rise at Hearthaven</span></button>
        </div>
      </section>

      <section id="dialogue-screen" class="wf-screen wf-dialogue-screen" role="dialog" aria-modal="true" aria-labelledby="dialogue-name" hidden>
        <div class="wf-dialogue wf-glass">
          <button id="dialogue-close" class="wf-icon-button wf-dialogue__close" type="button" aria-label="Close dialogue">${icon('close')}</button>
          <div class="wf-dialogue__portrait" aria-hidden="true"><span id="dialogue-initial">M</span><i></i></div>
          <div class="wf-dialogue__body">
            <div class="wf-dialogue__heading"><h2 id="dialogue-name">Elder Mira</h2><p id="dialogue-role">Keeper of Hearthaven</p></div>
            <p id="dialogue-text" class="wf-dialogue__text"></p>
            <div id="dialogue-actions" class="wf-dialogue__actions"></div>
          </div>
        </div>
      </section>

      <section id="map-screen" class="wf-screen wf-modal-screen" role="dialog" aria-modal="true" aria-labelledby="map-title" hidden>
        <div class="wf-modal wf-modal--wide wf-glass">
          <header class="wf-modal__header">
            <div><p class="wf-eyebrow">Chart the known wild</p><h2 id="map-title">World Map</h2></div>
            <button class="wf-icon-button" data-close-modal type="button" aria-label="Close world map">${icon('close')}</button>
          </header>
          <div class="wf-map-layout">
            <div class="wf-map-canvas-wrap">
              <canvas id="map-canvas" class="wf-map-canvas" width="960" height="600" role="img" aria-label="World terrain map. Activated waystones can be selected for fast travel."></canvas>
              <div class="wf-map-coordinates" id="map-coordinates">X 0 · Z 0</div>
              <div class="wf-map-legend" aria-hidden="true"><span><i class="wf-legend-player"></i>You</span><span><i class="wf-legend-waystone"></i>Waystone</span><span><i class="wf-legend-road"></i>Road</span></div>
            </div>
            <aside class="wf-map-sidebar">
              <div class="wf-map-location"><span class="wf-eyebrow">Current position</span><strong id="map-location">Hearthaven</strong></div>
              <div class="wf-waystones__heading"><h3>Waystone network</h3><span id="waystone-count">0 / 3</span></div>
              <p class="wf-muted">Select an awakened stone to travel along the old roads.</p>
              <div id="map-waystones" class="wf-waystones"></div>
              <div class="wf-map-note">${icon('info')}<p>Terrain is charted around your current position. Dormant stones must be awakened in the world.</p></div>
            </aside>
          </div>
          <footer class="wf-modal__footer"><span><kbd>M</kbd> or <kbd>Esc</kbd> to close</span><span>North is always up</span></footer>
        </div>
      </section>

      <section id="inventory-screen" class="wf-screen wf-modal-screen" role="dialog" aria-modal="true" aria-labelledby="inventory-title" hidden>
        <div class="wf-modal wf-modal--medium wf-glass">
          <header class="wf-modal__header">
            <div><p class="wf-eyebrow">What you carry</p><h2 id="inventory-title">Inventory</h2></div>
            <button class="wf-icon-button" data-close-modal type="button" aria-label="Close inventory">${icon('close')}</button>
          </header>
          <div class="wf-inventory-summary">
            <div class="wf-inventory-level"><span id="inventory-level">1</span><div><small>Wanderer</small><strong>Level <span id="inventory-level-label">1</span></strong></div></div>
            <div class="wf-inventory-stat"><span>Health</span><strong id="inventory-health">100 / 100</strong></div>
            <div class="wf-inventory-stat"><span>Stamina</span><strong id="inventory-stamina">100</strong></div>
            <div class="wf-inventory-stat"><span>Experience</span><strong id="inventory-xp">0 / 80</strong></div>
          </div>
          <section class="wf-inventory-section" aria-labelledby="resources-title">
            <div class="wf-section-heading"><h3 id="resources-title">Resources</h3><span>Gathered in the wild</span></div>
            <div class="wf-resource-grid">
              <div class="wf-resource-card">${icon('coin')}<span>Gold</span><strong id="inventory-gold">0</strong></div>
              <div class="wf-resource-card">${icon('herb')}<span>Herbs</span><strong id="inventory-herbs">0</strong></div>
              <div class="wf-resource-card">${icon('wood')}<span>Wood</span><strong id="inventory-wood">0</strong></div>
              <div class="wf-resource-card">${icon('crystal')}<span>Crystals</span><strong id="inventory-crystals">0</strong></div>
              <div class="wf-resource-card wf-resource-card--potion">${icon('potion')}<span>Potions</span><strong id="inventory-potions">0</strong></div>
            </div>
          </section>
          <section class="wf-inventory-section" aria-labelledby="apothecary-title">
            <div class="wf-section-heading"><h3 id="apothecary-title">Field apothecary</h3><span>Restore 50 health</span></div>
            <div class="wf-craft-grid">
              <div class="wf-craft-card"><div class="wf-craft-card__icon">${icon('herb')}</div><div><h4>Craft a potion</h4><p>Bundle fresh herbs into a healing draught.</p></div><button id="craft-button" class="wf-button wf-button--secondary" type="button"><span>Craft</span><small>3 herbs</small></button></div>
              <div class="wf-craft-card"><div class="wf-craft-card__icon">${icon('coin')}</div><div><h4>Buy a potion</h4><p>Trade with the local herbalist's supplies.</p></div><button id="buy-button" class="wf-button wf-button--secondary" type="button"><span>Buy</span><small>15 gold</small></button></div>
            </div>
          </section>
          <footer class="wf-modal__footer"><span><kbd>I</kbd> or <kbd>Esc</kbd> to close</span><span>Potions can be used with <kbd>Q</kbd></span></footer>
        </div>
      </section>

      <section id="quests-screen" class="wf-screen wf-modal-screen" role="dialog" aria-modal="true" aria-labelledby="quests-title" hidden>
        <div class="wf-modal wf-modal--medium wf-glass">
          <header class="wf-modal__header">
            <div><p class="wf-eyebrow">Paths chosen & promises kept</p><h2 id="quests-title">Quest Journal</h2></div>
            <button class="wf-icon-button" data-close-modal type="button" aria-label="Close quest journal">${icon('close')}</button>
          </header>
          <section class="wf-current-quest" aria-labelledby="current-quest-title">
            <span class="wf-eyebrow">Current objective</span>
            <h3 id="current-quest-title">A Spark in the Wild</h3>
            <p id="current-quest-objective">Speak with Elder Mira in Hearthaven.</p>
          </section>
          <div class="wf-journal-columns">
            <section aria-labelledby="main-quests-title"><div class="wf-section-heading"><h3 id="main-quests-title">Main journey</h3><span id="main-quest-count">1 / 5</span></div><div id="main-quest-list" class="wf-quest-list"></div></section>
            <section aria-labelledby="side-quests-title"><div class="wf-section-heading"><h3 id="side-quests-title">Hearthaven tales</h3><span>Side quests</span></div><div id="side-quest-list" class="wf-quest-list"></div></section>
          </div>
          <footer class="wf-modal__footer"><span><kbd>J</kbd> or <kbd>Esc</kbd> to close</span><span>The wild rewards the curious</span></footer>
        </div>
      </section>

      <button id="mute-button" class="wf-mute wf-icon-button" type="button" aria-label="Mute audio" aria-pressed="false" title="Mute audio">${icon('sound')}</button>
      <div id="notifications" class="wf-notifications" aria-live="polite" aria-atomic="false"></div>
      <div id="discovery" class="wf-discovery" role="status" aria-live="polite" hidden>
        <div class="wf-discovery__rule" aria-hidden="true"><span></span><i>◆</i><span></span></div>
        <p class="wf-eyebrow">Landmark discovered</p>
        <h2 id="discovery-name">Hearthaven</h2>
        <p id="discovery-description">A small refuge at the edge of the wild.</p>
      </div>
    `;
    this.app.appendChild(this.root);

    this.e = {};
    this.root.querySelectorAll('[id]').forEach((element) => { this.e[element.id] = element; });
    this.minimapCanvas = this.e.minimap;
    this.mapCanvas = this.e['map-canvas'];
    this.buildCompass();
    this.bindEvents();
    this.showTitle(false);

    this.handleResize = () => {
      if (this.mode === 'map' && this.lastState) this.renderMap(this.lastState, this.lastInfo);
    };
    this.window?.addEventListener?.('resize', this.handleResize);
  }

  bindEvents() {
    this.e['new-game-button'].addEventListener('click', () => this.callbacks.onNewGame?.());
    this.e['continue-button'].addEventListener('click', () => this.callbacks.onContinue?.());
    this.e['resume-button'].addEventListener('click', () => this.callbacks.onResume?.());
    this.e['respawn-button'].addEventListener('click', () => this.callbacks.onResume?.());
    this.e['save-button'].addEventListener('click', () => this.callbacks.onSave?.());
    this.e['return-title-button'].addEventListener('click', () => this.callbacks.onTitle?.());
    this.e['craft-button'].addEventListener('click', () => this.callbacks.onCraft?.());
    this.e['buy-button'].addEventListener('click', () => this.callbacks.onBuyPotion?.());
    this.e['inventory-shortcut'].addEventListener('click', () => {
      if (this.lastState) this.openInventory(this.lastState);
    });
    this.e['dialogue-close'].addEventListener('click', () => {
      this.callbacks.onDialogueAction?.('close');
      if (this.mode === 'dialogue') this.closeDialogue();
    });
    this.root.querySelectorAll('[data-close-modal]').forEach((button) => {
      button.addEventListener('click', () => this.closeModal());
    });
    this.e['mute-button'].addEventListener('click', () => {
      const muted = !this.muted;
      this.setMuted(muted);
      this.callbacks.onMute?.(muted);
    });
    this.mapCanvas.addEventListener('click', (event) => {
      if (this.mode !== 'map') return;
      const point = this.mapEventPoint(event);
      const hit = [...this.mapHitAreas].reverse().find((area) => Math.hypot(point.x - area.x, point.y - area.y) <= area.radius + 7);
      if (hit) this.fastTravel(hit.id);
    });
    this.mapCanvas.addEventListener('mousemove', (event) => {
      if (this.mode !== 'map') return;
      const point = this.mapEventPoint(event);
      const overWaystone = this.mapHitAreas.some((area) => Math.hypot(point.x - area.x, point.y - area.y) <= area.radius + 7);
      this.mapCanvas.style.cursor = overWaystone ? 'pointer' : 'default';
    });
  }

  buildCompass() {
    const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const fragment = this.document.createDocumentFragment();
    for (let repeat = 0; repeat < 3; repeat += 1) {
      directions.forEach((direction, index) => {
        const item = makeElement(this.document, 'span', `wf-compass__item ${index % 2 ? 'wf-compass__item--minor' : ''}`, direction);
        fragment.appendChild(item);
      });
    }
    this.e['compass-tape'].appendChild(fragment);
  }

  setMode(mode) {
    this.mode = mode;
    this.root.dataset.mode = mode;
    const screens = {
      'title-screen': 'title',
      'pause-screen': 'paused',
      'death-screen': 'dead',
      'dialogue-screen': 'dialogue',
      'map-screen': 'map',
      'inventory-screen': 'inventory',
      'quests-screen': 'quests',
    };
    Object.entries(screens).forEach(([id, screenMode]) => { this.e[id].hidden = mode !== screenMode; });
    this.e.hud.hidden = mode === 'title';
    this.e.crosshair.hidden = mode !== 'playing';
  }

  showTitle(saveAvailable = false) {
    this.saveAvailable = Boolean(saveAvailable);
    this.e['continue-button'].hidden = !this.saveAvailable;
    this.e['continue-button'].disabled = !this.saveAvailable;
    this.setMode('title');
  }

  startPlaying() {
    this.setMode('playing');
    if (this.root.contains(this.document.activeElement)) this.document.activeElement?.blur?.();
  }

  showPause() {
    this.setMode('paused');
    this.focus(this.e['resume-button']);
  }

  showDeath() {
    this.setMode('dead');
    this.focus(this.e['respawn-button']);
  }

  closeModal() {
    if (['paused', 'dialogue', 'map', 'inventory', 'quests', 'dead'].includes(this.mode)) this.startPlaying();
  }

  showDialogue({ name = 'Unknown', role = '', text = '', actions = [] } = {}) {
    this.e['dialogue-name'].textContent = name;
    this.e['dialogue-role'].textContent = role;
    this.e['dialogue-role'].hidden = !role;
    this.e['dialogue-text'].textContent = text;
    this.e['dialogue-initial'].textContent = String(name).trim().charAt(0).toUpperCase() || '?';
    this.e['dialogue-actions'].textContent = '';
    asArray(actions).forEach((action) => {
      const button = makeElement(this.document, 'button', 'wf-button wf-button--dialogue');
      button.type = 'button';
      button.disabled = Boolean(action.disabled);
      button.dataset.dialogueAction = String(action.id);
      button.textContent = action.label;
      button.addEventListener('click', () => this.callbacks.onDialogueAction?.(action.id));
      this.e['dialogue-actions'].appendChild(button);
    });
    this.setMode('dialogue');
    this.focus(this.e['dialogue-actions'].querySelector('button:not(:disabled)') || this.e['dialogue-close']);
  }

  closeDialogue() {
    if (this.mode === 'dialogue') this.startPlaying();
    else this.e['dialogue-screen'].hidden = true;
  }

  openMap(state = this.lastState, info = this.lastInfo) {
    if (!state) return;
    this.lastState = state;
    this.lastInfo = info || {};
    this.setMode('map');
    this.renderMap(state, this.lastInfo);
    this.focus(this.e['map-screen'].querySelector('[data-close-modal]'));
  }

  openInventory(state = this.lastState) {
    if (!state) return;
    this.lastState = state;
    this.setMode('inventory');
    this.renderInventory(state);
    this.focus(this.e['inventory-screen'].querySelector('[data-close-modal]'));
  }

  openQuests(state = this.lastState) {
    if (!state) return;
    this.lastState = state;
    this.setMode('quests');
    this.renderQuests(state);
    this.focus(this.e['quests-screen'].querySelector('[data-close-modal]'));
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    const button = this.e['mute-button'];
    button.innerHTML = icon(this.muted ? 'muted' : 'sound');
    button.setAttribute('aria-pressed', String(this.muted));
    button.setAttribute('aria-label', this.muted ? 'Unmute audio' : 'Mute audio');
    button.title = this.muted ? 'Unmute audio' : 'Mute audio';
    button.dataset.muted = String(this.muted);
  }

  updateHUD(state, info = {}) {
    if (!state) return;
    this.lastState = state;
    this.lastInfo = info;
    const player = state.player || {};
    const level = Math.max(1, Math.floor(finite(player.level, 1)));
    const maxHealth = Math.max(1, finite(player.maxHealth, 100));
    const health = clamp(finite(player.health, maxHealth), 0, maxHealth);
    const maxStamina = Math.max(1, finite(player.maxStamina, 100));
    const stamina = clamp(finite(player.stamina, maxStamina), 0, maxStamina);
    const needed = Math.max(1, finite(xpNeeded(level), 80));
    const xp = clamp(finite(player.xp), 0, needed);

    this.setBar('health', health, maxHealth, `${Math.ceil(health)} of ${Math.ceil(maxHealth)} health`);
    this.setBar('stamina', stamina, maxStamina, `${Math.ceil(stamina)} stamina`);
    this.setBar('xp', xp, needed, `${Math.floor(xp)} of ${needed} experience`);
    this.e['health-text'].textContent = `${Math.ceil(health)} / ${Math.ceil(maxHealth)}`;
    this.e['stamina-text'].textContent = `${Math.ceil(stamina)}`;
    this.e['xp-text'].textContent = `${Math.floor(xp)} / ${needed}`;
    this.e['level-text'].textContent = String(level);
    this.e['level-label'].textContent = String(level);
    this.root.classList.toggle('wf-low-health', health / maxHealth <= 0.25);

    ['gold', 'herb', 'wood', 'crystal', 'potion'].forEach((resource) => {
      const key = resource === 'herb' ? 'herbs' : resource === 'potion' ? 'potions' : resource;
      this.e[`${resource}-count`].textContent = String(Math.max(0, Math.floor(finite(player[key]))));
    });

    this.updateCompass(finite(info.yaw));
    const stage = clamp(Math.floor(finite(state.quests?.mainStage)), 0, MAIN_QUESTS.length - 1);
    this.e['quest-title'].textContent = MAIN_QUESTS[stage].title;
    this.e['quest-objective'].textContent = this.mainObjective(state);

    const timeOfDay = clamp(finite(state.timeOfDay, 0.32), 0, 0.999999);
    this.e['time-text'].textContent = formatTime(timeOfDay);
    this.e['location-text'].textContent = this.locationName(info.location);
    this.updateInteraction(info.interaction);
    this.updateBoss(info.boss);
  }

  setBar(name, value, maximum, ariaText) {
    const percentage = clamp((value / maximum) * 100, 0, 100);
    const fill = this.e[`${name}-bar`];
    fill.style.width = `${percentage}%`;
    const track = fill.parentElement;
    track.setAttribute('aria-valuemax', String(maximum));
    track.setAttribute('aria-valuenow', String(value));
    track.setAttribute('aria-valuetext', ariaText);
  }

  updateCompass(yaw) {
    const heading = ((180 - yaw * 180 / Math.PI) % 360 + 360) % 360;
    const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const fullDirections = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
    const directionIndex = Math.round(heading / 45) % 8;
    const itemWidth = 54;
    const offset = (8 + heading / 45) * itemWidth + itemWidth / 2;
    this.e['compass-tape'].style.transform = `translate3d(${-offset}px, 0, 0)`;
    this.e['compass-direction'].textContent = directions[directionIndex];
    this.e['compass-degrees'].textContent = `${String(Math.round(heading) % 360).padStart(3, '0')}°`;
    this.e.compass.setAttribute('aria-label', `Facing ${fullDirections[directionIndex]}, ${Math.round(heading) % 360} degrees`);
  }

  updateInteraction(interaction) {
    const prompt = this.e['interaction-prompt'];
    if (!interaction) {
      prompt.hidden = true;
      return;
    }
    const text = typeof interaction === 'string'
      ? interaction
      : interaction.text || interaction.label || interaction.prompt || interaction.action || interaction.name || 'Interact';
    const key = typeof interaction === 'object' ? interaction.key || 'E' : 'E';
    this.e['interaction-text'].textContent = text;
    this.e['interaction-key'].textContent = key;
    prompt.hidden = false;
  }

  updateBoss(boss) {
    const panel = this.e['boss-panel'];
    if (!boss || boss.active === false || boss.defeated === true) {
      panel.hidden = true;
      return;
    }
    const maximum = Math.max(1, finite(boss.maxHealth ?? boss.maxHp, 100));
    const health = clamp(finite(boss.health ?? boss.hp, maximum), 0, maximum);
    const percentage = clamp(health / maximum * 100, 0, 100);
    this.e['boss-name'].textContent = boss.name || 'The Hollow Warden';
    this.e['boss-health-text'].textContent = `${Math.ceil(percentage)}%`;
    this.e['boss-health-bar'].style.width = `${percentage}%`;
    const track = this.e['boss-health-bar'].parentElement;
    track.setAttribute('aria-valuemax', String(maximum));
    track.setAttribute('aria-valuenow', String(health));
    track.setAttribute('aria-valuetext', `${Math.ceil(health)} of ${Math.ceil(maximum)} boss health`);
    panel.hidden = false;
  }

  mainObjective(state) {
    try {
      return getMainObjective(state);
    } catch {
      const stage = clamp(Math.floor(finite(state?.quests?.mainStage)), 0, MAIN_QUESTS.length - 1);
      return MAIN_QUESTS[stage].objective;
    }
  }

  locationName(location) {
    if (typeof location === 'string' && location.trim()) return location;
    if (location && typeof location === 'object') return location.name || location.title || 'The Wilds';
    return 'The Wilds';
  }

  locationAt(position) {
    let nearest = null;
    let best = Infinity;
    LANDMARKS.forEach((landmark) => {
      const distance = Math.hypot(position.x - landmark.x, position.z - landmark.z);
      if (distance < landmark.radius * 1.6 && distance < best) {
        nearest = landmark;
        best = distance;
      }
    });
    if (nearest) return nearest.name;
    const biome = biomeAt(position.x, position.z);
    return {
      shore: 'The Shimmering Coast',
      meadow: 'Wilderfall Plains',
      forest: 'The Deepwood',
      highlands: 'The High Reaches',
    }[biome] || 'The Wilds';
  }

  notify(title, text = '', kind = 'info') {
    const normalizedKind = kind === 'error' ? 'danger' : kind;
    const allowedKinds = ['info', 'success', 'warning', 'danger'];
    const toastKind = allowedKinds.includes(normalizedKind) ? normalizedKind : 'info';
    const toast = makeElement(this.document, 'article', `wf-toast wf-toast--${toastKind}`);
    toast.setAttribute('role', toastKind === 'danger' ? 'alert' : 'status');
    const iconElement = makeElement(this.document, 'div', 'wf-toast__icon');
    iconElement.innerHTML = icon(toastKind === 'success' ? 'check' : toastKind === 'danger' ? 'sword' : toastKind === 'warning' ? 'info' : 'star');
    const content = makeElement(this.document, 'div', 'wf-toast__content');
    content.appendChild(makeElement(this.document, 'strong', '', title));
    if (text) content.appendChild(makeElement(this.document, 'p', '', text));
    toast.append(iconElement, content);
    const notifications = this.e.notifications;
    while (notifications.children.length >= 4) notifications.firstElementChild.remove();
    notifications.appendChild(toast);
    const removeTimer = this.window.setTimeout(() => {
      toast.classList.add('wf-toast--leaving');
      this.window.setTimeout(() => toast.remove(), 260);
    }, 4400);
    removeTimer?.unref?.();
    return toast;
  }

  discovery(name, description = '') {
    this.e['discovery-name'].textContent = name;
    this.e['discovery-description'].textContent = description;
    this.e['discovery-description'].hidden = !description;
    const banner = this.e.discovery;
    if (this.discoveryTimer) this.window.clearTimeout(this.discoveryTimer);
    banner.hidden = true;
    void banner.offsetWidth;
    banner.hidden = false;
    this.discoveryTimer = this.window.setTimeout(() => { banner.hidden = true; }, 5200);
    this.discoveryTimer?.unref?.();
  }

  damageFlash() {
    const flash = this.e['damage-flash'];
    if (this.damageTimer) this.window.clearTimeout(this.damageTimer);
    flash.classList.remove('wf-damage-flash--active');
    void flash.offsetWidth;
    flash.classList.add('wf-damage-flash--active');
    this.damageTimer = this.window.setTimeout(() => flash.classList.remove('wf-damage-flash--active'), 480);
    this.damageTimer?.unref?.();
  }

  prepareCanvas(canvas, fallbackWidth, fallbackHeight) {
    let context;
    try {
      context = canvas.getContext('2d');
    } catch {
      return null;
    }
    if (!context) return null;
    const bounds = canvas.getBoundingClientRect();
    const width = Math.max(1, bounds.width || canvas.clientWidth || fallbackWidth);
    const height = Math.max(1, bounds.height || canvas.clientHeight || fallbackHeight);
    const ratio = clamp(finite(this.window?.devicePixelRatio, 1), 1, 2);
    const pixelWidth = Math.round(width * ratio);
    const pixelHeight = Math.round(height * ratio);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    context.imageSmoothingEnabled = true;
    return { context, width, height };
  }

  updateMinimap(state, info = {}) {
    if (!state) return;
    this.lastState = state;
    this.lastInfo = info;
    const prepared = this.prepareCanvas(this.minimapCanvas, 192, 192);
    if (!prepared) return;
    const { context, width, height } = prepared;
    const position = entityPosition(info.playerPosition || state.player);
    const view = {
      x: position.x,
      z: position.z,
      spanX: 190 * width / height,
      spanZ: 190,
      width,
      height,
    };
    const radius = Math.min(width, height) / 2 - 2;
    context.save();
    context.beginPath();
    context.arc(width / 2, height / 2, radius, 0, Math.PI * 2);
    context.clip();
    this.drawTerrain(context, view, 50);
    this.drawRoads(context, view, false);
    this.drawLandmarks(context, view, state, false);
    this.drawEntities(context, view, info);
    this.drawPlayer(context, width / 2, height / 2, finite(info.yaw), 1);
    this.drawVignette(context, width, height, 0.52);
    context.restore();
    context.beginPath();
    context.arc(width / 2, height / 2, radius - 1, 0, Math.PI * 2);
    context.strokeStyle = 'rgba(220, 194, 132, 0.42)';
    context.lineWidth = 1;
    context.stroke();
  }

  renderMap(state, info = {}) {
    const position = entityPosition(info.playerPosition || state.player);
    this.mapHitAreas = [];
    this.e['map-location'].textContent = info.location ? this.locationName(info.location) : this.locationAt(position);
    this.e['map-coordinates'].textContent = `X ${Math.round(position.x)} · Z ${Math.round(position.z)}`;
    this.renderWaystones(state);
    const prepared = this.prepareCanvas(this.mapCanvas, 960, 600);
    if (!prepared) return;
    const { context, width, height } = prepared;
    this.mapViewWidth = width;
    this.mapViewHeight = height;
    const view = {
      x: position.x,
      z: position.z,
      spanX: 560 * width / height,
      spanZ: 560,
      width,
      height,
    };
    this.drawTerrain(context, view, 112);
    this.drawMapGrid(context, width, height);
    this.drawRoads(context, view, true);
    this.drawLandmarks(context, view, state, true);
    this.drawEntities(context, view, info, true);
    this.drawPlayer(context, width / 2, height / 2, finite(info.yaw), 1.25);
    this.drawVignette(context, width, height, 0.34);
  }

  drawTerrain(context, view, samples) {
    const canvas = this.document.createElement('canvas');
    canvas.width = samples;
    canvas.height = samples;
    let terrainContext;
    try {
      terrainContext = canvas.getContext('2d');
    } catch {
      terrainContext = null;
    }
    if (!terrainContext) {
      context.fillStyle = '#263e35';
      context.fillRect(0, 0, view.width, view.height);
      return;
    }
    const image = terrainContext.createImageData(samples, samples);
    const heights = new Float32Array(samples * samples);
    const biomes = new Array(samples * samples);
    for (let row = 0; row < samples; row += 1) {
      const z = view.z - view.spanZ / 2 + row / (samples - 1) * view.spanZ;
      for (let column = 0; column < samples; column += 1) {
        const x = view.x - view.spanX / 2 + column / (samples - 1) * view.spanX;
        const index = row * samples + column;
        const height = heightAt(x, z);
        heights[index] = height;
        biomes[index] = height < WATER_LEVEL ? 'water' : biomeAt(x, z);
      }
    }
    for (let row = 0; row < samples; row += 1) {
      for (let column = 0; column < samples; column += 1) {
        const index = row * samples + column;
        const left = heights[row * samples + Math.max(0, column - 1)];
        const right = heights[row * samples + Math.min(samples - 1, column + 1)];
        const above = heights[Math.max(0, row - 1) * samples + column];
        const below = heights[Math.min(samples - 1, row + 1) * samples + column];
        const shade = biomes[index] === 'water' ? 1 : clamp(1 + (left - right + above - below) * 0.075, 0.7, 1.25);
        const color = this.terrainColor(biomes[index], heights[index], column, row);
        const offset = index * 4;
        image.data[offset] = clamp(Math.round(color[0] * shade), 0, 255);
        image.data[offset + 1] = clamp(Math.round(color[1] * shade), 0, 255);
        image.data[offset + 2] = clamp(Math.round(color[2] * shade), 0, 255);
        image.data[offset + 3] = 255;
      }
    }
    terrainContext.putImageData(image, 0, 0);
    context.drawImage(canvas, 0, 0, view.width, view.height);
  }

  terrainColor(biome, height, x, z) {
    const variation = Math.sin(x * 12.37 + z * 7.91) * 3;
    if (biome === 'water') {
      const depth = clamp((WATER_LEVEL - height) / 12, 0, 1);
      return [27 - depth * 13 + variation, 67 - depth * 25 + variation, 73 - depth * 20 + variation];
    }
    if (biome === 'shore') return [105 + variation, 103 + variation, 77 + variation];
    if (biome === 'highlands') {
      const peak = clamp((height - 27) / 18, 0, 1);
      return [83 + peak * 48 + variation, 88 + peak * 43 + variation, 82 + peak * 38 + variation];
    }
    if (biome === 'forest') return [35 + variation, 67 + variation, 52 + variation];
    return [65 + variation, 84 + variation, 57 + variation];
  }

  worldX(x, view) {
    return (x - view.x) / view.spanX * view.width + view.width / 2;
  }

  worldY(z, view) {
    return (z - view.z) / view.spanZ * view.height + view.height / 2;
  }

  drawRoads(context, view, detailed) {
    context.save();
    context.lineCap = 'round';
    context.lineJoin = 'round';
    ROADS.forEach((road) => {
      context.beginPath();
      road.forEach(([x, z], index) => {
        const screenX = this.worldX(x, view);
        const screenY = this.worldY(z, view);
        if (index === 0) context.moveTo(screenX, screenY);
        else context.lineTo(screenX, screenY);
      });
      context.strokeStyle = 'rgba(20, 25, 22, 0.65)';
      context.lineWidth = detailed ? 4 : 3;
      context.stroke();
      context.strokeStyle = detailed ? 'rgba(183, 163, 116, 0.78)' : 'rgba(190, 171, 124, 0.68)';
      context.lineWidth = detailed ? 1.7 : 1.2;
      context.stroke();
    });
    context.restore();
  }

  drawLandmarks(context, view, state, detailed) {
    const activated = state.quests?.waystones || [];
    LANDMARKS.forEach((landmark) => {
      const x = this.worldX(landmark.x, view);
      const y = this.worldY(landmark.z, view);
      if (x < -50 || y < -50 || x > view.width + 50 || y > view.height + 50) return;
      const active = landmark.type === 'waystone' && activated.includes(landmark.id);
      this.drawLandmarkIcon(context, landmark, x, y, active, detailed);
      if (detailed) {
        context.save();
        context.font = `${landmark.type === 'waystone' ? 600 : 500} 11px "Segoe UI", sans-serif`;
        context.textAlign = 'center';
        context.textBaseline = 'top';
        context.lineWidth = 3;
        context.strokeStyle = 'rgba(5, 12, 12, 0.9)';
        context.strokeText(landmark.name, x, y + 14);
        context.fillStyle = active ? '#f0d58f' : '#d4d7c8';
        context.fillText(landmark.name, x, y + 14);
        context.restore();
        if (active) this.mapHitAreas.push({ id: landmark.id, x, y, radius: 15 });
      }
    });
  }

  drawLandmarkIcon(context, landmark, x, y, active, detailed) {
    const scale = detailed ? 1.15 : 0.85;
    const color = landmark.type === 'waystone'
      ? active ? '#efd083' : '#89958c'
      : landmark.type === 'village' ? '#f0d8a0' : '#b9c9b5';
    context.save();
    context.translate(x, y);
    context.scale(scale, scale);
    if (active) {
      context.shadowColor = '#72d7c4';
      context.shadowBlur = detailed ? 15 : 9;
    }
    context.fillStyle = 'rgba(8, 20, 19, 0.88)';
    context.strokeStyle = color;
    context.lineWidth = active ? 2 : 1.4;
    if (landmark.type === 'waystone') {
      context.rotate(Math.PI / 4);
      context.beginPath();
      context.rect(-6, -6, 12, 12);
      context.fill();
      context.stroke();
      context.rotate(-Math.PI / 4);
      context.beginPath();
      context.arc(0, 0, 2.2, 0, Math.PI * 2);
      context.fillStyle = color;
      context.fill();
    } else if (landmark.type === 'village') {
      context.beginPath();
      context.moveTo(-8, 0);
      context.lineTo(0, -7);
      context.lineTo(8, 0);
      context.lineTo(5, 0);
      context.lineTo(5, 7);
      context.lineTo(-5, 7);
      context.lineTo(-5, 0);
      context.closePath();
      context.fill();
      context.stroke();
    } else if (landmark.type === 'grove') {
      context.beginPath();
      context.moveTo(0, -8);
      context.lineTo(7, 5);
      context.lineTo(2, 5);
      context.lineTo(2, 9);
      context.lineTo(-2, 9);
      context.lineTo(-2, 5);
      context.lineTo(-7, 5);
      context.closePath();
      context.fill();
      context.stroke();
    } else {
      context.beginPath();
      context.rect(-6, -7, 12, 14);
      context.fill();
      context.stroke();
      context.beginPath();
      context.moveTo(-8, -7);
      context.lineTo(-4, -11);
      context.lineTo(0, -7);
      context.lineTo(4, -11);
      context.lineTo(8, -7);
      context.stroke();
    }
    context.restore();
  }

  drawEntities(context, view, info, map = false) {
    const drawDot = (entity, color, radius) => {
      if (entity?.dead || entity?.isDead || entity?.alive === false || entity?.visible === false || finite(entity?.health, 1) <= 0) return;
      const position = entityPosition(entity);
      const x = this.worldX(position.x, view);
      const y = this.worldY(position.z, view);
      if (x < -10 || y < -10 || x > view.width + 10 || y > view.height + 10) return;
      context.save();
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fillStyle = color;
      context.shadowColor = color;
      context.shadowBlur = map ? 4 : 7;
      context.fill();
      context.lineWidth = 1;
      context.strokeStyle = 'rgba(5, 12, 12, 0.9)';
      context.stroke();
      context.restore();
    };
    asArray(info.npcs).forEach((npc) => drawDot(npc, '#79d6bd', map ? 2.6 : 3.2));
    asArray(info.enemies).forEach((enemy) => {
      const isBoss = enemy?.boss || enemy?.isBoss || enemy?.type === 'boss';
      drawDot(enemy, isBoss ? '#d6a0dc' : '#e47768', isBoss ? 5 : map ? 2.8 : 3.6);
    });
  }

  drawPlayer(context, x, y, yaw, scale) {
    context.save();
    context.translate(x, y);
    context.rotate(Math.PI - yaw);
    context.scale(scale, scale);
    context.shadowColor = 'rgba(237, 204, 126, 0.75)';
    context.shadowBlur = 10;
    context.beginPath();
    context.moveTo(0, -10);
    context.lineTo(7, 8);
    context.lineTo(0, 4.5);
    context.lineTo(-7, 8);
    context.closePath();
    context.fillStyle = '#f3d58c';
    context.fill();
    context.shadowBlur = 0;
    context.strokeStyle = '#172a27';
    context.lineWidth = 1.5;
    context.stroke();
    context.restore();
  }

  drawVignette(context, width, height, strength) {
    const gradient = context.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.2, width / 2, height / 2, Math.max(width, height) * 0.7);
    gradient.addColorStop(0, 'rgba(3, 10, 10, 0)');
    gradient.addColorStop(1, `rgba(3, 10, 10, ${strength})`);
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
  }

  drawMapGrid(context, width, height) {
    context.save();
    context.strokeStyle = 'rgba(218, 205, 163, 0.075)';
    context.lineWidth = 1;
    for (let index = 1; index < 6; index += 1) {
      context.beginPath();
      context.moveTo(width * index / 6, 0);
      context.lineTo(width * index / 6, height);
      context.stroke();
    }
    for (let index = 1; index < 4; index += 1) {
      context.beginPath();
      context.moveTo(0, height * index / 4);
      context.lineTo(width, height * index / 4);
      context.stroke();
    }
    context.restore();
  }

  mapEventPoint(event) {
    const bounds = this.mapCanvas.getBoundingClientRect();
    const width = this.mapViewWidth || bounds.width || this.mapCanvas.width;
    const height = this.mapViewHeight || bounds.height || this.mapCanvas.height;
    if (bounds.width && bounds.height && Number.isFinite(event.clientX) && Number.isFinite(event.clientY)) {
      return {
        x: (event.clientX - bounds.left) / bounds.width * width,
        y: (event.clientY - bounds.top) / bounds.height * height,
      };
    }
    return { x: finite(event.offsetX), y: finite(event.offsetY) };
  }

  renderWaystones(state) {
    const activated = state.quests?.waystones || [];
    const waystones = LANDMARKS.filter((landmark) => landmark.type === 'waystone');
    this.e['waystone-count'].textContent = `${activated.length} / ${waystones.length}`;
    this.e['map-waystones'].textContent = '';
    waystones.forEach((landmark) => {
      const active = activated.includes(landmark.id);
      const button = makeElement(this.document, 'button', `wf-waystone ${active ? 'wf-waystone--active' : ''}`);
      button.type = 'button';
      button.disabled = !active;
      button.dataset.waystone = landmark.id;
      button.setAttribute('aria-label', active ? `Fast travel to ${landmark.name}` : `${landmark.name}, dormant`);
      const iconHolder = makeElement(this.document, 'span', 'wf-waystone__icon');
      iconHolder.innerHTML = icon(active ? 'waystone' : 'lock');
      const text = makeElement(this.document, 'span', 'wf-waystone__text');
      text.appendChild(makeElement(this.document, 'strong', '', landmark.name));
      text.appendChild(makeElement(this.document, 'small', '', active ? 'Awakened · Fast travel' : 'Dormant'));
      button.append(iconHolder, text);
      if (active) button.addEventListener('click', () => this.fastTravel(landmark.id));
      this.e['map-waystones'].appendChild(button);
    });
  }

  fastTravel(id) {
    if (!this.lastState?.quests?.waystones?.includes(id)) return;
    this.callbacks.onFastTravel?.(id);
    if (this.mode === 'map') this.closeModal();
  }

  renderInventory(state) {
    const player = state.player || {};
    const level = Math.max(1, Math.floor(finite(player.level, 1)));
    const maximum = Math.max(1, finite(player.maxHealth, 100));
    const needed = Math.max(1, finite(xpNeeded(level), 80));
    const values = {
      'inventory-level': level,
      'inventory-level-label': level,
      'inventory-health': `${Math.ceil(finite(player.health, maximum))} / ${Math.ceil(maximum)}`,
      'inventory-stamina': Math.ceil(finite(player.stamina, 100)),
      'inventory-xp': `${Math.floor(finite(player.xp))} / ${needed}`,
      'inventory-gold': Math.floor(finite(player.gold)),
      'inventory-herbs': Math.floor(finite(player.herbs)),
      'inventory-wood': Math.floor(finite(player.wood)),
      'inventory-crystals': Math.floor(finite(player.crystals)),
      'inventory-potions': Math.floor(finite(player.potions)),
    };
    Object.entries(values).forEach(([id, value]) => { this.e[id].textContent = String(value); });
    const canCraft = finite(player.herbs) >= 3;
    const canBuy = finite(player.gold) >= 15;
    this.e['craft-button'].disabled = !canCraft;
    this.e['craft-button'].title = canCraft ? 'Craft one healing potion' : 'Requires 3 herbs';
    this.e['buy-button'].disabled = !canBuy;
    this.e['buy-button'].title = canBuy ? 'Buy one healing potion' : 'Requires 15 gold';
  }

  renderQuests(state) {
    const stage = clamp(Math.floor(finite(state.quests?.mainStage)), 0, MAIN_QUESTS.length - 1);
    this.e['current-quest-title'].textContent = MAIN_QUESTS[stage].title;
    this.e['current-quest-objective'].textContent = this.mainObjective(state);
    this.e['main-quest-count'].textContent = `${Math.min(stage + 1, MAIN_QUESTS.length)} / ${MAIN_QUESTS.length}`;
    this.e['main-quest-list'].textContent = '';
    MAIN_QUESTS.forEach((quest, index) => {
      const status = index < stage ? 'complete' : index === stage ? 'active' : 'locked';
      const objective = index === stage ? this.mainObjective(state) : quest.objective;
      this.e['main-quest-list'].appendChild(this.questEntry(quest.title, objective, status, index + 1));
    });

    const quests = state.quests || {};
    const player = state.player || {};
    const wolfStage = Math.floor(finite(quests.wolfQuest));
    const herbStage = Math.floor(finite(quests.herbQuest));
    const wolves = Math.max(0, Math.floor(finite(quests.wolvesDefeated)));
    const herbs = Math.max(0, Math.floor(finite(player.herbs)));
    const sideQuests = [
      {
        title: 'Wolves at the Door',
        status: wolfStage >= 3 ? 'complete' : wolfStage === 2 ? 'ready' : wolfStage === 1 ? 'active' : 'available',
        objective: wolfStage >= 3 ? 'The roads around Hearthaven are safer.' : wolfStage === 2 ? 'Return to Orin with news of your victory.' : wolfStage === 1 ? 'Defeat the wolves threatening Hearthaven.' : 'Speak with Orin about the wolves in the wild.',
        progress: wolfStage === 1 ? `${Math.min(wolves, 6)} / 6` : wolfStage === 2 ? '6 / 6' : wolfStage >= 3 ? 'Complete' : 'Not started',
        icon: 'paw',
      },
      {
        title: 'A Little Green',
        status: herbStage >= 2 ? 'complete' : herbStage === 1 && herbs >= 5 ? 'ready' : herbStage === 1 ? 'active' : 'available',
        objective: herbStage >= 2 ? 'Tala has everything she needs for her remedies.' : herbStage === 1 && herbs >= 5 ? 'Return to Tala with the gathered sunherbs.' : herbStage === 1 ? 'Gather five sunherbs for Tala.' : 'Speak with Tala about her dwindling supplies.',
        progress: herbStage >= 2 ? 'Complete' : herbStage === 1 ? `${Math.min(herbs, 5)} / 5` : 'Not started',
        icon: 'herb',
      },
    ];
    this.e['side-quest-list'].textContent = '';
    sideQuests.forEach((quest) => {
      this.e['side-quest-list'].appendChild(this.questEntry(quest.title, quest.objective, quest.status, quest.progress, quest.icon));
    });
  }

  questEntry(title, objective, status, marker, iconName = 'scroll') {
    const entry = makeElement(this.document, 'article', `wf-quest-entry wf-quest-entry--${status}`);
    const iconHolder = makeElement(this.document, 'div', 'wf-quest-entry__icon');
    iconHolder.innerHTML = icon(status === 'complete' ? 'check' : status === 'locked' ? 'lock' : iconName);
    const body = makeElement(this.document, 'div', 'wf-quest-entry__body');
    const heading = makeElement(this.document, 'div', 'wf-quest-entry__heading');
    heading.appendChild(makeElement(this.document, 'h4', '', title));
    const statusLabels = { complete: 'Complete', active: 'Active', ready: 'Ready to turn in', available: 'Available', locked: 'Locked' };
    heading.appendChild(makeElement(this.document, 'span', '', statusLabels[status] || status));
    body.appendChild(heading);
    body.appendChild(makeElement(this.document, 'p', '', objective));
    if (status !== 'locked') body.appendChild(makeElement(this.document, 'small', 'wf-quest-entry__progress', String(marker)));
    entry.append(iconHolder, body);
    return entry;
  }

  focus(element) {
    if (!element?.focus) return;
    try {
      element.focus({ preventScroll: true });
    } catch {
      element.focus();
    }
  }
}

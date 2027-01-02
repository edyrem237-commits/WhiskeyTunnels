// Keyboard, mouse and wheel handlers.
// ---------- input ----------
let rebinding = null; // action waiting for a key in the settings screen
const moveStick = { x: 0, y: 0 }; // the touch move stick, each way from -1 to 1 (js/60-touch.js)
addEventListener('movestick', e => {
  const { stickX = 0, stickY = 0 } = /** @type {any} */ (e);
  Object.assign(moveStick, { x: stickX, y: stickY });
});
let editOn = false; // edit mode is open (js/35-editmode.js): the world stands still
const settingsOpen = () => document.getElementById('settings').style.display === 'flex';
/** Escape, or whatever key opens settings — both mean “back / close” when UI is open. */
const uiDismissKey = k => k === 'escape' || k === KB.settings;
/** Shut one overlay during play. Returns true when something closed. */
function uiCloseLayer() {
  if (state !== 'play') return false;
  if (typeof codexPreviewOn === 'function' && codexPreviewOn()) {
    codexPreviewClose();
    return true;
  }
  if (dialogue?.log !== undefined) {
    toggleHistory(false);
    return true;
  }
  if (command) {
    endCommand();
    return true;
  }
  const godPanel = /** @type {HTMLDetailsElement | null} */ (document.getElementById('godPanel'));
  if (godmode && godPanel && !godPanel.hidden && godPanel.open) {
    godPanel.open = false;
    return true;
  }
  if (waveShop) {
    waveShop = null;
    return true;
  }
  if (scoresOpen) {
    scoresOpen = false;
    return true;
  }
  if (skillsOpen) {
    skillsOpen = false;
    return true;
  }
  if (prayerBookOpen()) {
    closePrayerBook(false);
    return true;
  }
  if (memOpen) {
    closeSpellList();
    return true;
  }
  if (healRad) {
    healRad = null;
    healDown = null;
    return true;
  }
  if (orderMenu) {
    closeOrders();
    return true;
  }
  if (radial) {
    closeRadial(false);
    return true;
  }
  if (invOpen) {
    closeInv();
    return true;
  }
  if (book) {
    closeBook(false);
    return true;
  }
  if (burst) {
    burst = null;
    return true;
  }
  if (buildOn) {
    buildOn = false;
    buildLine = buildTurn = null;
    if (ctrl) say(ctrl, 'Build mode off', '#f0ede4');
    return true;
  }
  if (aiming || fireLay) {
    aiming = false;
    endFirewall();
    if (ctrl) cancelHeld(ctrl);
    mouse.l = false;
    return true;
  }
  if (perf.on) {
    perf.on = perf.sync = false;
    return true;
  }
  if (typeof mpChat !== 'undefined' && mpChat.open && typeof mpChatClose === 'function') {
    mpChatClose(true);
    return true;
  }
  return false;
}
/** You are holding block and could guard. */
const guardHeld = m => !m.ai && !!keys[KB.block] && canBlock(m) && m.sta > 0;
function canBlock(m) {
  return (
    (m.hand === 'weapon' || m.hand === 'secondary' || (m.hand === 'spell' && pathHas(m, 'spellGuard'))) &&
    !weapon(m).range &&
    !buildOn &&
    !invOpen &&
    !skillsOpen &&
    !memOpen &&
    !radial &&
    !prayerBook &&
    !orderMenu &&
    !healRad &&
    !book &&
    !burst &&
    !aiming
  );
}
function setFacingMode(on) {
  wheelMode = on;
  faceTarget = ctrl ? ctrl.face : 0;
  if (ctrl) say(ctrl, on ? 'Wheel rotation' : 'Face the cursor', '#f0ede4', 0.7);
}
// ---------- Ctrl+W guard (keydown + beforeunload + Fullscreen Keyboard Lock) ----------
let kbLocked = false;
function shouldGuardUnload() {
  return state === 'play' && SET.guardCtrlW !== false;
}
function syncKeyboardLock() {
  const kb = /** @type {any} */ (navigator).keyboard;
  if (!kb) return;
  if (document.fullscreenElement && SET.guardCtrlW !== false) {
    if (typeof kb.lock === 'function') {
      kb.lock(['KeyW', 'KeyR', 'KeyT', 'KeyN', 'Tab']).then(
        () => {
          kbLocked = true;
        },
        () => {
          kbLocked = false;
        }
      );
    }
  } else if (kbLocked && typeof kb.unlock === 'function') {
    kb.unlock();
    kbLocked = false;
  }
}
function toggleFullscreenLock() {
  if (document.fullscreenElement) {
    if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
  } else if (document.documentElement.requestFullscreen) {
    document.documentElement.requestFullscreen().then(syncKeyboardLock, () => {});
  }
}
document.addEventListener('fullscreenchange', syncKeyboardLock);
addEventListener('beforeunload', e => {
  if (!shouldGuardUnload()) return;
  e.preventDefault();
  e.returnValue = '';
  return '';
});

/** Crouch key held? The crouch key, or C when C isn't bound to something else. Ctrl does nothing as a game key. */
function crouchHeld() {
  if (keys[KB.slide]) return true;
  if (!keys['c']) return false;
  for (const a in KB) if (KB[a] === 'c') return false;
  return true;
}
/** Steer `next` from now on, and put away what the last one had open. */
function switchControl(next) {
  radial = null;
  orderMenu = null;
  /* the skill screen follows the new member */ memOpen = false;
  prayerBook = null;
  closeInv();
  closeBook(false);
  aiming = false;
  ctrl.aimTime = null;
  crossbowInterrupted(ctrl);
  keys.mouse2 = false;
  if (['heal', 'offhand', 'spell', 'instrument'].includes(ctrl.hand)) ctrl.hand = 'weapon';
  ctrl.blocking = false;
  takeControl(next);
  say(ctrl, 'You: ' + ctrl.c.name, '#f0ede4', 1.2);
}
addEventListener('keydown', e => {
  const k = normKey(e);
  if (k === 'backspace' && state === 'play' && waveTipsShown()) return skipWaveTips();
  if (typeof mpChatKeydown === 'function' && mpChatKeydown(e, k)) return;
  if (typeof mpChatCapturing === 'function' && mpChatCapturing()) return;
  if (editOn) return editKey(e, k);
  // Protect Firefox & Chrome against browser Ctrl/Cmd shortcuts during active gameplay without breaking movement
  const CTRL_BLOCKED = new Set(['s', 'd', 'f', 'p', 'a', 'g', 'r', 'w', 'u', 'l', 'k', ' ']);
  if ((e.ctrlKey || e.metaKey) && state === 'play' && !settingsOpen() && SET.guardCtrlW !== false) {
    if (e.code === 'KeyW' || k === 'w') {
      e.preventDefault();
      e.stopPropagation();
      keys[KB.up] = true;
      if (e.code) downAs[e.code] = KB.up; // releasing W clears the bound Up key, whatever it is
      return;
    }
    // Ctrl held: stop the browser shortcut, then let the key do its normal job below
    if (e.ctrlKey && (CTRL_BLOCKED.has(k) || (k >= '0' && k <= '9') || Object.values(KB).includes(k)))
      e.preventDefault();
    else if (CTRL_BLOCKED.has(k)) {
      e.preventDefault();
      e.stopPropagation();
      if (k === KB.jump && ctrl) ctrl.jumpBufT = MOVE.jumpBuf;
      if (!keys[k]) musketKey(k); // reloading works with Ctrl held too
      keys[k] = true;
      if (e.code) downAs[e.code] = k;
      return;
    }
  }
  if (rebinding) {
    e.preventDefault();
    if (KB_BLOCKED.has(k)) return; // H and Ctrl are turned off as game keys: keep waiting for another key
    if (k !== 'escape') {
      bindKey(KB, rebinding, k);
      saveSettings();
    }
    rebinding = null;
    buildSettings();
    return;
  }
  // keep the browser from taking game keys. Firefox on Windows opens its menus on Alt+letter (Alt+S = History) and focuses the menu bar on a lone Alt
  const playing = state === 'play' && !settingsOpen();
  if (
    playing &&
    (k === 'tab' ||
      k === 'alt' ||
      k === ' ' ||
      k.startsWith('arrow') ||
      k === KB.inventory ||
      k === KB.facingMode ||
      k === KB.perf ||
      (k === KB.editMode && SET.editor) ||
      e.altKey)
  )
    e.preventDefault();
  if (skillsOpen && state === 'play' && !settingsOpen() && skillsNavKey(k, e)) return;
  if (keys[k]) return;
  keys[k] = true;
  if (e.code) downAs[e.code] = k;
  if (settingsOpen()) {
    if (uiDismissKey(k)) closeSettings();
    return;
  }
  if (state === 'menu') {
    if (k === 'escape' && menuEscapeKey()) e.preventDefault();
    return;
  }
  if (state === 'dead' && k === 'r') {
    if (story) returnToSave();
    else showMenu();
    return;
  }
  if (k === KB.perf) {
    // F3 cycles: off -> overlay -> overlay with exact draw timing -> off
    if (!perf.on) perf.on = true;
    else if (!perf.sync) perf.sync = true;
    else perf.on = perf.sync = false;
    return;
  }
  if (k === 'f4' && typeof PROJ_DEBUG !== 'undefined') {
    PROJ_DEBUG.on = !PROJ_DEBUG.on;
    if (state === 'play' && ctrl)
      say(ctrl, PROJ_DEBUG.on ? 'Projectile debug on' : 'Projectile debug off', '#7ef9ff', 0.9);
    return;
  }
  if (state !== 'play') return;
  if (k === KB.keyMap && !dialogue) {
    openKeyMap(false);
    return;
  }
  if (k === KB.editMode && SET.editor) {
    openEdit();
    return;
  }
  if (typeof cutscenePreviewOnKey === 'function' && cutscenePreviewOnKey(k)) return;
  if (cutscene && typeof cutsceneKey === 'function' && cutsceneKey(k)) return;
  if (dialogue && dialogueKey(k)) return;
  if (command && commandKey(k)) return;
  if (k === KB.command && !buildOn && !invOpen && story && commandHere()) {
    toggleCommand();
    return;
  }
  // the paths freeze the run: only closing it, escaping, and switching member do anything
  if (treeOpen() && k !== KB.skills && k !== 'escape' && k !== KB.settings && k !== KB.switchChar) return;
  if (uiDismissKey(k)) {
    if (uiCloseLayer()) return;
    openSettings();
    return;
  }
  if (k === KB.scores) {
    scoresOpen = !scoresOpen;
    return;
  }
  if (spectating()) return; // down with nobody to take over (js/43-downed.js)
  if (prayerBookOpen()) {
    if (k !== KB.ultimate && prayerBookInput(k)) return e.preventDefault();
    // reaching for something else shuts the book
    if ([KB.ability, KB.inventory, KB.skills].includes(k)) closePrayerBook(false);
  }
  if (memOpen && k !== KB.ability && spellListKey(k)) return e.preventDefault();
  if (radial && k !== KB.ability && radialKey(k)) return e.preventDefault();
  if (waveShopKey(k)) return;
  // reaching for another tool puts the glyph page away, unpaid
  if (book && [KB.ability, KB.inventory, KB.skills].includes(k)) closeBook(false);
  if (k === KB.facingMode) {
    setFacingMode(SET.altMode === 'toggle' ? !wheelMode : true);
    return;
  }
  if (!buildOn && (k === KB.mainWeapon || k === KB.secondaryWeapon || k === KB.torch)) {
    readyHand(ctrl, k === KB.mainWeapon ? 'weapon' : k === KB.secondaryWeapon ? 'secondary' : 'offhand');
    return;
  }
  if (!buildOn && k === KB.healing) {
    healDown = time;
    return;
  } // tap: ready healing; hold: heal radial (see update)
  if (k === KB.light) {
    if (!e.repeat) toggleLight();
    return;
  }
  if (k === KB.quests && !buildOn) {
    openQuests();
    return;
  }
  if (k === KB.skills) {
    skillsOpen = !skillsOpen;
    if (skillsOpen) {
      // perks first, unless there is only a path skill or a spell to choose
      skillTab = !ctrl.points && canChoose(ctrl) ? 'paths' : 'perks';
      resetSkillsNav();
    }
    radial = null;
    orderMenu = null;
    memOpen = false;
    return;
  }
  if (k === KB.inventory) {
    if (invOpen) closeInv();
    else invOpen = true;
    return;
  }
  // magic keys do nothing for a class without that kind of magic
  if (k === KB.jump && !invOpen && !radial && !orderMenu && !skillsOpen && !book && !healRad) {
    if (typeof mpLatchInputEdge === 'function') mpLatchInputEdge(4);
    ctrl.jumpBufT = MOVE.jumpBuf;
    return;
  }
  if (k === KB.rotate && invOpen && held) {
    held.rot ^= 1;
    return;
  }
  if (musketKey(k)) return;
  if (crossbowKey(k)) return;
  if (k === KB.bayonet && !buildOn && !invOpen && !skillsOpen && !radial && !orderMenu && !book && ctrl) {
    if (holdingMusket(ctrl)) {
      if (!toggleBayonet(ctrl) && ctrl.bayonetAction)
        say(ctrl, ctrl.bayonetAction === 'fixing' ? 'Fixing bayonet...' : 'Removing bayonet...', '#8c8578', 0.5);
    }
    return;
  }
  if (k === KB.build) {
    if (!buildOn && !canBuild()) return say(ctrl, 'Building is for Zombie Waves', '#8c8578', 1.2);
    buildOn = !buildOn;
    if (buildOn) waveShop = null; // the two bars share the bottom of the screen
    buildLine = buildTurn = null;
    closeInv();
    closeBook(false);
    aiming = false;
    say(ctrl, buildOn ? 'Build mode' : 'Build mode off', '#f0ede4');
    return;
  }
  if (buildOn) {
    if (k >= '1' && k <= String(buildPieces().length)) {
      buildKind = +k - 1;
      buildLine = null;
      return;
    }
    if (k === KB.buildMaterial) {
      buildMat = buildMat === 'wood' ? 'iron' : 'wood';
      return;
    }
    if (k === KB.rotate) return turnSteps();
  }
  if (k === KB.plant) plant(ctrl);
  if (k === KB.worldMap && story && !invOpen) {
    toggleWorldMap();
    return;
  }
  if (k === KB.manage && localMapHere() && !invOpen) {
    openManage();
    return;
  }
  if (k === KB.bandage) quickUse(ctrl, 'bandage');
  // E: magic users open the spell radial (below); everyone else fires their class ability at once (no tap delay)
  if (k === KB.ability && isBard(ctrl)) nextInstrument(ctrl);
  else if (k === KB.ability && !canOpenMagicRadial(ctrl)) {
    if (typeof mpLatchInputEdge === 'function') mpLatchInputEdge(32);
    pressAbilityKey(ctrl);
  }
  if (k === KB.pathAbility && !buildOn && !invOpen && !radial && !orderMenu && !skillsOpen && !book && ctrl) {
    if (typeof mpLatchInputEdge === 'function') mpLatchInputEdge(256);
    triggerPathAbility(ctrl);
  }
  if (k === KB.execution && !buildOn && !invOpen && !radial && !orderMenu && !skillsOpen && !book && ctrl) {
    if (typeof MP !== 'undefined' && MP.running && MP.role === 'guest') {
      if (typeof mpLatchInputEdge === 'function') mpLatchInputEdge(128);
    } else if (typeof triggerKnightExecution === 'function') triggerKnightExecution(ctrl);
    return;
  }
  // Q: glyph users hold to draw and let go to cast (js/51-glyphcast.js); others use their ultimate
  if (k === KB.ultimate && !buildOn && !invOpen) {
    if (prayerBookKey()) return; // a Nun's book (js/63-prayerbook.js)
    if (ctrl.c.glyphs) openBook();
    else if (typeof MP !== 'undefined' && MP.running && MP.role === 'guest') mpLatchInputEdge(512);
    else if (canOpenMagicRadial(ctrl))
      triggerAbility(ctrl); // E is their radial, so their class abilities live on Q
    else triggerUltimate(ctrl);
    return;
  }
  if (k === KB.switchChar) {
    if (typeof MP !== 'undefined' && MP.running) {
      if (MP.role === 'guest') {
        say(ctrl, 'Co-op: change party slot in the lobby before you start', '#8c8578', 1.4);
        return;
      }
      if (MP.role === 'host') {
        say(ctrl, 'Co-op: you stay on your character; friends take the others in the lobby', '#8c8578', 1.4);
        return;
      }
    }
    // the next member you may steer, in party order
    const at = party.indexOf(ctrl),
      next = party
        .slice(at + 1)
        .concat(party.slice(0, at))
        .find(canControl);
    if (!next) return;
    switchControl(next);
    return;
  }
  if (k === KB.interact) {
    if (typeof mpLatchInputEdge === 'function') mpLatchInputEdge(8);
    if (!invOpen && nearDowned(ctrl)) return; // held, not pressed: reviving (js/43-downed.js)
    if (!invOpen && nearIslandWreck(ctrl)) return;
    if (!invOpen && pianoInteract(ctrl)) return;
    if (!invOpen && story && storyInteract()) return;
    const lying = !invOpen && nearFloorItem(ctrl);
    if (invOpen && openProp) closeInv();
    else if (lying) grabFloorItem(lying, true);
    else {
      const p = nearProp(ctrl);
      if (!invOpen && delveInteract()) return;
      if (p && !invOpen && delveOpen(p)) return;
      if (p && p.d.waveProp) useWaveProp(p);
      else if (p) {
        invOpen = true;
        openProp = p;
      } else fieldPress = time; // let go soon to pick up your turret (js/44-engineer.js)
    }
    return;
  }
  if (buildOn || invOpen) return;
  if (k === KB.block && ctrl.hand === 'instrument') return bardAccent(ctrl);
  if (k === KB.block && canBlock(ctrl)) {
    ctrl.parryT = SW.parryWindow + (ctrl.add ? ctrl.add.parryWindow || 0 : 0);
  }
  if (k === KB.ability && canOpenMagicRadial(ctrl)) {
    if (memOpen) closeSpellList();
    else if (radial) closeRadial(false);
    else openRadial();
  }
});
addEventListener('keyup', e => {
  if (typeof mpChatCapturing === 'function' && mpChatCapturing()) return;
  let k = normKey(e);
  const was = e.code && downAs[e.code];
  if (was) {
    delete downAs[e.code];
    if (was !== k) keys[was] = false;
    k = was;
  }
  keys[k] = false;
  if (k === KB.interact && grabbed && grabbed.key) endGrab();
  if (k === KB.interact) fieldRelease();
  if (k === KB.healing && healDown !== null && ctrl && state === 'play') {
    if (healRad) {
      updateHealHover();
      if (healRad.hover >= 0) {
        ctrl.healPick = HEALS[healRad.hover];
        readyHand(ctrl, 'heal');
        say(ctrl, IT[ctrl.healPick].name, '#e9e4d4', 0.6);
      }
      healRad = null;
    } else if (!buildOn) readyHand(ctrl, 'heal');
    healDown = null;
  }
  if (k === 'alt' || k === KB.facingMode || (e.altKey && state === 'play')) e.preventDefault();
  if (k === KB.facingMode && SET.altMode === 'hold' && wheelMode && state === 'play') setFacingMode(false);
  if (state !== 'play' || settingsOpen()) {
    aiming = false;
    book = null;
    return;
  }
  if (k === KB.ability && radial) radialRelease();
  if (k === KB.ultimate && book) closeBook(true);
});
/** Spell hand: release the left button to cast what you aimed. */
function releaseSpell() {
  if (!aiming) return;
  releaseHeld(ctrl);
  aiming = false;
  endFirewall();
  const id = curSpell();
  // a guest's earth spells are cast by the host, which counts the times the button was let go
  if (STONE_SPELLS[id] && MP.running && MP.role === 'guest') {
    MP.stoneFired = (MP.stoneFired || 0) + 1;
    return;
  }
  if (!SP[id].manaPerTile && !isHeldSpell(id)) {
    // Cast toward the height-aware cursor point (floor under the cursor), not the flat z = 0 projection.
    const c = cursorWorld();
    castSpell(ctrl, id, c.x, c.y, c.z);
  }
}
addEventListener('blur', () => {
  grabbed = null;
  if (ctrl) {
    ctrl.aimTime = null;
    ctrl.bowDrawing = false;
    ctrl.bowDraw = null;
  }
  for (const k in keys) keys[k] = false;
  for (const c in downAs) delete downAs[c];
  book = null;
  if (ctrl && ctrl.channel) {
    mouse.l = aiming = false;
    endChannel(ctrl);
  }
  endFirewall();
  if (wheelMode && SET.altMode === 'hold') wheelMode = false;
});
cv.addEventListener('mousemove', e => {
  const dx = pageX(e) - mouse.sx,
    dy = pageY(e) - mouse.sy;
  mouse.sx = pageX(e);
  mouse.sy = pageY(e);
  bookDrag(mouse.sx, mouse.sy);
  mouse.mdx = mouse.mdx * 0.8 + dx;
  mouse.mdy = mouse.mdy * 0.8 + dy;
  crossbowPointer(dx, dy);
  if (Math.hypot(mouse.mdx, mouse.mdy) > 6)
    mouse.dir =
      Math.abs(mouse.mdx) > Math.abs(mouse.mdy)
        ? mouse.mdx < 0
          ? 'left'
          : 'right'
        : mouse.mdy < 0
          ? 'over'
          : 'thrust';
});
cv.addEventListener('mousedown', e => {
  mouse.sx = pageX(e);
  mouse.sy = pageY(e);
  if (state !== 'play') return;
  if (dialogue) {
    if (e.button === 0) dialogueClick();
    return;
  }
  if (command) {
    commandDown(e);
    return;
  }
  const aimed = !!(/** @type {any} */ (e).aimed); // sent by the touch attack button: the place is an aim, not something on screen
  if (!aimed && e.button === 0 && devBarClick(mouse.sx, mouse.sy)) return;
  if (spectating()) return;
  if (e.button === 0 && (waveTipClick(mouse.sx, mouse.sy) || waveShopClick(mouse.sx, mouse.sy))) return;
  if (skillsOpen) {
    skillClick(e.button);
    return;
  }
  if (memOpen) {
    spellListPress(e.button);
    return;
  }
  if (prayerBookOpen()) {
    prayerBookPress(e.button);
    return;
  }
  if (orderMenu) {
    orderClick(e.button, e.shiftKey);
    return;
  }
  if (radial) {
    radialClick(e.button);
    return;
  }
  if (grabbed) {
    if (e.button === 0 && grabbed.key) throwGrabbed();
    return;
  }
  if (invOpen && invClick(e.button)) return;
  // right click stops a prayer, whatever is in her hand
  if (e.button === 2 && ctrl.pray) return quitPrayer();
  if (book) {
    e.preventDefault();
    if (e.button === 2) turnBookPage();
    else if (e.button === 0) bookPress(mouse.sx, mouse.sy);
    return;
  }
  if (buildOn) {
    const w = pickWorld(mouse.sx, mouse.sy);
    mouse.wx = w.x;
    mouse.wy = w.y;
    // drag to draw a line of pieces; it is placed (or removed) when the button comes up
    if (e.button === 0 || e.button === 2) startLine(e.button === 2);
    return;
  }
  if (healRad) return;
  const belt = beltHit(mouse.sx, mouse.sy);
  if (belt >= 0 && !aimed) {
    if (e.button === 0 && belt < 4) readyHand(ctrl, beltHands[belt]);
    return;
  }
  // a short right click on a companion lists their orders (js/54-orders.js); held, it still guards, aims or draws
  orderPress = null;
  if (e.button === 2 && !aimed && !aiming && !burst && !ctrl.playing) orderPressAt(mouse.sx, mouse.sy);
  // an instrument in hand: hold left click to play, right click for the accent (js/63-bard.js)
  if (ctrl.hand === 'instrument' && !burst) {
    if (e.button === 2 && KB.block === 'mouse2') bardAccent(ctrl);
    if (e.button !== 0) return;
    mouse.l = true;
    startPlaying(ctrl);
    return;
  }
  // Spell hand (picked from the E radial): hold left click to aim (or lay a firewall), let go to cast; right click cancels
  if (ctrl.hand === 'spell' && !burst) {
    if (e.button === 2 && !(KB.block === 'mouse2' && canBlock(ctrl))) {
      aiming = false;
      endFirewall();
      cancelHeld(ctrl);
      return;
    }
    if (e.button === 2) {
      // Spell Guard (js/44-paths.js)
      keys.mouse2 = true;
      ctrl.parryT = SW.parryWindow + (ctrl.add ? ctrl.add.parryWindow || 0 : 0);
      return;
    }
    if (e.button !== 0) return;
    mouse.l = true;
    if (canAimSpell(ctrl)) {
      const id = curSpell(),
        s = SP[id];
      if (s && s.manaPerTile && spellCdLeft(ctrl, id) > 0) {
        say(ctrl, s.name + ' ' + Math.ceil(spellCdLeft(ctrl, id)) + 's', '#8c8578', 0.6);
        sfx('ui_denied');
      } else if (isHeldSpell(id)) {
        if (startChannel(ctrl, id)) aiming = true;
      } else {
        aiming = true;
      }
    }
    return;
  }
  if (e.button === 2 && KB.block === 'mouse2' && canBlock(ctrl)) {
    keys.mouse2 = true;
    ctrl.parryT = SW.parryWindow + (ctrl.add ? ctrl.add.parryWindow || 0 : 0);
    return;
  }
  if (weapon(ctrl).shape === 'musket' && !burst && !aiming) {
    if (e.button === 2) {
      e.preventDefault();
      // No aiming with the bayonet fixed or while fixing / removing it
      ctrl.aimTime = ctrl.bayonetFixed || ctrl.bayonetAction ? null : 0;
      return;
    }
  }
  if (weapon(ctrl).shape === 'crossbow' && !burst && !aiming) {
    if (e.button === 2) {
      e.preventDefault();
      if (crossbowReady(ctrl)) ctrl.aimTime = 0;
      return;
    }
  }
  if (weapon(ctrl).shape === 'bow' && !burst && !aiming) {
    if (e.button === 2) {
      ctrl.bowDrawing = true;
      ctrl.bowDraw = 0;
      sfx('draw_weapon', ctrl);
      return;
    }
  }
  if (e.button === 0 && ctrl.hand === 'heal' && !burst) {
    mouse.l = true;
    if (ctrl.healPick) quickUse(ctrl, ctrl.healPick);
    return;
  }
  if (e.button === 0) {
    mouse.l = true;
    if (typeof mpLatchInputEdge === 'function') mpLatchInputEdge(1);
    if (burst) burstClick();
    else if (weapon(ctrl).shape === 'bow') {
      if (ctrl.bowDrawing || (ctrl.quickNockT > 0 && spikeIs(ctrl, 'ranger'))) {
        startSwing(ctrl, mouse.dir);
      }
    } else startSwing(ctrl, mouse.dir);
  }
});
addEventListener('mouseup', e => {
  if (command) {
    if (!dialogue) commandUp(e);
    return;
  }
  if (buildOn && buildLine && e.button === (buildLine.remove ? 2 : 0)) endLine();
  if (e.button === 2) {
    keys.mouse2 = false;
    if (ctrl) {
      ctrl.aimTime = null;
      ctrl.bowDrawing = false;
      ctrl.bowDraw = null;
    }
    if (state === 'play' && ctrl) orderReleaseAt(pageX(e), pageY(e));
  }
  if (e.button === 0) {
    if (typeof skillCardEndHold === 'function' && skillCardEndHold()) return;
    if (memOpen && ctrl) spellListRelease();
    if (grabbed && !grabbed.key) endGrab();
    if (held && invOpen && state === 'play' && !overInvPanels()) dropHeld(); // dragged out of the satchel
    mouse.l = false;
    endFirewall();
    if (ctrl && ctrl.hand === 'spell' && state === 'play') releaseSpell();
  }
  if (e.button === 0) endStroke();
});
cv.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('contextmenu', e => {
  if (state === 'play' || book) e.preventDefault();
});
// Scroll wheel (in wheel rotation mode): each notch nudges a target angle a few degrees, up = clockwise.
// Your facing then eases toward the target (the stabilizer), so turning feels weighted instead of snapping.
addEventListener(
  'wheel',
  e => {
    if (state !== 'play' || !ctrl || menu.style.display === 'flex' || settingsOpen() || editOn) return;
    if (book) {
      // with the page open the wheel switches instant cast / floor trap
      e.preventDefault();
      setGlyphTrapMode(!glyphTrapMode);
      return;
    }
    e.preventDefault();
    if (dialogue) {
      if (dialogue.log !== undefined) scrollHistory(e.deltaY < 0 ? 3 : -3);
      else if (dialogue.kind === 'manage') manageWheel(e.deltaY);
      return;
    }
    if (command) return;
    if (skillsOpen) {
      skillsScrollBy(Math.sign(e.deltaY) * 60);
      return;
    }
    if (!wheelMode) {
      if (ctrl.hand === 'instrument' && e.deltaY) nextInstrument(ctrl, e.deltaY > 0 ? 1 : -1);
      return;
    }
    const px = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 300 : e.deltaY;
    if (faceTarget === null) faceTarget = ctrl.face;
    faceTarget -= ((px / 100) * SET.wheelStep * Math.PI) / 180;
  },
  { passive: false }
);
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const TURN_ACCEL = 70; // radians per second squared
/** Fastest a body or its view can turn, in radians per second. Applies whatever the smoothing setting is. */
const turnCap = () => (D.vision.turnDegreesPerSecond * Math.PI) / 180;
/** Turn m toward the cursor (or the wheel angle) with some weight. aim: a ready-made target angle (bow, musket). */
function steerFacing(m, dt, aim = null) {
  // no turning mid-swing
  if (
    aim === null &&
    ((m.atk && !meleeHeld(m.atk)) || radial || orderMenu || memOpen || prayerBook || skillsOpen || healRad)
  )
    return;
  let target;
  if (aim !== null) target = aim;
  else if (wheelMode) {
    if (faceTarget === null) faceTarget = m.face;
    target = faceTarget;
  } else {
    if (Math.hypot(mouse.x - m.x, mouse.y - m.y) < 0.15) return;
    target = Math.atan2(mouse.y - m.y, mouse.x - m.x);
  }
  const k = 1 - Math.pow(clamp(SET.smoothing, 0, 0.98), dt * 60);
  const d = angDiff(target, m.face);
  const want = clamp((d * k) / dt, -turnCap(), turnCap());
  // the turn winds up over a few frames; slowing down is left to the smoothing, so it never overshoots
  const v = m.turnV || 0;
  m.turnV =
    Math.abs(want) > Math.abs(v) || want * v < 0 ? v + clamp(want - v, -TURN_ACCEL * dt, TURN_ACCEL * dt) : want;
  m.face = (((m.face + m.turnV * dt) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  if (wheelMode && aim === null) faceTarget = m.face + angDiff(faceTarget, m.face); // keep the target close so it never winds up
}
/** Where m's view points. It follows the body no faster than turnCap, so snap turns (spells, companions) can't sweep the fog. */
function updateLook(m, dt) {
  if (m.look === undefined) m.look = m.face;
  m.look += clamp(angDiff(m.face, m.look), -turnCap() * dt, turnCap() * dt);
}

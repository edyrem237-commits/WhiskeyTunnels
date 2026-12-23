// Start menu, settings screen, main loop, test hooks.
// ---------- menu ----------
const menu = document.getElementById('menu');
const playButton = document.getElementById('play');
const menuModes = document.getElementById('modes');
const menuBack = document.getElementById('menuBack');
const partySetup = document.getElementById('partySetup');
const modeButtons = menuModes.querySelectorAll('button[data-mode]');
// One entry per update, oldest first. Append new notes to keep existing numbers stable.
// Each is [title, specific note, [general heading, general note]]. The menu shows only the general pair, which must
// not spoil anything, until the player types VERSION_PHRASE.
/** @type {[string, string, [string, string]?][]} */
const versionNotes = [
  [
    'Rendering',
    'Split the game into smaller files and improved rendering speed.',
    ['Performance', 'The game runs faster.'],
  ],
  [
    'Dev test',
    'Added a test stage, editable game data and the F3 performance display.',
    ['Tools', 'New testing tools.'],
  ],
  ['Sound system', 'Added sound effects and the tools to edit them.', ['Sound', 'The game can be heard now.']],
  ['Music', 'Added music slots and fixed sound loading on the live site.', ['Sound', 'Music support and sound fixes.']],
  ['Ambience', 'Added environmental sounds and the first custom recordings.', ['Sound', 'More atmosphere.']],
  [
    'Weapons',
    'Added 3D weapon models and made chopping speed depend on the weapon.',
    ['Combat', 'Weapons look and feel different.'],
  ],
  [
    'Stamina',
    'Reworked stamina, added Shift to sprint and added a way back to the main menu.',
    ['Movement', 'Changes to how you get around.'],
  ],
  ['Project guide', 'Documented development guidelines for the game.', ['Behind the scenes', 'Project upkeep.']],
  ['Main menu', 'Added a Play button that opens mode selection.', ['Menus', 'A simpler way to start a game.']],
  ['Startup', 'Fixed the delay and missing sound on the first menu click.', ['Fixes', 'Smoother startup.']],
  [
    'Party setup',
    'Added individual party customization and cleared building previews after placement.',
    ['Party', 'More control over your party.'],
  ],
  [
    'Ranger',
    'Added the Ranger, subclass equipment, weapon swapping and settings search.',
    ['Classes', 'More ways to play.'],
  ],
  ['Skill editor', 'Added skill boards, class exports and Godmode navigation.', ['Tools', 'New design tools.']],
  ['Combat', 'Updated combat controls, musket aiming and movement sounds.', ['Combat', 'Combat controls feel better.']],
  [
    'Knight skills',
    'Added the Knight skill tree, Sword Flurry, musket effects and editor undo and redo.',
    ['Skills', 'New skills to learn.'],
  ],
  ['Dual Wield', 'Added Dual Wield and adjusted Sword Flurry.', ['Skills', 'New skills and some balancing.']],
  [
    'Musket audio',
    'Added a custom shot sound and a brief muffling effect after firing.',
    ['Sound', 'Better combat sounds.'],
  ],
  [
    'Hairstyles',
    'Added ten hairstyles and synchronized walking motion with footsteps.',
    ['Characters', 'More ways to look.'],
  ],
  [
    'Party tactics',
    'Added formations, F1 commands, fog of war, spell selection and clerical magic.',
    ['Party', 'New ways to lead your party.'],
  ],
  [
    'Movement',
    'Added sliding and jumping, hair previews, spreading fire and water magic.',
    ['Movement', 'New ways to move, and more magic.'],
  ],
  ['Terrain', 'Added biomes, bridges, half-height terrain and voxel structures.', ['World', 'More varied places.']],
  [
    'Zombie world',
    'Expanded the map and added weather, a day and night cycle, and palisades.',
    ['World', 'A bigger, livelier world.'],
  ],
  [
    'Dungeon traversal',
    'Added stairs, bow aiming, multi-stroke glyphs and new Dev test areas.',
    ['World', 'More to explore, and more magic.'],
  ],
  ['Test captures', 'Fixed where automated tests save screenshots.', ['Behind the scenes', 'Testing upkeep.']],
  [
    'Musketeer',
    'Added bayonets, larger dungeon rooms, elevation aiming and two-column party setup.',
    ['Combat', 'More combat options.'],
  ],
  ['Development guide', 'Consolidated the project rules and handoff notes.', ['Behind the scenes', 'Project upkeep.']],
  ['Magic', 'Expanded each spell category to 20 spells.', ['Magic', 'A lot more magic.']],
  [
    'Story mode',
    'Added story Dungeons and kept the original mode as Dungeons Freeplay.',
    ['Game modes', 'A new way to play.'],
  ],
  [
    'Weapon balance',
    'Raised musket damage to 100 and reduced bayonet damage per second by 20.',
    ['Balance', 'Damage adjustments.'],
  ],
  [
    'Class pedestals',
    'Added class selection in the first story dungeon and growth on level-up.',
    ['Story', 'New story content.'],
  ],
  ['Depth sorting', 'Fixed characters drawing behind floors, walls and raised tiles.', ['Fixes', 'Visual fixes.']],
  ['Weather', 'Reworked rain and weather effects.', ['World', 'Better weather.']],
  [
    'Character models',
    'Introduced customizable character models and weapon animations. Reverted in Beta 34.',
    ['Characters', 'A new look for characters.'],
  ],
  [
    'Original characters',
    'Restored the character models and animations used before Beta 33.',
    ['Characters', 'Another pass on how characters look.'],
  ],
  [
    'Gothic interface',
    'Added mahogany menus, class emblems, live attributes, a redesigned satchel and HUD, and this version history.',
    ['Menus', 'A new look for the menus.'],
  ],
  [
    'Keyboard map',
    'Press K to see and edit every keybind on a keyboard layout, with search, undo, save and presets.',
    ['Controls', 'Easier to set up your keys.'],
  ],
  [
    'Class keys',
    'E is your class ability (magic users: spell radial, then left click casts), Q your ultimate (glyph users: spellbook, hold for burst), R fixes the bayonet.',
    ['Controls', 'A new control layout.'],
  ],
  [
    'Progression',
    'Added spell tiers learned on level-up, level 5 class power spikes, mana skills, per-class growth and a full Knight tree.',
    ['Progression', 'Leveling up matters more.'],
  ],
  [
    'Gothic in-game UI',
    'Restyled the radials, spell memory, spellbook, build bar, prompts and dialogue; Tab opens a left-side satchel.',
    ['Menus', 'In-game menus match the new look.'],
  ],
  [
    'Raised floor fixes',
    'Walking animation keeps playing on raised floors, and the player marker, HP bars and effects sit on the right floor height.',
    ['Fixes', 'Visual fixes.'],
  ],
  [
    'Performance pass',
    'Rain costs about a third of what it did, big zombie waves simulate about twice as fast, and F3 can show exact draw timing.',
    ['Performance', 'The game runs faster.'],
  ],
  [
    'Loot and coins',
    'Chests and enemies drop class weapons that get better deeper in, plus coins; a visiting trader buys and sells.',
    ['Items', 'More rewards to find.'],
  ],
  [
    'Audit fixes and enemy stamina',
    'Editor saves no longer break glyphs or spell tiers, Shift no longer sticks keys, a full pack drops items instead of deleting them, fallen story companions come home, and enemy guards break when their stamina runs out.',
    ['Fixes', 'Bug fixes and combat changes.'],
  ],
  [
    'Weapon art and effects',
    'Weapons are now layered 2D anime sprites that match the party, and each element and the musket have richer effects with lots of sparks.',
    ['Visuals', 'Better-looking combat.'],
  ],
  [
    'Manual musket reload',
    'Reloading the musket is now a sequence of alternating keys with a timed powder pour. Bad charges misfire or burst, and the bayonet moved to V.',
    ['Combat', 'One weapon handles very differently.'],
  ],
  [
    'Menu fixes and pickers',
    'Hair and hair color open as picture grids, the menu window and class picker are centered, schools are gone for now, and Dev Test has level buttons.',
    ['Menus', 'Menu fixes and improvements.'],
  ],
  [
    'Crouch and slide',
    'C (or Ctrl) crouches: stamina returns 1.4x as fast and bows and muskets spread 30% less. Slides need a sprint and have a 1 second cooldown, and jumping out of one gives a much smaller speed bonus.',
    ['Movement', 'More ways to move.'],
  ],
  [
    'Vision and night',
    'Longer sight ahead, less around you, weighted turning, even darkness at night and a stronger torch.',
    ['World', 'Seeing and being in the dark have changed.'],
  ],
  [
    'Musket stamina',
    'Shooting a musket no longer costs stamina, and reloading only takes a token amount.',
    ['Balance', 'Stamina adjustments.'],
  ],
  [
    'Bigger zombie waves',
    'Waves start with 10 times as many zombies and party size adds more. A wave tops out at 3,000 with 500 on the map at once; past 500 the zombies get tougher and hit harder instead.',
    ['Balance', 'Tougher fights.'],
  ],
  [
    'Personal XP',
    'Whoever lands the kill gets its full XP and teammates get a tenth of it. Clerics also earn XP for the health their spells restore.',
    ['Progression', 'Experience is shared differently.'],
  ],
  [
    'Steadier zombie waves',
    'Waves start at 50 zombies and add 50 each wave, plus 15 for every extra party member. Zombie health rises 10% a wave.',
    ['Balance', 'Difficulty adjustments.'],
  ],
  [
    'Campaign',
    "Dungeons is now Campaign: a hex world map, new for every campaign, from the home village to the demons' lair, with random plains, forest, desert and mountain maps, events per venture and per hex, and a save at camp.",
    ['Game modes', 'A much larger adventure.'],
  ],
  [
    'H and Ctrl off',
    'H and Ctrl no longer do anything as game keys and can’t be bound. C crouches; Esc has Exit to main menu.',
    ['Controls', 'Control cleanup.'],
  ],
  [
    'Wading',
    'Standing in water sinks you waist-deep and slows you by 65%. Enemies wade too, and bridges stay dry.',
    ['World', 'The terrain affects you more.'],
  ],
  [
    'Trees, grasses and flowers',
    'Five kinds of trees, short and swaying tall grass and four flowers, ready for new maps. See them in the Dev Test plants bay.',
    ['World', 'A greener world.'],
  ],
  [
    'River village',
    'The home village is now a walled river town on the coast, 474 by 290 tiles, with tall timber-frame houses, a church, the manor and wheat fields. After the fire it stands in ruins. Press F in the north gate for the world map.',
    ['World', 'A familiar place has changed.'],
  ],
  [
    'People in the village',
    'Eight survivors come back to the church after the first venture, and a caravan of settlers parks by the north gate after the third, bringing the trader. Press F next to someone to talk.',
    ['Story', 'New faces to meet.'],
  ],
  [
    'Wind in the grass',
    'Flowers and short grass now sway with the wind, like tall grass and wheat.',
    ['World', 'The world feels more alive.'],
  ],
  [
    'Campaign saves',
    "Your character's death now always returns you to the last save, and saves can be exported to a file and imported.",
    ['Saving', 'Quality of life changes.'],
  ],
  [
    'Spoiler-free version history',
    'Version history now shows only general notes. Typing Walmart in the phrase box shows the full notes until the list is closed.',
    ['Menus', 'Menu improvements.'],
  ],
  [
    'Rebuilding the village',
    'After the fire, press F at a ruined house, the smithy, the bakery or the church to rebuild it with your own wood and iron. N opens village management with jobs, stores and projects, M opens the world map, and a notice board outside the church takes you where you want to go. Stamina comes back 10 times faster in the village.',
    [
      'Village life',
      'There is more to do at home between ventures, with new keys: M for the map and N for the village.',
    ],
  ],
  [
    'Water, lightning and crouch musket synergy',
    'Wading in water disables musket firing and reloading (bayonet still works), lightning spells arc farther and jump more across water and wet ground, and crouching braces musket recoil, speeds reload steps, and widens the pan-pour sweet spot.',
    ['Combat', 'Combat, water and magic interact in new ways.'],
  ],
  [
    'Bridge fix',
    'Characters on a bridge no longer sink into the planks; the deck no longer hides their legs.',
    ['Fixes', 'Visual fixes.'],
  ],
  [
    'Church depth fix',
    'Standing beside the church tower or between its wings no longer hides you behind the whole church; each part of the building layers on its own.',
    ['Fixes', 'Visual fixes.'],
  ],
  [
    'Spell knowledge',
    'In the campaign the magic radial shows only spells your character has found out about. Unknown categories and spells are question marks, known spells you have not learned are greyed out, and you can only learn known spells.',
    ['Magic', 'The magic menu is tidier.'],
  ],
  [
    'First venture',
    'Venor finally agrees to take you along. The first venture is now a walk through the forest to a dungeon: goblins in a large central chamber, then three doors side by side marked with a bow, a tome and a sword. Opening one locks the others for good, and each choice has its own dialogue.',
    ['Story', 'A new beginning.'],
  ],
  [
    'Weapon sounds',
    'Reworked synth sounds for every player weapon: unique swings for sword, dagger, axe, mace, bayonet, staff and tome, a twanging player bow shot, and punchier combat/reload sounds. The recorded musket shot file is kept.',
    ['Audio', 'Weapon sounds have been reworked.'],
  ],
  [
    'Ambience, weather, enemy and player sounds',
    'Reworked ambience loops and distant cues, layered weather audio with resonant wind and 2-stage thunder, enemy sounds, terrain footsteps (grass, stone, water, wood, snow, sand), and player movement/status/UI sounds (jump, land, slide, splash).',
    ['Audio', 'World, enemy and player sounds have been reworked.'],
  ],
  [
    'Edit mode',
    'Turn on Edit mode in Settings, then press F2 in a run to freeze the world and change dialogue, weapons and how people look on the spot. Notes take pasted pictures. Changes save as you go, can be undone, and Copy for Claude hands them over.',
    ['Tools', 'A new optional tool in Settings.'],
  ],
  [
    'Smoother fullscreen',
    'Large windows run faster, most of all in the home village: the ground outside your vision is painted once and reused, buildings take fewer draws, rain costs less, and companion and enemy pathing is spread over several frames. Plants you cannot see no longer sway. Settings > Graphics has a render scale; Auto lowers it only while frames are slow and it helps.',
    ['Performance', 'The game runs smoother.'],
  ],
  [
    'Beards and mustaches',
    'Added 10 beards (Stubble, Goatee, Chin Curtain, Van Dyke, Full Trim, Lumberjack, Forked, Braided, Mutton Chops, Wizard) and 10 mustaches (Pencil, Chevron, Handlebar, Walrus, Horseshoe, Brush, Imperial, Fu Manchu, Scruff, Curl) in party setup, campaign saves, and the Character Designer.',
    ['Characters', 'New facial hair options are available.'],
  ],
  [
    'Face variations and Nekomimi face',
    'Added 31 eyes (15 male, 15 female, plus Nekomimi >.<), 16 eyebrows, 31 mouths (15 male, 15 female, plus Nekomimi 3), 16 blemishes/scars, and 16 face accessories (up to 3 at once), with a one-click Nekomimi preset.',
    ['Characters', 'Many new face customization options are available.'],
  ],
  [
    'The church opens',
    'The village church can be entered from its front door (F): as it was, ruined after the fire, and repaired but scarred. Survivors shelter in it from rain. N opens a local map with travel to the church and rebuilt bridges, and Tab there opens village management. Edit mode looks into interiors, and notes record where, when, what and why, with drawing.',
    ['New places', 'There is more to see.'],
  ],
  [
    'AI detection and captions',
    'Settings > AI detection shows who made what: the designer, AI from the designer’s idea, AI, or an outside source, with links where known. Edit mode tab 7 changes a label and records where something was found. Settings > Sound and music has captions that list the sounds you hear, bottom right.',
    ['Options', 'New settings are available.'],
  ],
  [
    'Fire visuals and spread overhaul',
    'Redid fire visuals across four intensity tiers (Low, Med, High, X-High) with layered flickering flames, embers, wind lean, and smoke. Fire now spreads much more slowly, barely spreads in rain, and never crosses rivers.',
    ['World', 'Fire looks richer and spreads more realistically.'],
  ],
  [
    'Character personas and dialogue rewrite',
    'Rewrote campaign and village dialogue with distinct personas: grizzled sarcastic Venor, idealistic-yet-pragmatic player, kind and mischievous justice-minded Beatrice the nun (hinting at joining later), and unique personalities for every villager and settler.',
    ['Story', 'Characters have stronger voices and personalities.'],
  ],
  [
    'Campaign variety and magic',
    'Enemy types now fight their own way (skirmishers, heavies, casters, archers) and all of them appear in the campaign. Hexes show a venture type (rescue, hold out, escort, hunt) and a mark, and each terrain has its own rule. At 0 HP a member is downed and can be revived with F. Barbarian, Carpenter and Ranger have an E ability, and Venor holds back while ahead of you. Campaign magic has eight spells per category, learned from scrolls and mastered by casting or a lesson.',
    ['Campaign', 'New things to do, and new ways to fight and learn.'],
  ],
  [
    'Reasons to go',
    'Hexes are explored, with talk before setting out, on arrival and after. A teacher stands on teacher hexes. The caravan says magic keeps everyone here, and Beatrice joins as a cleric once it arrives. Every class can spend skill points on general upgrades (skill screen, General tab).',
    ['Campaign', 'More to hear, and more ways to grow.'],
  ],
  [
    'Walls on the grid',
    'Town walls now run along the tiles or straight diagonals, wall towers are square, and round roofs and turrets on buildings are square too. Doubled walls are now single except the two layers at the north gate, and market stalls, wells and fountains have new models. Roads are now cobbled with kerb stones, dungeon floors are flagstones, and dungeon walls, pillars and arches are built from stone blocks.',
    ['World', 'Tidier building shapes and new ground art.'],
  ],
  [
    'Combat FX and spell audio polish',
    'Gave fire spells distinct luminous arcane flames (keeping smoky tiered ground fires separate), upgraded all elemental projectiles, slashes, arrows, bullets, torches, parry/guard-break bursts and smoke to cel-shaded anime FX, and reworked magic and combat synth SFX including dedicated lightning and guard-break sounds.',
    ['Combat', 'Combat visuals and spell audio have been polished.'],
  ],
  [
    'New dungeon floors',
    'Freeplay floors now grow their own outline with branches and dead ends, rooms have cut or notched corners, and rooms are furnished (braziers, sarcophagi, weapon racks, tables, shelves, bones, rubble). Chests, crates and barrels have new models and now sit at the right height on raised floors.',
    ['Dungeons', 'New layouts and furnishings.'],
  ],
  [
    'Rain scene and dialogue versions',
    'If it rains before you have met the survivors, they wait inside the church and the meeting plays there with its own lines. Edit mode groups the versions of a moment (rain or not, each door, venture talk that takes turns) with a colour-coded switcher, shows a note on every dialogue and can now edit the talk around ventures.',
    ['Story', 'Dialogue updates.'],
  ],
  [
    'Musket balance',
    "Each musket above the starting one now hits harder and reloads faster: Flintlock 135 damage, Rifled musket 170, Heavy arquebus 210, Mythril rifle 245, so each matches the damage per second of the bow on the same rung. The item panel shows a musket's reload time. Bows and muskets are now separate upgrade ladders, so a musketeer upgrades muskets from the start and a bow user is never moved onto a musket. The Rifled musket and Mythril rifle are far more accurate, and aiming them moves the view toward the cursor and lets you see half again as far ahead.",
    ['Balance', 'Weapon numbers adjusted.'],
  ],
];
const versionButton = document.getElementById('versionButton');
const versionHistory = /** @type {HTMLDialogElement} */ (document.getElementById('versionHistory'));
const versionList = versionHistory.querySelector('ol');
const versionLabel = 'Beta ' + versionNotes.length;
versionButton.textContent = versionLabel + '   ·   Version history';
document.getElementById('versionBuild').textContent =
  versionLabel + '   ◆   ' + (WT_BUILD.startsWith('__') ? 'Local build' : 'Build ' + WT_BUILD);
const VERSION_PHRASE = 'walmart';
const versionPhrase = /** @type {HTMLInputElement} */ (document.getElementById('versionPhrase'));
/** @param {boolean} specific show the full notes instead of the spoiler-free ones */
function showVersionNotes(specific) {
  versionHistory.classList.toggle('specific', specific);
  versionList.replaceChildren();
  versionNotes.forEach(([title, note, general], i) => {
    const row = document.createElement('li'),
      heading = document.createElement('strong'),
      summary = document.createElement('p'),
      number = document.createElement('span');
    number.textContent = 'Beta ' + (i + 1);
    heading.textContent = specific ? title : general ? general[0] : 'Update';
    summary.textContent = specific ? note : general ? general[1] : 'General changes.';
    row.append(number, heading, summary);
    versionList.prepend(row);
  });
  versionList.scrollTop = 0;
}
versionPhrase.oninput = () => {
  const specific = versionPhrase.value.trim().toLowerCase() === VERSION_PHRASE;
  if (specific !== versionHistory.classList.contains('specific')) showVersionNotes(specific);
};
// Every opening starts spoiler-free.
versionButton.onclick = () => {
  versionPhrase.value = '';
  showVersionNotes(false);
  versionHistory.showModal();
  versionList.scrollTop = 0;
};
showVersionNotes(false);
const resumeButton = document.getElementById('resume');
const importButton = document.getElementById('saveImport');
const importInput = /** @type {HTMLInputElement} */ (document.getElementById('saveInput'));
const saveNote = text => (document.getElementById('saveNote').textContent = text);
const hexCount = s => s.story.captured.length + (s.story.captured.length === 1 ? ' hex' : ' hexes');
let importedSave = null; // a read file waiting for the click that replaces the current save
let storyPick = false; // the Campaign mode is selected (it runs as mode 'dungeon' with a story)
// Home -> mode selection -> party setup. Keep the mode buttons in place while configuring the party.
function menuScreen(screen) {
  menu.dataset.screen = screen;
  menu.querySelector('.screen-label').textContent = screen === 'home' ? 'Main menu' : 'Game mode';
  menu.scrollTop = 0;
  playButton.hidden = versionButton.hidden = screen !== 'home';
  menuModes.hidden = screen === 'home';
  menuBack.hidden = screen === 'home';
  partySetup.hidden = screen !== 'party';
  for (const b of modeButtons) {
    const selected = screen === 'party' && b.getAttribute('data-mode') === (storyPick ? 'story' : mode);
    b.classList.toggle('on', selected);
    b.setAttribute('aria-pressed', String(selected));
  }
}
playButton.onclick = () => {
  menuScreen('modes');
  /** @type {HTMLElement} */ (modeButtons[0]).focus();
};
menuBack.onclick = () => {
  if (!partySetup.hidden) {
    menuScreen('modes');
    /** @type {HTMLElement} */ (modeButtons[0]).focus();
  } else {
    menuScreen('home');
    playButton.focus();
  }
};
for (const b of modeButtons)
  b.addEventListener('click', () => {
    const picked = b.getAttribute('data-mode');
    storyPick = picked === 'story';
    mode = storyPick ? 'dungeon' : picked;
    document.getElementById('setupTitle').textContent = b.textContent;
    buildMenu();
    menuScreen('party');
  });
function controlsTable() {
  const K = a => keyName(KB[a]);
  const rows = [
    [K('up') + K('left') + K('down') + K('right'), 'Move'],
    [
      'Mouse',
      'You face the cursor. Moving the mouse also sets your attack and guard direction (left, right, overhead, thrust), shown next to the cursor',
    ],
    [
      'Hold ' + K('facingMode') + ' + wheel',
      'Turn with the scroll wheel instead (up = clockwise, weighted). Hold or toggle: settings',
    ],
    [
      'Left click',
      'Click to shoot a ranged weapon. For melee, hold to wind up (it holds while you keep holding), let go to strike the way you face. More stamina means a faster, harder swing',
    ],
    [
      'Hold right click',
      'Aim the musket at half speed: it rises from low ready to the shoulder and the spread narrows. Left click fires (hip fire without right click).',
    ],
    [
      K('reloadA') + ' / ' + K('reloadB'),
      'Reload the musket, alternating: ' +
        [
          K('reloadA') + ' cock',
          'hold ' + K('reloadB') + ' to prime the pan and let go in the green',
          K('reloadA') + ' powder',
          K('reloadB') + ' ram the ball',
          K('reloadA') + ' full cock',
        ].join(', ') +
        '. Too little powder misfires and too much bursts when you fire. A wrong key fouls the load',
    ],
    [K('dumpCharge'), 'Musket: dump the powder and ball and start the reload again'],
    [
      K('bayonet'),
      'Musket: fix the bayonet (1s), press again to remove it (1s). With the bayonet fixed, left click thrusts, shooting is off, and reloading continues except during a thrust',
    ],
    [
      K('mainWeapon') + ' / ' + K('secondaryWeapon') + ' / ' + K('torch'),
      'Primary weapon / secondary weapon / torch. Drag weapons into either slot in your pack.',
    ],
    [K('block'), 'Hold with a melee weapon to block. Press just before a hit to parry and stun'],
    [
      K('healing'),
      'Hotbar: ready healing (left click uses it). Hold ' +
        K('healing') +
        ' for the heal radial: point at bandage or health potion and let go',
    ],
    [K('skills'), 'Levels and skill tree. Kills give the party XP; each level gives a skill point.'],
    [
      K('ability'),
      'Class ability (for example Sword Flurry or Dual Wield). Magic users: the spell radial instead (8 slots; point and click or let go to pick, MEMORY holds extra spells). Picking a spell readies it: hold left click to aim, let go to cast, right click cancels. Firewall: hold left click and drag (mana per tile, lasts 6 s, passable)',
    ],
    [
      K('ultimate'),
      'Ultimate. Glyph users: tap for the spellbook (bottom-right; LMB on the map places the 2nd cursor, draw on the right page to cast there), hold for the burst glyph (click the five points as their rings close)',
    ],
    [
      K('slide') + ' or Ctrl / ' + K('jump'),
      'Hold to crouch: slower, but stamina returns 1.4x as fast and bows and muskets spread less. Press it while sprinting to slide (1 s cooldown). C is safer than Ctrl, because Ctrl+W can close the tab. Jump clears 1 block up, and a jump out of a slide is a little faster than sprinting',
    ],
    [K('interact'), 'Open a chest, crate or barrel next to you'],
    [
      K('inventory'),
      'Inventory grid. Click to pick up and place, ' + K('rotate') + ' to rotate, right click to use or equip',
    ],
    [K('bandage'), 'Use a bandage'],
    [
      K('build'),
      'Build: 1 plank, 2 palisade, 3 gate, 4 door, 5 wall, 6 barricade, 7 ballista (hold F or LMB 5s to finish blueprint). ' +
        K('buildMaterial') +
        ' wood or iron, ' +
        K('buildGrid') +
        ' grid or free, ' +
        K('rotate') +
        ' rotate. Click to place, right click to take down',
    ],
    [
      'Swing at a tree',
      'Cut it for wood and seeds. Axes cut fastest; a morning star hits several trees. Cut trees never grow back',
    ],
    [K('plant'), 'Plant a seed in front of you. It grows into a tree after one wave'],
    [K('nextWave'), 'Zombie Waves: start the next wave now'],
    [K('worldMap'), 'Campaign: the world map'],
    [K('manage'), 'Campaign: local map (travel) and village management, at home'],
    [K('switchChar'), 'Control the next party member'],
    [K('settings'), 'Settings (Exit to main menu is in here)'],
    [K('perf'), 'Performance overlay: frame times and what is alive'],
  ];
  const t = document.getElementById('ctl');
  t.innerHTML = '';
  for (const [k, d] of rows) {
    const tr = document.createElement('tr'),
      a = document.createElement('td'),
      b = document.createElement('td');
    a.textContent = k;
    b.textContent = d;
    tr.append(a, b);
    t.append(tr);
  }
  document.getElementById('partyHelp').textContent =
    'Subclass sets starting gear. ' + K('switchChar') + ' switches who you control.';
}
const setEl = document.getElementById('settings');
let setFromMenu = false;
/** @param {string} id */
const inputEl = id => /** @type {HTMLInputElement} */ (document.getElementById(id));
/** @param {Event} e */
const inputVal = e => /** @type {HTMLInputElement} */ (e.target).value;
const settingsSearch = inputEl('sSearch');
const settingsGuide = setEl.querySelector('details');
let guideWasOpen = false;
function filterSettings() {
  const words = settingsSearch.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  let any = false;
  for (const group of setEl.querySelectorAll('[data-search]')) {
    let found = false;
    for (const row of group.querySelectorAll('tr')) {
      const text = [group.getAttribute('data-search'), ...Array.from(row.cells, cell => cell.textContent)]
        .join(' ')
        .toLowerCase();
      row.hidden = !words.every(word => text.includes(word));
      if (!row.hidden) found = true;
    }
    group.toggleAttribute('hidden', !found);
    if (found) any = true;
  }
  settingsGuide.open = words.length ? !settingsGuide.hidden : guideWasOpen;
  document.getElementById('sEmpty').hidden = any;
}
settingsSearch.onfocus = () => {
  if (rebinding) {
    rebinding = null;
    buildSettings();
  }
};
settingsSearch.oninput = () => {
  filterSettings();
  setEl.querySelector('.card').scrollTop = 0;
};
settingsSearch.onkeydown = e => {
  if (e.key === 'Escape' && !settingsSearch.value) return;
  e.stopPropagation();
  if (e.key === 'Escape') {
    e.preventDefault();
    settingsSearch.value = '';
    filterSettings();
  }
};
setEl.addEventListener('contextmenu', e => {
  if (rebinding !== 'block') return;
  e.preventDefault();
  KB.block = 'mouse2';
  rebinding = null;
  saveSettings();
  buildSettings();
});
function buildSettings() {
  inputEl('sAlt').value = SET.altMode;
  inputEl('sStep').value = String(SET.wheelStep);
  document.getElementById('sStepV').textContent = String(SET.wheelStep);
  inputEl('sSmooth').value = String(SET.smoothing);
  document.getElementById('sSmoothV').textContent = String(SET.smoothing);
  const ctrlWEl = inputEl('sCtrlW');
  if (ctrlWEl) ctrlWEl.checked = SET.guardCtrlW !== false;
  inputEl('sEditor').checked = !!SET.editor;
  inputEl('sCaptions').checked = !!SET.captions;
  inputEl('sAiDetect').checked = !!SET.aiDetect;
  inputEl('sScale').value = SET.renderScale;
  const t = document.getElementById('sKeys');
  t.innerHTML = '';
  for (const a of Object.keys(KB_DEFAULT)) {
    const tr = document.createElement('tr'),
      l = document.createElement('td'),
      r = document.createElement('td'),
      b = document.createElement('button');
    l.textContent = KB_LABEL[a];
    b.textContent = rebinding === a ? (a === 'block' ? 'key or right click' : 'press a key') : keyName(KB[a]);
    b.className = rebinding === a ? 'wait' : '';
    b.onclick = () => {
      rebinding = a;
      buildSettings();
    };
    r.append(b);
    tr.append(l, r);
    t.append(tr);
  }
  const vt = document.getElementById('sVol');
  vt.innerHTML = '';
  for (const [k, label] of [
    ['master', 'Master volume'],
    ['sfx', 'Effects'],
    ['ui', 'Interface'],
    ['ambience', 'Ambience and horde'],
    ['music', 'Music'],
  ]) {
    const tr = document.createElement('tr'),
      l = document.createElement('td'),
      r = document.createElement('td'),
      inp = document.createElement('input'),
      v = document.createElement('b');
    l.textContent = label;
    inp.type = 'range';
    inp.min = '0';
    inp.max = '1';
    inp.step = '0.05';
    inp.value = String(WT_SND.user[k] ?? 1);
    v.textContent = ' ' + Math.round(+inp.value * 100) + '%';
    inp.oninput = () => {
      WT_SND.user[k] = +inp.value;
      v.textContent = ' ' + Math.round(+inp.value * 100) + '%';
      SET.vol = Object.assign({}, WT_SND.user);
      WT_SND.applyVolumes();
      saveSettings();
    };
    r.append(inp, v);
    tr.append(l, r);
    vt.append(tr);
  }
  controlsTable();
  filterSettings();
}
document.querySelectorAll('#settings nav button').forEach((btn, i) =>
  btn.addEventListener('click', () => {
    settingsSearch.value = '';
    filterSettings();
    if (i === 3) settingsGuide.open = true;
    setEl.querySelectorAll('[data-search]')[i].scrollIntoView({ block: 'start' });
  })
);
function openSettings(fromMenu) {
  if (ctrl) {
    ctrl.aimTime = null;
    ctrl.bowDrawing = false;
    ctrl.bowDraw = null;
  }
  setFromMenu = !!fromMenu;
  settingsSearch.value = '';
  guideWasOpen = settingsGuide.open;
  buildSettings();
  setEl.style.display = 'flex';
  setEl.querySelector('.card').scrollTop = 0;
  // in a run, settings can also leave to the main menu
  document.getElementById('sMenu').style.display = setFromMenu || state === 'menu' ? 'none' : '';
  document.getElementById('sExport').hidden = setFromMenu || state === 'menu' || !story;
  for (const k in keys) keys[k] = false;
  aiming = false;
}
function closeSettings() {
  rebinding = null;
  setEl.style.display = 'none';
  if (settingsSearch.value.trim()) settingsGuide.open = guideWasOpen;
  saveSettings();
  controlsTable();
  if (setFromMenu) document.getElementById('openSet').focus();
}
document.getElementById('sAlt').onchange = e => {
  SET.altMode = inputVal(e);
  if (SET.altMode === 'hold') wheelMode = false;
  saveSettings();
};
document.getElementById('sStep').oninput = e => {
  SET.wheelStep = +inputVal(e);
  document.getElementById('sStepV').textContent = String(SET.wheelStep);
  saveSettings();
};
document.getElementById('sSmooth').oninput = e => {
  SET.smoothing = +inputVal(e);
  document.getElementById('sSmoothV').textContent = String(SET.smoothing);
  saveSettings();
};
const ctrlWInput = inputEl('sCtrlW');
if (ctrlWInput)
  ctrlWInput.onchange = () => {
    SET.guardCtrlW = ctrlWInput.checked;
    saveSettings();
    syncKeyboardLock();
  };
inputEl('sEditor').onchange = () => {
  SET.editor = inputEl('sEditor').checked;
  saveSettings();
};
inputEl('sCaptions').onchange = () => {
  SET.captions = inputEl('sCaptions').checked;
  saveSettings();
};
inputEl('sAiDetect').onchange = () => setAiDetect(inputEl('sAiDetect').checked);
inputEl('sScale').onchange = e => {
  SET.renderScale = inputVal(e);
  saveSettings();
  applyRenderScale();
};
applyRenderScale();
const fsLockBtn = document.getElementById('sFsLock');
if (fsLockBtn) fsLockBtn.onclick = () => toggleFullscreenLock();
document.getElementById('sReset').onclick = () => {
  Object.assign(KB, KB_DEFAULT);
  SET.altMode = CT.altMode;
  SET.wheelStep = CT.wheelDegreesPerNotch;
  SET.smoothing = CT.turnSmoothing;
  SET.guardCtrlW = true;
  SET.editor = false;
  SET.captions = false;
  SET.aiDetect = false;
  SET.renderScale = 'auto';
  applyRenderScale();
  SET.vol = { master: 1, sfx: 1, ui: 1, ambience: 1, music: 1 };
  Object.assign(WT_SND.user, SET.vol);
  WT_SND.applyVolumes();
  saveSettings();
  buildSettings();
};
document.getElementById('sClose').onclick = closeSettings;
document.getElementById('sExport').onclick = exportCampaign;
document.getElementById('sMenu').onclick = () => {
  closeSettings();
  closeInv();
  closeBook(false);
  aiming = false;
  saveAtHome();
  showMenu();
};
document.getElementById('openSet').onclick = () => openSettings(true);

document.getElementById('customize').onclick = () => document.getElementById('partyLabel').scrollIntoView();
document.getElementById('partyStart').onclick = () => document.getElementById('go').click();
const classListEl = document.getElementById('classList');
for (const id of CLASS_IDS) {
  const button = document.createElement('button');
  button.dataset.cid = id;
  button.textContent = id === 'darkpriest' ? 'Dark Priest' : id[0].toUpperCase() + id.slice(1);
  button.onclick = () => {
    const select = document.querySelector('#slots select[name=class]');
    if (select instanceof HTMLSelectElement && select.value !== id) {
      select.value = id;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
  };
  classListEl.append(button);
}
function showClassPreview(slot, kit) {
  const c = CL[slot.cid];
  for (const button of classListEl.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.cid === slot.cid));
  }
  document.getElementById('className').textContent = c.name;
  document.getElementById('sigil').setAttribute('src', 'ui/' + slot.cid + '.webp?v=' + WT_V);
  const stats = document.getElementById('stats');
  stats.replaceChildren();
  const values = {
    Health: c.hp,
    Stamina: Math.round(maxSta({ c })),
    Mana: c.mana,
    Ink: c.ink,
  };
  for (const [label, n] of Object.entries(values)) {
    const row = document.createElement('div'),
      bar = document.createElement('progress'),
      value = document.createElement('span');
    row.textContent = label;
    value.textContent = String(n);
    bar.max = Math.max(150, n);
    bar.value = n;
    bar.setAttribute('aria-label', label);
    row.append(value, bar);
    stats.append(row);
  }
  const list = document.getElementById('kit');
  list.replaceChildren();
  for (const [id, n] of kit) {
    const item = document.createElement('li');
    item.textContent = IT[id].name + (n > 1 ? ' × ' + n : '');
    list.append(item);
  }
}
function buildMenu() {
  closeHairPopout();
  controlsTable();
  partySetup.classList.toggle('story', storyPick);
  document.getElementById('partyStart').textContent = goLabel();
  document.getElementById('go').textContent = goLabel();
  delete document.getElementById('go').dataset.sure;
  const saved = storyPick ? campaignSave() : null;
  resumeButton.hidden = !saved;
  if (saved) resumeButton.textContent = 'Continue · ' + hexCount(saved);
  document.getElementById('saveFile').hidden = !storyPick;
  document.getElementById('saveExport').hidden = !saved;
  importedSave = null;
  importButton.textContent = 'Import save';
  saveNote('');
  const sz = document.getElementById('sizes');
  sz.innerHTML = '';
  sz.hidden = storyPick;
  document.getElementById('sizesTitle').hidden = storyPick;
  document.getElementById('partyHelp').textContent = storyPick
    ? 'Create your character. You start at level 1 with only a dagger; your class comes from the door you open on the first venture. ' +
      Object.values(STORY.companions || {})
        .map(c => c.name + ' (level ' + c.level + ')')
        .join(', ') +
      ' goes with you.'
    : 'Subclass sets starting gear.';
  document.getElementById('partyLabel').textContent = storyPick ? 'Your character' : 'Party';
  for (let n = 1; n <= 6; n++) {
    const b = document.createElement('button');
    b.textContent = String(n);
    b.className = n === partySize ? 'on' : '';
    b.onclick = () => {
      partySize = n;
      buildMenu();
    };
    sz.append(b);
  }
  const sl = document.getElementById('slots');
  sl.innerHTML = '';
  if (storyPick) sl.append(partyCard(storyPlayerSlot, 0));
  else
    for (let i = 0; i < partySize; i++) {
      sl.append(partyCard(partySlots[i], i));
    }
}
// Shared hair and hair color picker: the button toggles a floating grid that never covers the portrait.
// Hovering a tile previews it, clicking picks it and keeps the grid open so several can be tried.
let hairPopEl = null;
let hairPopAnchor = null;
let hairPopCleanup = null;
function closeHairPopout() {
  if (hairPopCleanup) {
    const fn = hairPopCleanup;
    hairPopCleanup = null;
    fn();
  }
  if (hairPopEl) {
    hairPopEl.remove();
    hairPopEl = null;
  }
  hairPopAnchor = null;
}
function rectsOverlap(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}
/**
 * @param {HTMLButtonElement} btn the button that toggles the grid
 * @param {Element} portraitEl kept uncovered
 * @param {{ kind: string, sections: { title: string, items: { id: string, label: string, art: HTMLElement | (() => HTMLElement) }[] }[],
 *   current: () => string, onPreview: (id: string) => void, onCommit: (id: string) => void }} o
 */
function openPickerGrid(btn, portraitEl, { kind, sections, current, onPreview, onCommit }) {
  const alreadySame = hairPopEl && hairPopAnchor === btn;
  closeHairPopout();
  if (alreadySame) return;
  const pop = document.createElement('div');
  pop.id = 'hairPopout';
  pop.className = 'hair-popout ' + kind;
  pop.setAttribute('role', 'group');
  pop.setAttribute('aria-label', kind === 'color' ? 'Hair color' : 'Hair');
  hairPopAnchor = btn;
  const thumbnailJobs = new Map();
  const observer = new IntersectionObserver(
    entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const draw = thumbnailJobs.get(entry.target);
        if (draw) entry.target.prepend(draw());
        thumbnailJobs.delete(entry.target);
        observer.unobserve(entry.target);
      }
    },
    { root: pop, rootMargin: '80px' }
  );
  const search = document.createElement('input');
  if (kind === 'style') {
    search.type = 'search';
    search.placeholder = 'Find a hairstyle';
    search.setAttribute('aria-label', 'Find a hairstyle');
    search.oninput = () => {
      const query = search.value.trim().toLowerCase();
      for (const grid of pop.querySelectorAll('.hair-grid')) {
        let matches = 0;
        for (const opt of grid.querySelectorAll('button')) {
          opt.hidden = !opt.title.toLowerCase().includes(query);
          if (!opt.hidden) matches++;
        }
        grid.previousElementSibling.toggleAttribute('hidden', !matches);
        grid.toggleAttribute('hidden', !matches);
      }
    };
    pop.append(search);
  }
  const mark = () => {
    for (const opt of pop.querySelectorAll('button')) {
      const on = opt.dataset.hairId === current();
      opt.classList.toggle('on', on);
      opt.setAttribute('aria-pressed', String(on));
    }
  };
  for (const { title, items } of sections) {
    const hdr = document.createElement('div');
    hdr.className = 'hair-popout-group';
    hdr.textContent = title;
    const grid = document.createElement('div');
    grid.className = 'hair-grid';
    for (const { id, label, art } of items) {
      const opt = document.createElement('button'),
        name = document.createElement('span');
      opt.type = 'button';
      opt.dataset.hairId = id;
      opt.title = name.textContent = label;
      if (typeof art === 'function') {
        thumbnailJobs.set(opt, art);
        observer.observe(opt);
      } else opt.append(art);
      opt.append(name);
      opt.onmouseenter = opt.onfocus = () => onPreview(id);
      opt.onclick = () => {
        onCommit(id);
        mark();
      };
      grid.append(opt);
    }
    pop.append(hdr, grid);
  }
  mark();
  pop.onmouseleave = () => onPreview(current());
  document.body.append(pop);
  // Position beside the button/controls while explicitly avoiding any overlap with the portrait preview.
  const br = btn.getBoundingClientRect();
  const pr = portraitEl.getBoundingClientRect();
  const pw = pop.offsetWidth || 210;
  const ph = pop.offsetHeight || 260;
  const pad = 8;
  const candidates = [
    { left: br.right + pad, top: clamp(br.top, pad, innerHeight - ph - pad) },
    { left: br.left, top: br.bottom + pad },
    { left: br.left, top: br.top - ph - pad },
    { left: pr.right + pad, top: clamp(pr.top, pad, innerHeight - ph - pad) },
    { left: pr.left - pw - pad, top: clamp(pr.top, pad, innerHeight - ph - pad) },
  ];
  let chosen = null;
  for (const c of candidates) {
    const left = clamp(c.left, pad, Math.max(pad, innerWidth - pw - pad));
    const top = clamp(c.top, pad, Math.max(pad, innerHeight - ph - pad));
    const box = { left, top, right: left + pw, bottom: top + ph };
    if (!rectsOverlap(box, pr)) {
      chosen = { left, top };
      break;
    }
  }
  if (!chosen) {
    const left = pr.right + pad + pw <= innerWidth ? pr.right + pad : Math.max(pad, pr.left - pw - pad);
    chosen = { left, top: pad };
  }
  pop.style.left = Math.round(chosen.left) + 'px';
  pop.style.top = Math.round(chosen.top) + 'px';
  btn.classList.add('open');
  const onDocClick = e => {
    if (!pop.contains(e.target) && !btn.contains(e.target)) closeHairPopout();
  };
  const onKey = e => {
    if (e.key !== 'Escape') return;
    closeHairPopout();
    btn.focus();
  };
  document.addEventListener('click', onDocClick);
  document.addEventListener('keydown', onKey);
  menu.addEventListener('scroll', closeHairPopout);
  addEventListener('resize', closeHairPopout);
  btn.setAttribute('aria-expanded', 'true');
  hairPopEl = pop;
  hairPopCleanup = () => {
    observer.disconnect();
    thumbnailJobs.clear();
    btn.classList.remove('open');
    document.removeEventListener('click', onDocClick);
    document.removeEventListener('keydown', onKey);
    menu.removeEventListener('scroll', closeHairPopout);
    removeEventListener('resize', closeHairPopout);
    btn.setAttribute('aria-expanded', 'false');
    onPreview(current());
  };
}

function partyCard(slot, index) {
  const card = document.createElement('div');
  card.className = 'slot';
  card.innerHTML = `
    <div class="portrait"><canvas width="220" height="220"></canvas><b></b></div>
    <div class="slot-fields">
      ${slot === storyPlayerSlot ? '<label>Name<input name="name" maxlength="24" placeholder="Your name" /></label>' : ''}
      <label>Class<select name="class"></select></label>
      <label>Subclass<select name="subclass"></select></label>
      <label>Gender<select name="gender"></select></label>
      <label>Hair<button type="button" class="hair-btn" name="hair" aria-expanded="false"></button></label>
      <label>Hair color<button type="button" class="hair-btn" name="hairColor" aria-expanded="false"></button></label>
      <label>Beard<select name="beard"></select></label>
      <label>Mustache<select name="mustache"></select></label>
      <label>Eyes<select name="eyes"></select></label>
      <label>Eyebrows<select name="brows"></select></label>
      <label>Mouth<select name="mouth"></select></label>
      <label>Blemish / Scar<select name="blemish"></select></label>
      <label>Face acc 1<select name="acc1"></select></label>
      <label>Face acc 2<select name="acc2"></select></label>
      <label>Face acc 3<select name="acc3"></select></label>
      <label>Preset<button type="button" class="hair-btn" name="nekomimi">Nekomimi (&gt;.&lt; 3)</button></label>
    </div>
    <small></small>
    <details><summary>Inventory</summary><ul></ul></details>`;
  card.querySelector('b').textContent = index ? 'AI ' + index : 'You';
  const portraitEl = card.querySelector('.portrait');
  const canvasEl = card.querySelector('canvas');
  const hairBtn = /** @type {HTMLButtonElement} */ (card.querySelector('[name=hair]'));
  const colorBtn = /** @type {HTMLButtonElement} */ (card.querySelector('[name=hairColor]'));
  const nekoBtn = /** @type {HTMLButtonElement} */ (card.querySelector('[name=nekomimi]'));
  const [role, sub, gender, beardSel, mustacheSel, eyesSel, browsSel, mouthSel, blemishSel, acc1Sel, acc2Sel, acc3Sel] =
    card.querySelectorAll('select');
  if (slot === storyPlayerSlot) {
    card.querySelector('details').open = true;
    // story mode: the class comes from the door opened on the first venture
    role.closest('label').hidden = true;
    sub.closest('label').hidden = true;
  }
  const nameIn = /** @type {HTMLInputElement} */ (card.querySelector('input[name=name]'));
  if (nameIn) {
    nameIn.value = slot.name || '';
    nameIn.oninput = () => (slot.name = nameIn.value);
  }
  for (const id of CLASS_IDS) role.add(new Option(CL[id].name, id));
  for (const name of ['Unspecified', 'Female', 'Male', 'Nonbinary']) gender.add(new Option(name, name));
  for (const id of BEARD_IDS) beardSel.add(new Option(BEARD_STYLES[id].label, id));
  for (const id of MUSTACHE_IDS) mustacheSel.add(new Option(MUSTACHE_STYLES[id].label, id));
  for (const id of EYE_IDS) eyesSel.add(new Option(EYE_STYLES[id].label, id));
  for (const id of BROW_IDS) browsSel.add(new Option(BROW_STYLES[id].label, id));
  for (const id of MOUTH_IDS) mouthSel.add(new Option(MOUTH_STYLES[id].label, id));
  for (const id of BLEMISH_IDS) blemishSel.add(new Option(BLEMISH_STYLES[id].label, id));
  for (const sel of [acc1Sel, acc2Sel, acc3Sel]) {
    for (const id of FACE_ACC_IDS) sel.add(new Option(FACE_ACC_STYLES[id].label, id));
  }
  role.value = slot.cid;
  gender.value = slot.gender;
  if (!slot.beard) slot.beard = 'none';
  if (!slot.mustache) slot.mustache = 'none';
  if (!slot.eyes) slot.eyes = slot.gender === 'Female' ? 'f_default' : 'm_default';
  if (!slot.brows) slot.brows = 'default';
  if (!slot.mouth) slot.mouth = slot.gender === 'Female' ? 'f_default' : 'm_default';
  if (!slot.blemish) slot.blemish = 'none';
  if (!Array.isArray(slot.faceAcc)) slot.faceAcc = [];
  beardSel.value = slot.beard;
  mustacheSel.value = slot.mustache;
  eyesSel.value = slot.eyes;
  browsSel.value = slot.brows;
  mouthSel.value = slot.mouth;
  blemishSel.value = slot.blemish;
  acc1Sel.value = slot.faceAcc[0] || 'none';
  acc2Sel.value = slot.faceAcc[1] || 'none';
  acc3Sel.value = slot.faceAcc[2] || 'none';
  const colorName = id => (id[0] === '#' ? 'custom' : id).replace('_', ' ').replace(/^./, ch => ch.toUpperCase());
  const swatch = id => {
    const el = document.createElement('i');
    el.className = 'hair-swatch';
    el.style.background = hairHex(id);
    return el;
  };
  const hairLabel = id => (HAIR_STYLES[id] ? HAIR_STYLES[id].label : id);
  function showHairButtons() {
    hairBtn.dataset.hairId = slot.hair;
    hairBtn.textContent = hairLabel(slot.hair) + ' ▦';
    colorBtn.dataset.hairId = slot.hairColor;
    colorBtn.replaceChildren(swatch(slot.hairColor), colorName(slot.hairColor) + ' ▦');
  }
  // Female and Male offer their own sets. Unspecified and Nonbinary offer the full catalog.
  function fillHair() {
    const group = hairGroupFor(slot.gender);
    if (!slot.hair || !hairIdsFor(group).includes(slot.hair)) slot.hair = defaultHair(slot.gender, index);
    if (!slot.hairColor) slot.hairColor = defaultHairColor(index);
    showHairButtons();
  }
  const faceExtra = () => ({
    eyes: slot.eyes,
    brows: slot.brows,
    mouth: slot.mouth,
    blemish: slot.blemish,
    faceAcc: slot.faceAcc,
  });
  function previewHair(hairId, colorId) {
    drawPortrait(
      canvasEl,
      CL[slot.cid].color,
      hairId,
      colorId,
      slot.cid,
      slot.gender,
      1 / 73,
      0.91,
      Math.PI / 4,
      slot.beard,
      slot.mustache,
      faceExtra()
    );
  }
  function refresh() {
    const c = CL[slot.cid];
    sub.replaceChildren(new Option(c.alternate ? slot.cid[0].toUpperCase() + slot.cid.slice(1) : c.name, slot.cid));
    if (c.alternate) sub.add(new Option(c.alternate[0].toUpperCase() + c.alternate.slice(1), c.alternate));
    sub.value = slot.subclass;
    card.querySelector('small').textContent = slot === storyPlayerSlot ? '' : c.blurb;
    showHairButtons();
    drawPortrait(
      canvasEl,
      c.color,
      slot.hair,
      slot.hairColor,
      slot.cid,
      slot.gender,
      1 / 73,
      0.91,
      Math.PI / 4,
      slot.beard,
      slot.mustache,
      faceExtra()
    );
    const list = card.querySelector('ul');
    list.replaceChildren();
    let count = 0;
    const kit = slot === storyPlayerSlot ? storyKitList(slot) : parseList(startingItems(slot.cid, slot.subclass));
    if (index === 0 && !storyPick) showClassPreview(slot, kit);
    for (const [id, n] of kit) {
      const item = document.createElement('li');
      const it = IT[id];
      item.textContent = it.name + (n > 1 ? ' × ' + n : '');
      if (it.range)
        item.textContent +=
          ' · ' +
          it.damage +
          ' damage · ' +
          it.maxTargets +
          (it.maxTargets === 1 ? ' target' : ' targets') +
          ' · ' +
          (it.shape === 'musket' ? musketLoadTime(it).toFixed(1) + 's manual reload' : it.reload + 's reload');
      list.append(item);
      count += n;
    }
    card.querySelector('summary').textContent = 'Inventory (' + count + ')';
  }
  role.onchange = () => {
    slot.cid = role.value;
    slot.subclass = slot.cid;
    refresh();
  };
  sub.onchange = () => {
    slot.subclass = sub.value;
    refresh();
  };
  gender.onchange = () => {
    closeHairPopout();
    slot.gender = gender.value;
    if (slot.hair && !hairIdsFor(hairGroupFor(slot.gender)).includes(slot.hair))
      slot.hair = defaultHair(slot.gender, index);
    fillHair();
    refresh();
  };
  beardSel.onchange = () => {
    slot.beard = beardSel.value;
    refresh();
  };
  mustacheSel.onchange = () => {
    slot.mustache = mustacheSel.value;
    refresh();
  };
  eyesSel.onchange = () => {
    slot.eyes = eyesSel.value;
    refresh();
  };
  browsSel.onchange = () => {
    slot.brows = browsSel.value;
    refresh();
  };
  mouthSel.onchange = () => {
    slot.mouth = mouthSel.value;
    refresh();
  };
  blemishSel.onchange = () => {
    slot.blemish = blemishSel.value;
    refresh();
  };
  const syncAcc = () => {
    slot.faceAcc = [acc1Sel.value, acc2Sel.value, acc3Sel.value].filter(id => id && id !== 'none');
    refresh();
  };
  acc1Sel.onchange = syncAcc;
  acc2Sel.onchange = syncAcc;
  acc3Sel.onchange = syncAcc;
  nekoBtn.onclick = () => {
    slot.eyes = 'nekomimi';
    slot.mouth = 'nekomimi';
    eyesSel.value = 'nekomimi';
    mouthSel.value = 'nekomimi';
    refresh();
  };
  hairBtn.onclick = () => {
    const group = hairGroupFor(slot.gender);
    openPickerGrid(hairBtn, portraitEl, {
      kind: 'style',
      sections: ['male', 'female']
        .filter(g => group === 'all' || group === g)
        .map(g => ({
          title: g === 'male' ? 'Male styles' : 'Female styles',
          items: hairIdsFor(g).map(id => ({ id, label: hairLabel(id), art: () => hairThumb(slot, id) })),
        })),
      current: () => slot.hair,
      onPreview: id => previewHair(id, slot.hairColor),
      onCommit: id => {
        slot.hair = id;
        refresh();
      },
    });
  };
  colorBtn.onclick = () =>
    openPickerGrid(colorBtn, portraitEl, {
      kind: 'color',
      sections: [
        {
          title: 'Natural and neutral',
          items: HAIR_COLOR_IDS.filter(id => HAIR_NEUTRAL_COLORS.has(id)).map(id => ({
            id,
            label: colorName(id),
            art: swatch(id),
          })),
        },
        {
          title: 'Fantasy colors',
          items: HAIR_COLOR_IDS.filter(id => !HAIR_NEUTRAL_COLORS.has(id)).map(id => ({
            id,
            label: colorName(id),
            art: swatch(id),
          })),
        },
      ],
      current: () => slot.hairColor,
      onPreview: id => previewHair(slot.hair, id),
      onCommit: id => {
        slot.hairColor = id;
        refresh();
      },
    });
  fillHair();
  refresh();
  return card;
}
// Party and story portraits use the same layered south-facing art as gameplay.
function drawPortrait(
  canvas,
  color,
  hairId,
  hairColorId,
  cid,
  gender,
  zoom = 1 / 73,
  feet = 0.91,
  face = Math.PI / 4,
  beard = 'none',
  mustache = 'none',
  extra = {}
) {
  const o = {
    team: 'party',
    c: { color },
    cid,
    gender,
    x: 0,
    y: 0,
    face,
    hair: hairId,
    hairColor: hairColorId,
    beard: beard || 'none',
    mustache: mustache || 'none',
    eyes: extra.eyes || null,
    brows: extra.brows || 'default',
    mouth: extra.mouth || null,
    blemish: extra.blemish || 'none',
    faceAcc: Array.isArray(extra.faceAcc) ? extra.faceAcc.slice(0, 3) : [],
    eq: {},
    hp: 1,
    expression: 'neutral',
  };
  characterCanvas(canvas, o, canvas.height * zoom, canvas.height * feet, 1, false);
  canvas.dataset.hairRendered = hairId || '';
  Dolls.afterImages(() => {
    if (canvas.isConnected && canvas.dataset.hairRendered === (hairId || ''))
      characterCanvas(canvas, o, canvas.height * zoom, canvas.height * feet, 1, false);
  });
}
/** A head and shoulders thumbnail of one hairstyle in the slot's current color. */
function hairThumb(slot, id) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  drawPortrait(canvas, CL[slot.cid].color, id, slot.hairColor, slot.cid, slot.gender, 1 / 34, 1.84);
  return canvas;
}
function showMenu() {
  if (godmode) {
    godmode = false;
    document.getElementById('godPanel').hidden = true;
  }
  state = 'menu';
  buildMenu();
  menuScreen('home');
  menu.style.display = 'flex';
  playButton.focus();
}
function goLabel() {
  if (storyPick) return campaignSave() ? 'New campaign' : 'Begin';
  return mode === 'waves'
    ? 'Start the Waves'
    : mode === 'devtest'
      ? 'Start the Dev Test'
      : party
        ? 'New run'
        : 'Enter the forest';
}
const goButton = document.getElementById('go');
document.getElementById('saveExport').onclick = exportCampaign;
function finishImport(s) {
  const ok = storeCampaign(s);
  buildMenu();
  saveNote(ok ? 'Save imported. Continue to play it.' : 'This browser would not store the save.');
}
importButton.onclick = () => {
  if (importedSave) finishImport(importedSave);
  else importInput.click();
};
importInput.onchange = async () => {
  const f = importInput.files[0];
  importInput.value = ''; // so the same file can be picked again
  if (!f) return;
  const s = f.size < 5e6 ? parseCampaign(await f.text()) : null;
  if (!s) return saveNote('That file is not a campaign save.');
  if (!campaignSave()) return finishImport(s);
  // there is one save: importing replaces it, so ask with a second click
  importedSave = s;
  importButton.textContent = 'Replace save?';
  saveNote('The file has ' + hexCount(s) + '. It replaces the save in this browser.');
};
resumeButton.onclick = () => {
  closeHairPopout();
  if (loadCampaign()) menu.style.display = 'none';
  else buildMenu();
};
goButton.addEventListener('click', () => {
  if (storyPick && campaignSave() && goButton.dataset.sure !== '1') {
    goButton.dataset.sure = '1'; // there is one save: starting over replaces it, so ask with a second click
    goButton.textContent = 'Replace your save?';
    return;
  }
  closeHairPopout();
  menu.style.display = 'none';
  if (storyPick) startStory();
  else startRun();
});
buildMenu();
menuScreen('home');
state = 'menu';
// index.html?stage=devtest skips the menu and starts the dev-test stage (also used by the smoke test)
if (new URLSearchParams(location.search).get('stage') === 'devtest' && MAPS.devtest) {
  mode = 'devtest';
  menu.style.display = 'none';
  startRun();
}

let last = performance.now(),
  loopPaused = false; // tests pause the real loop and step frames themselves (window.__game.paused)
function frame(now) {
  const raw = now - last,
    dt = Math.min(0.05, raw / 1000);
  last = now;
  if (loopPaused) return requestAnimationFrame(frame);
  try {
    tickRenderScale(raw);
    const t0 = performance.now();
    update(dt);
    const t1 = performance.now();
    render();
    if (perf.sync) perfFlush();
    perfFrame(raw, t1 - t0, performance.now() - t1);
  } catch (err) {
    console.error(err);
  } // one bad frame must not stop the game
  requestAnimationFrame(frame);
}
if (!new URLSearchParams(location.search).has('characterPreview')) requestAnimationFrame(frame);
window.__game = {
  get perf() {
    return perfSummary();
  },
  get sound() {
    return WT_SND.summary();
  },
  get dataProblems() {
    return perf.problems;
  },
  get props() {
    return props;
  },
  get paused() {
    return loopPaused;
  },
  set paused(v) {
    loopPaused = !!v;
  },
  get party() {
    return party;
  },
  get ents() {
    return ents;
  },
  get ctrl() {
    return ctrl;
  },
  get depth() {
    return depth;
  },
  get state() {
    return state;
  },
  update,
  render,
  startRun,
  castSpell,
  castGlyph,
  igniteTile,
  igniteArea,
  douseFire,
  shouldGuardUnload,
  toggleFullscreenLock,
  groundZ,
  MOVE,
  SLIDE_STAM_COST,
  JUMP_STAM_COST,
  BHOP_JUMP_STAM_COST,
  startBurst,
  setDepth(d) {
    depth = d;
    enterFloor();
  },
  toScreen,
  get forts() {
    return forts;
  },
  get res() {
    return res;
  },
  get wave() {
    return wave;
  },
  get wphase() {
    return wphase;
  },
  get map() {
    return map;
  },
  get biome() {
    return biome;
  },
  get elev() {
    return elev;
  },
  get decks() {
    return decks;
  },
  get worldPrefabs() {
    return worldPrefabs;
  },
  get lastOcclusion() {
    return lastOcclusion;
  },
  biomeAt,
  biomeNameAt,
  elevAt,
  deckAt,
  floorZAt,
  pickWorld,
  toScreenZ,
  addPrefabInstance,
  get seen() {
    return seen;
  },
  get vis() {
    return vis;
  },
  get MW() {
    return MW;
  },
  get MH() {
    return MH;
  },
  get radial() {
    return radial;
  },
  get rtsRad() {
    return rtsRad;
  },
  get healHoverTarget() {
    return healHoverTarget;
  },
  get fatigueHoverTarget() {
    return fatigueHoverTarget;
  },
  get fireTiles() {
    return fireTiles;
  },
  FIRE_LEVELS,
  fireIntensityOf,
  get wetTiles() {
    return wetTiles;
  },
  openRadial,
  closeRadial,
  radialItems,
  radialClick,
  openRtsRadial,
  closeRtsRadial,
  rtsItems,
  rtsClick,
  setCtrl(i) {
    if (!party || !party[i]) return;
    ctrl.ai = true;
    ctrl = party[i];
    ctrl.ai = false;
    faceTarget = ctrl.face;
  },
  setMouse(sx, sy, l) {
    mouse.sx = sx;
    mouse.sy = sy;
    if (l !== undefined) mouse.l = l;
  },
  setKey(k, v) {
    keys[k] = v;
  },
  computeVis,
  weaponRigidPose,
  weaponLook,
  poseAt,
  drawBlade,
  setMode(m) {
    mode = m;
  },
  setWave(n) {
    wave = n - 1;
    beginWave();
  },
  addFort(k, m, x, y, a, built = true) {
    const f = makeFort(k, m, x, y, a || 0, built);
    addFort(f);
    return f;
  },
  get fx() {
    return fx;
  },
  get waterfalls() {
    return waterfalls;
  },
  get puddles() {
    return puddles;
  },
  get auxCursor() {
    return auxCursor;
  },
  get weather() {
    return weather;
  },
  get weatherAudioState() {
    return weatherAudioState;
  },
  get dayTime() {
    return dayTime;
  },
  get zombieSeed() {
    return zombieSeed;
  },
  get book() {
    return book;
  },
  get fatigueZone() {
    return fatigueZone;
  },
  get buildChannelFort() {
    return buildChannelFort;
  },
  buildWaves,
  setWeather(t) {
    if (WEATHER_TYPES.includes(t)) {
      weather.type = t;
      weather.timer = 120;
      if (t === 'thunder') weather.flashT = 0.15;
      snapWeatherFx();
    }
    updateWeatherAudio();
  },
  setDayTime(sec) {
    dayTime = ((sec % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;
    computeVis();
  },
  nightFactor,
  isNight,
  openBook,
  closeBook,
  castBookStroke,
  turnBookPage,
  classifyGlyphQ,
  bookLayout,
  bowDrawMetrics,
  BOW_DRAW,
  buildDungeon,
  enterFloor,
  get dungeonStairs() {
    return dungeonStairs;
  },
  get dungeonDecor() {
    return dungeonDecor;
  },
  get dungeonRooms() {
    return dungeonRooms;
  },
  setAuxCursor,
  emitFireFx,
  emitWaterSplash,
  emitAirGust,
  placeFort,
  ghostFort,
  refreshFortLinks,
  tickBuildEffort,
  makeFort,
  startSwing,
  canPlace(k, m, x, y, a) {
    return canPlace(makeFort(k, m, x, y, a || 0));
  },
  setBuild(o) {
    if ('on' in o) buildOn = o.on;
    if ('grid' in o) buildGrid = o.grid;
    if ('kind' in o) buildKind = o.kind;
    if ('mat' in o) buildMat = o.mat;
    if ('rot' in o) buildRot = o.rot;
  },
};
// Dev-test gym API (only meaningful on the dev-test stage): jump between bays, set time, weather and torch.
window.WT_DEV = {
  get bays() {
    return devBays().map(b => ({ id: b.id, label: b.label, x: b.x, y: b.y, rect: b.rect.slice() }));
  },
  get currentBay() {
    return devBayCur;
  },
  tpBay,
  setTime(t) {
    dayTime = ((Number(t) % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;
    computeVis();
    return dayTime;
  },
  setWeather(t) {
    if (!WEATHER_TYPES.includes(t)) return false;
    weather.type = t;
    weather.timer = 1e9; // hold the chosen weather for inspection
    if (t === 'thunder') weather.flashT = 0.15;
    snapWeatherFx();
    updateWeatherAudio();
    return true;
  },
  setTorch,
  /** Put the controlled member at level n (see setMemberLevel); going down refunds all skill ranks. */
  setLevel(n) {
    return ctrl ? setMemberLevel(ctrl, n) : 0;
  },
  setPartyLevel,
  get isNight() {
    return isNight();
  },
};

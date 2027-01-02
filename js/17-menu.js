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
    'Three weapons and stealth',
    'Venture 1 is reworked: Venor knows of a bow in a bear cave, a tome in a hut by the wizard tower and a sword in a mercenary camp, on three hexes next to home. Enemies on campaign maps have to see or hear you, search where they last saw you, and a gunshot draws them from far off. Crouch and use tall grass. If you are seen, Venor calls a run for the trail head. The other two weapons can be fetched later.',
    ['New ways in', 'Early ventures have changed, and going quietly now matters.'],
  ],
  [
    'Village command mode',
    'In the campaign village, press T to select party members, send them somewhere, and set them to chopping trees or rebuilding ruins. They only do what you order.',
    ['Village life', 'There is a new way to run things at home.'],
  ],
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
    'Version history now shows only general notes. The designer’s phrase shows the full notes until the list is closed.',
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
    'Enemy types now fight their own way (skirmishers, heavies, casters, archers) and all of them appear in the campaign. Hexes show a venture type (rescue, hold out, escort, hunt) and a mark, and each terrain has its own rule. At 0 HP a member is downed and can be revived with F. Barbarian, Carpenter and Ranger have an E ability, and Venor holds back while ahead of you. Campaign magic uses the handmade spellbook, learned from scrolls and mastered by casting or a lesson.',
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
    'Character creation',
    'The appearance dropdowns and pop-up grids are replaced by tabs beside the portrait, where every choice is shown as a picture. A Randomize button rolls a look for the selected gender, any part can be locked so it stays, and the Nekomimi eyes now face inward.',
    ['Menu', 'Character creation is quicker.'],
  ],
  [
    'Skill tree',
    'Freeplay, Zombie Waves and the dev test now have a dot skill tree: each level gives 3 tree points, and every spell (or, without magic, a perk) sits behind two stat dots, with caps on what the stats add. It replaces spell picks and opens after a level-up once nothing is close. The campaign still learns from scrolls.',
    ['Progression', 'Changes to how characters grow.'],
  ],
  [
    'Recruiting and the company',
    'Recruiting someone and asking them into the party are now separate steps: talk to a villager to recruit them (the caravan settlers, with stand-in classes), then talk again to ask them along. The notice board has a Company page to send recruits home or bring them back (party of up to six). Venor can no longer be switched to; if you go down with only Venor standing, you watch while he comes to lift you.',
    ['Party', 'Changes to how your party is put together.'],
  ],
  [
    'Musket balance',
    "Each musket above the starting one now hits harder and reloads faster: Flintlock 135 damage, Rifled musket 170, Heavy arquebus 210, Mythril rifle 245, so each matches the damage per second of the bow on the same rung. The item panel shows a musket's reload time. Bows and muskets are now separate upgrade ladders, so a musketeer upgrades muskets from the start and a bow user is never moved onto a musket. The Rifled musket and Mythril rifle are far more accurate, and aiming them moves the view toward the cursor and lets you see half again as far ahead.",
    ['Balance', 'Weapon numbers adjusted.'],
  ],
  [
    'Lock-and-draw glyphs',
    'Glyph users now hold Q to lock a tile and open a see-through page at the cursor, draw, and release to cast. Neater drawings hit harder, glyphs can be left as floor traps (3 at most), Dark Burst lands on the tile, and Light then Dark chains into Eclipse Chain once practised.',
    ['Magic', 'A magic control reworked.'],
  ],
  [
    'Readable export',
    'Export save now writes a readable file with a summary, recent errors, what was on screen and your settings, in any mode. export.html gets it when the game will not start.',
    ['Maintenance', 'Behind the scenes work.'],
  ],
  [
    'The morning after',
    'The burned village now starts in chaos: buildings on fire, smoke everywhere, two wall turrets on the ground, rubble and wrecked carts in the streets. Each venture clears more of it (fires out after the second, debris heaped at the roadsides after the third, gone after the fourth). The ruins and fallen turrets remain.',
    ['World', 'The village changes as time passes.'],
  ],
  [
    'Party quips',
    'Companions now remark on what happens, in a box beside their card at the top left: a fumbled, short or burst musket load, going down, being lifted, low health and level-ups. Venor, Beatrice and the four caravan settlers each speak in their own voice.',
    ['Party', 'Small additions to companions.'],
  ],
  [
    'The tavern',
    'Two cottages near the north gate are now one tavern. It lies wrecked after the fire and can be repaired for 60 wood and 8 iron. Press F at its door to summon recruited party members or send them home.',
    ['Village', 'A new building in the village.'],
  ],
  [
    'Character creator',
    'A separate character creator page (main menu) where you build a look, write a comment, attach reference pictures and save one file to send.',
    ['Tools', 'A new tool.'],
  ],
  [
    'The nun and smarter healers',
    'The cleric has a nun subclass: 1.5 times stronger clerical magic, more mana, much weaker melee. Cleric, nun and Dark Priest companions heal whoever has the lowest share of health, mainly with Mend, keep healing while hurt, restore stamina and use Smite. Beatrice is a nun.',
    ['Party', 'Healers behave differently, and there is a new option.'],
  ],
  [
    'Dev lab',
    'Rebuilt the Dev Test: scenes for every part of the game, an F4 panel for spawning, items, levels, weather and speed, damage dummies, shareable links, and dev scenes never write over your save.',
    ['Tools', 'Testing tools rebuilt.'],
  ],
  [
    'Beatrice and Venor depth',
    'Deepened Venor and Beatrice with expanded story beats (burned village, Beatrice joining, terrain arrivals and campaign victory), more rotating village and venture talk, Beatrice asides across every venture phase, new reactive quip triggers (parry, guard break, heavy kills, healing, rain, nightfall) and calm two-way banter between them.',
    ['Story', 'Companions have more to say on the road and in combat.'],
  ],
  [
    'Character outfits and looks',
    'Added private 3-tier character-specific outfits driven by campaign progress (hidden from character creation, loot, shops and clothing pickers, suppressing generic metal chestplates). Venor wears his charcoal-black turncoat, white cravat, dark-green cloak and gold trim (+4% armor / +8 stamina at Tier 2; +8% armor / +15 stamina at Tier 3) with his auburn curtain-bangs face, smirk, goatee, scruff, eye scar and round glasses. Beatrice wears her charcoal nun habit with crimson-red inner lining, white double-peak bib, gold cross, slate corset, stockings and white lace-up boots (+4% armor / +10% mana regen at Tier 2; +8% armor / +20% mana regen at Tier 3) with her ruby side-wave bob, almond eyes, giggle mouth, freckles, cross hairpin and cheek bandage.',
    ['Characters', 'Venor and Beatrice now wear signature outfits that upgrade with campaign progress.'],
  ],
  [
    'Faster loading and lighter drawing',
    'The home village builds faster and the game starts sooner. A full party turning no longer redraws its characters over and over, the hit flash is cheaper, huge zombie crowds update faster, and nothing is drawn behind the world map or Settings.',
    ['Performance', 'The game runs smoother.'],
  ],
  [
    'Dialogue portraits',
    'Conversations now stand their speakers on the right, JRPG style: listeners are shaded and whoever is talking lights up and steps forward. Venor and Beatrice have drawn full-body portraits.',
    ['Story', 'Conversations look different.'],
  ],
  [
    'Venor’s new look',
    'Venor has the face and hair the designer built in the character creator: dark brown swept half-tie, stubble and a scar over the left eye, without the glasses. The outfit is unchanged.',
    ['Characters', 'A character looks different.'],
  ],
  [
    'New portraits',
    'Venor and Beatrice have new drawn portraits, and your own character is no longer pictured in conversations.',
    ['Story', 'Conversations were touched up.'],
  ],
  [
    'Faster N map and village',
    'The N map is painted while you walk about the village, so it opens finished and zooms without stuttering; the HUD no longer shrinks into it, and picking a place to travel zooms down onto it. Putting up a building repaints only that spot instead of clearing the whole map. Buildings in the village cost less to draw.',
    ['Performance', 'The game runs smoother.'],
  ],
  ['Venor redrawn', 'Venor has a new drawn portrait in conversations.', ['Story', 'A portrait was touched up.']],
  [
    'Faster rain and fire smoke',
    'Rain is now falling drops and splashes alone: the fine full-screen streak layers behind them are gone, and there are more drops instead. In the burned village right after the fire, the smoke is blended on a quarter-size layer and looks the same. Both raise the frame rate without a graphics card.',
    ['Performance', 'The game runs smoother.'],
  ],
  [
    'Survivor search and church meeting',
    'After the first venture the survivors move to the manor and four more are hidden in the burned village. Follow the knocking and hold F to dig them out. Calling the meeting in the church ends the search, makes you the village\u2019s leader and unlocks village management.',
    ['Story', 'New story content.'],
  ],
  [
    'The manor',
    'The manor is now a grand stone house inside its walls, beside a courtyard with a fountain and formal garden, with a great tower in one corner. After the fire you can go inside: a ground floor and an upper floor with fourteen beds. The local map (N) can take you to its courtyard.',
    ['World', 'There is more of home to explore.'],
  ],
  [
    'Act 1: the other villages',
    'After the church meeting the dock village (south of home) and the mountain village appear on the world map. What each elder tells you depends on which you visit first. Both can be repaired, given a watch and defended. New ventures: refugees to walk home, a camp to defend and a waystation to repair.',
    ['Story', 'New places and new kinds of trips.'],
  ],
  [
    'Combat and levelling',
    'Numbers now grow from single digits at level 1 to thousands: each level of difference multiplies damage, enemies come in tiers, and block cost follows the gap. Stamina costs are a share of your pool. Zombie Waves is a 20 round climb with no cap on a round, and every 5th round cleared unlocks another starting weapon. Hits from one swing add into one number.',
    ['Combat', 'Fighting and growing stronger feel different now.'],
  ],
  [
    'Quest list',
    'Press J in the campaign for the quest list. Track a quest and it shows under the venture panel with a marker and distance. The hotbar is 1 primary weapon, 2 secondary, 3 torch, 4 healing, also for keys saved earlier.',
    ['Interface', 'Keeping track of things is easier.'],
  ],
  [
    'Party portraits only',
    'Only party members are pictured in conversations; everyone else speaks without a portrait.',
    ['Story', 'Conversations were touched up.'],
  ],
  [
    'Screams in the search',
    'The four missing are now found two at a time. Each pair screams once and the map marks roughly where. The rubble or boards they are under jump and flash red with every bang. Rebuild prompts wait for the church meeting, and village management shows them over the ruins.',
    ['Story', 'Part of the story was reworked.'],
  ],
  [
    'Wang tiled ground',
    'Grass, snow, sand, ash, fields, water, paving and road textures are Wang tiled so they run across tile edges without a repeating grid, and banks and biome borders have ragged edges instead of straight diamonds.',
    ['Visuals', 'The scenery was touched up.'],
  ],
  [
    'Furniture and rugs',
    'Jumping onto a table or bench now lands you on top of it instead of inside it, and rugs no longer draw over chairs, tables and feet.',
    ['Fixes', 'Small things were fixed indoors.'],
  ],
  [
    'Spell rings show again',
    'Fixed: the rings marking lingering spell zones and spell aim areas were not being drawn.',
    ['A small fix', 'Something that had stopped showing is back.'],
  ],
  [
    'Big code files split',
    'The hair, character art and world drawing files are each split into smaller files. Nothing in the game looks or plays differently.',
    ['Housekeeping', 'Some behind-the-scenes tidying.'],
  ],
  [
    'Venture dialogue variants',
    'Added 1,080 venture dialogue scenes with 1,890 distinct spoken lines across four party combinations. Each campaign remembers which scenes played across saves and retries. The main menu displays the venture scene count.',
    ['Dialogue', 'Ventures have more conversations, and the game remembers which ones you’ve heard.'],
  ],
  [
    'A different first venture',
    'The first venture is interrupted and the party turns back, with dialogue for how it went. The church gives you a sword, Beatrice can teach a first spell, apprenticeships open as you travel, and a History button keeps what was said.',
    ['Campaign', 'The opening expedition and early character progression have changed.'],
  ],
  [
    'Character customization polish',
    'Polished all 31 eyes, 16 eyebrows, 31 mouths, 16 blemishes/scars, 15 face accessories, and stubble/facial hair alignment across E/SE/S/SW/W views: layered cel-shaded irises with a new 16-swatch Eye Color picker, curved half-lids, tapered hair-tinted brows, differentiated mouths with tooth/tongue interiors, two-tone tapered scars, foreshortened glasses/monocle/eyepatches with lens shine, rounded padded bandages, paired front-view earrings, post-hair cross hairpins, sculpted hatched stubble, and synced beard/mustache offsets.',
    ['Appearance', 'Character faces and accessories look sharper, with new eye colors to choose from.'],
  ],
  [
    'Caught on the first venture',
    'Fixed: Venor says something again the moment you are seen on the first venture.',
    ['A small fix', 'Something that had stopped showing is back.'],
  ],
  [
    'A wrecked room and a choice of element',
    'First venture: a catapult stone now wrecks the weapon room as you get close, leaving burning rubble; orcs and bears scatter, mercenaries hold their posts, and the smoke exchange is rewritten. Venor waits at a watch spot and can no longer be what gets you caught. Beatrice’s elements are picked from a numbered reply list and confirmed as permanent.',
    ['Story', 'An early expedition plays out differently, and one conversation is now easier to answer.'],
  ],
  [
    'The four first spells, redone',
    'Hold left click: fire is a flamethrower that leaves burning napalm, water is a whip that lashes on a rhythm, Wind Current charges for a second and throws enemies into the air, and Rubble Revolver gathers six stones behind you to shoot one tap at a time.',
    ['Magic', 'Some spells work very differently now.'],
  ],
  [
    'Spell feel',
    'The flamethrower is a larger stream that leaves far less burning behind, the water whip cracks, and Rubble Revolver gathers and fires faster for lighter stones.',
    ['Magic', 'Some spells feel snappier.'],
  ],
  [
    'The stone lands harder',
    'First venture: impact frames, camera shake and surprised enemy shouts when the stone lands. Venor no longer jitters at his watch spot or talks while he is back up the trail, and his lines are rewritten to follow on from each other.',
    ['Story', 'An early expedition hits harder and its conversations flow better.'],
  ],
  [
    'A scouting job',
    'First venture rebuilt: one mercenary camp under a mage tower, Venor on a hill, a sword stolen from their armory, a catapult strike, sniper cover while you get out, and the smoke noticed once you regroup. The church no longer hands out a sword.',
    ['Story', 'The first expedition has been rebuilt from the start.'],
  ],
  [
    'Under bombardment',
    'First venture: four catapult shots close the camp’s front and sides so you leave past the tower; count the mercenaries and report to Venor, who had his back to the smoke. His cover fire is slower, and he says why he sent you in.',
    ['Story', 'The first expedition ends under heavier fire, by a different way out.'],
  ],
  [
    'Softer fog, quicker turning',
    'The fog of war now fades at its edges and into unexplored ground instead of stepping tile by tile, and lights and darkens more gently. Sight range is unchanged. Turning is less heavy: up to 360 degrees a second (was 270), winding up and following the cursor faster.',
    ['Smoother view', 'Looking around feels gentler.'],
  ],
  [
    'Flame and whip',
    'The flamethrower is thinner and longer and leaves far less burning behind. The water whip flicks up and cracks straight ahead instead of sweeping.',
    ['Magic', 'Some spells move differently.'],
  ],
  [
    'Safer campaign saves',
    'Imported and stored campaign saves now keep a party of at most six, require finite coins and resources, restore only the saved story fields, and rebuild class stats from the shipped class data.',
    ['Saving', 'Saves are checked more carefully.'],
  ],
  [
    'Flamethrower sound',
    'The flamethrower has its own ignition and roar, and no longer leaves burning patches or sets the grass alight.',
    ['Magic', 'A spell sounds different.'],
  ],
  [
    'Quips overhead',
    "Companion quips are now plain white text above the speaker's head instead of a box beside their card.",
    ['Interface', 'Some text moved.'],
  ],
  [
    'Faster rubble',
    'The Rubble Revolver pulls its stones up twice as fast, so it does more damage. Each stone still hits one enemy.',
    ['Magic', 'A spell is stronger.'],
  ],
  [
    'Firelight',
    'At night, fire spells and burning things light up the ground round them, so you can see by them.',
    ['Night', 'The dark behaves differently.'],
  ],
  [
    'Catching flames',
    'The flamethrower sets the grass lightly alight again, in small short fires that barely spread, and its stream breaks and licks up against walls, trees and enemies.',
    ['Magic', 'A spell leaves more of a trace.'],
  ],
  [
    'Keyboard map fits',
    'The keyboard map sizes its keys to the panel, so the keyboard and mouse no longer spill past the edges. In small windows the whole screen scrolls.',
    ['Interface', 'A screen fits better.'],
  ],
  [
    'Sword combo',
    'Swords now chain a five-hit combo: click in succession for two cuts, a moulinet, a feint and lunge and a great cleave, each on its own footwork. With the cursor on an enemy you step toward them. Holding still winds up the hit.',
    ['Combat', 'Melee changes.'],
  ],
  [
    'Travel to every bridge',
    'The local map (N) in the village now travels to every bridge that stands: the five that never broke, and the three broken ones once they are rebuilt. Before the fire all of them are open.',
    ['Travel', 'More places to go.'],
  ],
  [
    'The sword can be taken',
    'First venture fixed: F at the armory rack takes the sword and starts the bombardment, with three stones closing the gates before the fourth flattens the armory, a palisaded camp with tents, cook fires and baggage, a banner-hung stone armory with weapon racks, and a ruined rune tower. Venor’s unused reactions are back, and several lines and a stuck-on-the-trail bug are corrected.',
    ['Fixes', 'The first expedition can be finished as intended.'],
  ],
  [
    'Footsteps and rustling',
    'Footsteps are now real recordings that change with the ground, including bare earth, burnt ground and rubble. Grass, tall grass, wheat, flowers, low leaves and spruce branches rustle as you move through them. Crouching is quieter, with its own slower rustles; sprinting is louder.',
    ['Sound', 'Moving about sounds different.'],
  ],
  [
    'Bug recorder',
    'F8 saves the last half minute or more of play as one small file (your keys, the mouse and everything in the run), so a bug can be played again exactly. The Dev Test panel (F4) can jump to story moments, run scripts, turn the fog off, fly the camera and show motion frame by frame.',
    ['Tools', 'Bugs are easier to report.'],
  ],
  [
    'A camp that feels lived in',
    'First venture camp: the sword lies on a table instead of floating, with timber racks and a spear barrel on the armory walls, tents that cover six tiles, and a three-storey ruined tower. The quest marker no longer hangs over the sword, and one smoke-test fire check now uses fixed rolls. Camp props carry painted materials (`tex`, js/31-materials.js), and long props on raised ground are drawn tile by tile, so the ground no longer covers their front edge.',
    [
      'World',
      'The mercenary camp looks more real, with bigger tents, a taller tower, and wood, cloth, metal and stone you can tell apart.',
    ],
  ],
  [
    'Drawn enemies',
    'Zombies, goblins, grunts, skeletons, orcs and mercenaries are drawn characters instead of boxes, with a walk, a guard, a wind-up and strike for each attack direction, a flinch and a fall. Zombies come in three outfits. Attack marks now sit above their heads.',
    ['Looks', 'Some old stand-ins have proper drawings.'],
  ],
  [
    'A painted world map',
    'The campaign world map is painted and seen from a slight tilt: woods, hills, mountain ranges, dunes and a wavy coast with surf, with small drawn houses for the villages. Neighbouring hexes share their edges, and rivers run from the mountains to the sea, both on the map and through the hexes you venture into.',
    ['Interface', 'A screen looks different.'],
  ],
  [
    'Soft lighting',
    'Torches, fires and fire spells give off soft light that fades with distance and stops at walls. Unlit dungeon floors and nights are darker. Walls, buildings and raised ground shade towards the ground, corners darken where they meet the floor, and shadows under characters are soft. Settings > Graphics can turn it off.',
    ['Visuals', 'The world looks softer.'],
  ],
  [
    'Guard stance',
    'Holding block raises the weapon overhead with the free hand held out toward the enemy, whichever way the guard points. Catching a blow or a shot sweeps the weapon into a pose for its direction (left, right, overhead, thrust) and flows back. What a guard stops and costs is unchanged.',
    ['Combat', 'Blocking looks different.'],
  ],
  [
    'Heavy hits and block stuns',
    'A hit worth more than 20% of your health throws you back; lighter hits hardly move you. Blocking a melee attack staggers the attacker for 0.6 s, except brutes, trolls, bears and enemies two or more levels above you.',
    ['Combat', 'Fights feel weightier.'],
  ],
  [
    'Drawn archers, heavies and beasts',
    'The last boxes are drawn characters now: the four archers, the skeleton mage, the undead, the brute, the troll, the bear and the wandering trader. Archers pull and loose a bow, the mage lifts and points a staff, and the bear rears up and lunges.',
    ['Looks', 'More old stand-ins have proper drawings.'],
  ],
  [
    'Stray zombies and skipping waves',
    'In Zombie Waves a zombie stuck on one spot for 12 seconds rots away, and so does one left alone far from the party for 90 seconds once the whole wave has arrived. N now also skips the wave you are fighting: the zombies left fall apart for no XP, and the wood, iron and healing match the share you killed. A skipped wave counts for your best wave only if nine in ten were dead. The screen now names the wave without counting its zombies, and home is always just called Village.',
    ['Zombie Waves', 'Waves no longer hang on a lost zombie, and can be skipped.'],
  ],
  [
    'Recorded sound effects',
    'Every computer-made sound is replaced by one mixed from real recordings: weapons, hits, blocks, bows, reloading, spells, zombies and skeletons, building, menus, weather and the sounds of the forest and the dungeons. Most have several versions, so repeats sound less alike.',
    ['Sound', 'The world sounds far more real.'],
  ],
  [
    'Guard and combo fixes',
    'You can no longer attack while holding block, and block pressed during a swing raises the guard once the swing ends. Swings started right after lowering the guard show from their wind-up. The last hit of the sword combo no longer shakes the screen.',
    ['Combat', 'Small fighting fixes.'],
  ],
  [
    'Flowing combos for every melee weapon',
    'Swords, greatswords, axes, great axes, maces, hammers, daggers, staves, tomes and bare hands each have their own combo. Chained swings flow into each other: the next click takes over from the follow-through, the blade moves on smooth curves, and turning to a target is part of the wind-up. The sword combo now shows its real choreography, which an older animation was hiding.',
    ['Combat', 'Melee looks and feels different.'],
  ],
  [
    'Playing on a phone',
    'Phones and tablets get touch controls: a move stick (push it right out to sprint), an attack pad that aims at the nearest enemy or where you drag it, and buttons for guard, jump, crouch, use, spells and glyphs. The satchel, skill tree, maps, building and command mode work with taps, drags and pinches. Settings > Touch changes the button size or swaps the sides. Added to the Home Screen, the game plays without internet.',
    ['Interface', 'The game can be played on more devices.'],
  ],
  [
    'Leaderboard',
    'O opens a leaderboard of the party: damage dealt, kills, deaths, knocks (times knocked down) and revives, most damage first. The game keeps running behind it. It counts in every mode and stays with a campaign save. Damage past what an enemy had left does not count, and neither do training dummies or zombies that rot away.',
    ['Interface', 'See who did what in a fight.'],
  ],
  [
    'Special zombies, points and infection',
    'Zombie Waves now mixes in runners (from wave 2), bombers that go for your walls (from wave 3) and armored zombies whose plate turns blows from the front (from wave 5); many waves lean on one of them. Kills pay points. The supply post by the start sells repairs, bandages, potions, wood and iron, and a gamble chest away from your fort rolls weapons and moves after three pulls. Zombie wounds infect: the meter grows, drains health from half full, and whoever dies fully infected rises as a runner. Clerics push it back, and strong ones stop it. Waves top out at 3,000 zombies with 500 at once while their health keeps rising. The end screen shows what killed you, how close your best was and the leaderboard.',
    ['Zombie Waves', 'New dangers, new rewards and a better end screen.'],
  ],
  [
    'Items on the floor',
    'You can drop things: with the satchel open, drag an item out of the panel, or pick it up and click the ground, and it is thrown that way. Items on the floor now show their own picture, get kicked about by anyone who walks into them, and tip over an edge they are left hanging on. Press F beside one, or click it with the satchel open, to take it back. Keep F held (or the mouse button, with the satchel open) to lift it and move it with the cursor; it swings like on a hinge around the spot you took it by. Let go to put it down, or left click while holding F to throw it. What you leave behind is lost when you leave the map.',
    ['Inventory', 'Drop items on the floor, and watch your feet.'],
  ],
  [
    'Sand steps and bows',
    'Footsteps on sand are loose, dry grains giving way instead of a dull thud. Bow shots, for you and for enemy archers, are recordings of real shots with the snap of the string, and the ballista is a heavier one.',
    ['Sound', 'Sand and bows sound more like themselves.'],
  ],
  [
    'A new way to build',
    'Building in Zombie Waves is redone. Drag to draw a whole line of walls, straight or at 45 degrees; corners join by themselves and a gate drops onto a wall. Your companions build and repair between fights, damage shows, and iron can be added to wooden pieces. Spikes, braziers, and platforms with steps (R turns them) are new: from a platform you shoot over the wall. Every piece is drawn in timber and iron. Build mode is now only in Zombie Waves.',
    ['Zombie Waves', 'Building is rebuilt from the ground up.'],
  ],
  [
    'Rain ambience',
    'Rain is a warmer, layered shower loop with soft patter and gentle surges, fading smoothly with intensity and sounding muffled underground and indoors.',
    ['Sound', 'Weather sounds more natural.'],
  ],
  [
    'Quicker opening strike',
    'The first hit of every melee combo winds up about a third quicker than before. Later steps in the string are unchanged, so you can connect before a zombie’s swing comes back when you start a fresh combo.',
    ['Combat', 'The opening melee hit is snappier.'],
  ],
  [
    'Fog on big buildings',
    'Large houses and props no longer pop fully lit the moment one corner of their footprint touches your vision; each strip or tile keeps the fog level of the ground under it, so roofs and far walls stay in the dark until you get closer.',
    ['Fog of war', 'Big buildings reveal gradually at the edge of sight.'],
  ],
  [
    'Handmade spellbook',
    'Removed the generic data-driven filler spells (about ninety placeholder entries). Magic now keeps only the handmade spells: Flamethrower, Water Whip, Wind Current, Rubble Revolver, Firewall, Fireball, Simple Heal, Smite, Fatigue Sapping and Healing Prayer. The Q glyph system is unchanged. Older saves drop removed spell ids when they load.',
    ['Magic', 'A smaller, intentional spell list.'],
  ],
  [
    'Zombie hit reaction',
    'A substantial blow from the party cuts short a zombie wind-up and holds its grab back for a moment while it shuffles a little slower. Flamethrower streams, burn ticks and light chip hits do not re-stun them.',
    ['Zombie Waves', 'Striking zombies now staggers their swing.'],
  ],
  [
    'Escape goes back',
    'Press Esc (or your settings key) to close or go back one step everywhere: main menu screens, settings and the keyboard map, dialogue and its history, maps, village management, quests, the satchel, skill tree, radials, build mode, shop, leaderboard, and the in-game settings overlay. Keybind capture clears first without leaving settings; focused text fields blur before the parent screen closes.',
    ['Interface', 'Esc and your settings key dismiss UI consistently.'],
  ],
  [
    'Beatrice portrait',
    'Beatrice’s dialogue portrait is the designer’s new full-body drawing: red hair, habit, halo and guns, shown whenever she speaks in campaign conversations.',
    ['Story', 'Beatrice’s conversation portrait was updated.'],
  ],
  [
    'Venor portrait',
    'Venor has a new drawn conversation portrait from the designer art.',
    ['Story', 'A portrait was touched up.'],
  ],
  [
    'Dialogue portraits',
    'Anyone with a portrait (party companions except you, and characters with their own outfit art such as Beatrice and Venor) is pictured in a frame inside the dialogue box while they speak; everyone else stays text-only. Portrait files load automatically for every private outfit.',
    ['Story', 'Conversations were touched up.'],
  ],
  [
    'Killbox zombies and breacher bombers',
    'In Zombie Waves the horde now pathfinds by weighted flow: they funnel into open killbox entrances when that is shortest, chew walls when your maze costs more than about fifteen tiles of detour, and overflow choke queues into adjacent fort. Breaching bombers ignore lone decoy stubs, punch tight 1–2 tile breaches with a smaller fort blast, arrive more often, and do far less friendly-fire damage to the horde.',
    ['Zombie Waves', 'Smarter routing, choke overflow, and tighter bomber breaches.'],
  ],
  [
    'High-intensity combat',
    "Shoot bomber kegs with arrows, musket fire or Fireball to detonate them early for crowd clears. From wave 4, The Push surges a share of the wave from one map edge with a horn swell and edge banner while the horde bed rises. Bomber breaches crack the wall, show a short breach marker and pull safe companions to patch when the horde is not on top of the hole. A riposte or block stagger enables a fast reply swing; combo finishers, ripostes and Wind Current expose armored zombies' backs. Melee kills and finishers fill a compact aggression meter that pays out stamina and a brief speed burst. Hold F to revive and drag a downed ally at reduced speed, with revive taking priority over floor items; co-op snapshots sync downed positions and aggression.",
    ['Combat', 'Zombie Waves fights hit harder and move faster.'],
  ],
  [
    'Keqing-speed sword combo',
    'One-handed swords now chain five fast, stylish cuts — a sharp diagonal snap, fluid reverse slash, rising slice, a grounded behind-the-shoulder two-beat flurry, then a dramatic lunging thrust — with tight transitions between clicks. The motion leans Keqing-cool (crisp smears, hip and knee follow-through) but stays on real blade lines with no teleporting or spell FX. Hits land much sooner; damage per swing is tuned so a full string still deals about the same sustained DPS as before, and sword stamina costs are lower so you are not punished for the faster cadence. Greatswords and other weapons are unchanged.',
    ['Combat', 'Sword attacks feel much snappier.'],
  ],
  [
    'Co-op multiplayer',
    'Main menu Multiplayer hosts or joins Zombie Waves and Dungeons Freeplay over serverless peer-to-peer links: a short room code (Trystero), a direct PeerJS id, or copy-paste WebRTC codes with optional custom STUN. The host runs the full simulation; guests steer an assigned party slot. Single-player boot is unchanged until you open Multiplayer.',
    ['Multiplayer', 'Play with friends online, without a dedicated server.'],
  ],
  [
    'Multiplayer menu polish',
    'The Multiplayer lobby now uses the same full-width setup layout as party select, with clearer Trystero / PeerJS / Manual SDP panels, host-only and guest-only fields, scrollable long SDP text areas, roster empty state, and status coloring. Escape backs out one step at a time without kicking you from the lobby while you are typing. In-game connection labels unchanged.',
    ['Menus', 'Multiplayer screens are easier to read and navigate.'],
  ],
  [
    'Multiplayer player guide',
    'The friends lobby speaks plain language: Host a game / Join a game, Quick room code (recommended), Direct join link, and Copy-paste codes with numbered steps. Copy buttons show Copied! feedback; room codes, link IDs, and invite codes are explained without SDP or WebRTC jargon. Party slots and connection status use short actionable messages; in-game HUD says Hosting or Co-op instead of HOST/GUEST.',
    ['Multiplayer', 'Easier to host and join without technical know-how.'],
  ],
  [
    'New editor',
    'The editor has a new look and one Save, Export and Import for everything. Its Animations tab plays every melee combo and guard pose on the real character, with a timeline to change them. Damaged saves and files no longer break the editor or the game.',
    ['Tools', 'Shape every weapon combo yourself.'],
  ],
  [
    'Smarter companions and Cleric triage',
    'Party setup now goes up to seven members. Companion AI sidesteps bomber blasts, kites when crowded, prioritizes threats on the party over distant stragglers, and avoids wasting melee on armored fronts when a flank is open. Clerics dodge first, heal critical and infected allies before Smite, channel Healing Prayer when several are hurt and the fight is stable, with tuned Simple Heal, Prayer, Fatigue Sapping and Smite numbers.',
    ['Combat', 'Bots and Clerics fight and heal more intelligently.'],
  ],
  [
    'The Dark Priest steps away',
    'The Dark Priest is out of the game for now: not in party select, not taught in the campaign, and no Dark Priest weapons turn up as loot or at traders. A Ranger takes the fifth party slot. Campaigns that already have a Dark Priest keep them.',
    ['Classes', 'One class is away for now.'],
  ],
  [
    'Dungeons revamp',
    'Dungeons Freeplay is now Dungeons: a run of 12 floors in four areas (Mines, Flooded Halls, Crypt, Depths), with new layouts every run. The third floor of each area has a boss that holds the stairs shut, calls help, uses its own moves and gets enraged. Each floor has a den whose leader carries the key to a locked vault chest, and can hide a secret room behind a cracked wall, a fountain, graves, spike traps and mimics. Clearing a floor brings the party to the level of the next one, and everyone shares kill XP. The dead come back on the next floor; when all are down the run is over. There is a floor map in the corner, a boss health bar and an end screen.',
    ['Dungeons', 'New floors every run, more to find, and bosses.'],
  ],
  [
    'Crossbows, rage and the opening shot',
    'The Bowman now starts with a heavy crossbow, the first of five for the Knight. A click looses a bolt that goes through two enemies (three from tier 7) and through zombie armour, then the crossbow reloads by itself, also behind a raised guard. Barbarian kills build rage: up to five stacks of damage, attack speed and move speed that fade 6 seconds after the last kill. Shoulder Charge goes further and runs through a whole crowd, stopped only by brutes, trolls and bosses, and companions use it on packs of zombies. A musket ball does 75% more to the first enemy it meets if that enemy is unhurt. Also fixed: a companion who cannot reach a planned wall no longer keeps the others from building it.',
    ['Classes', 'The Bowman, Barbarian and Musketeer each have something of their own.'],
  ],
  [
    'Big Heal and better healers',
    'The Cleric and the Nun know a new spell, Big Heal: one burst on the most hurt ally near the cursor, up to 5 tiles away. It heals 28 health plus 2 for every level after the first, for 30 mana, every 6 seconds, and costs nothing if nobody there is hurt. Companion healers use it, and two mistakes of theirs are fixed: they no longer stay with a lightly hurt ally while another is dying, and they finish Healing Prayer in 3.2 seconds instead of about 30, with the bonus of the Nun. Dungeon side niches no longer end up sealed behind a cut-off room corner.',
    ['Classes', 'Clerics have a stronger heal, and companion healers choose better.'],
  ],
  [
    'Better tomes, stronger magic',
    'Each tier of tome after the first adds 10% to the damage of spells and glyphs, up to 90%, and 5% to healing, up to 45%. The maces of a Cleric add the same to healing. Stuns, slows and knockback do not grow. New for the Mage: the Echo staff, on five tiers. Its harmful spells and glyphs land a second time a moment later for 40% of the damage, but it raises damage only half as much as a tome. Mages find staffs as well as tomes, and a Nun now finds tomes instead of maces. The satchel shows what a tome, staff or mace does for your magic.',
    ['Magic', 'Better tomes make stronger spells, and a new staff repeats them.'],
  ],
  [
    'The Engineer, with the Carpenter as a subclass',
    'The Carpenter is now a subclass of the new Engineer. The Engineer carries a hammer (ten to find) and sets down a Field Turret with the ability key, in any mode: it shoots 10 bolts by itself at enemies who are already fighting, its damage follows your weapon, and tapping interact beside it picks it up for a shorter wait. With an Engineer around, ballistas cost no mana and iron walls take less iron, and from level 5 holding interact beside a turret or ballista makes it shoot 50% faster. The Carpenter keeps the axe and gets a Quick Barricade: three tiles the party walks through and shoots over while enemies have to break it, gone after 12 seconds. The skills screen switches the key between it and Throwing Axe. Wooden pieces finished with a Carpenter around are 50% tougher. Existing Carpenters become Engineer (Carpenter) and keep everything, and the Dock carpenter teaches both.',
    ['Classes', 'A new class, the Engineer, with the Carpenter as a subclass.'],
  ],
  [
    'The Bard',
    'A new class for Zombie Waves and Dungeons. E takes out an instrument and changes to the next; hold left click to play. The lute is a song: play for 3 seconds and everyone within 8 tiles takes 15% less damage for 30 seconds, unless a hard hit breaks it off. The snare drum is a rhythm: everyone in range attacks, reloads and recovers spells 15% faster for as long as you play, and right click is an accent that shoves enemies back, harder on the beat. Each member has at most one song and one rhythm. A bard earns 30% of the XP for kills by those they are helping. Companion bards play by themselves, with a MUSIC order to stop them. The instruments are silent until they get tunes.',
    ['Classes', 'The Bard plays instruments that make everyone nearby fight better.'],
  ],
  [
    'Village quests that stay until they are done',
    'The dock and mountain village quests now start with asking the elder, point to them, and stay listed until you have. Before, a village that was repaired, manned and defended dropped off the list even when its elder had not been asked, and act 1 could not end. The quest also says that the raid comes after you have been away. Coming home from the first venture after being seen, Venor no longer lectures you as if neither of you had noticed the smoke.',
    ['Campaign', 'Clearer quests for the other villages, and a fix to the first return home.'],
  ],
  [
    'You speak up on ventures',
    'With both Venor and Beatrice in the party, your character now has a line in all 270 venture scenes, where before only the two of them talked. 119 of those scenes are new conversations, and drivers, captives, refugees, camp folk and the waystation keeper join in on some.',
    ['More to say', 'Your character talks with both companions on ventures.'],
  ],
  [
    'What the villages know',
    'The dock and mountain elders now tell you what they saw before the attack, in different words depending on which you ask first. Together their accounts explain why the villages were burned, and the end of act 1 points the way on.',
    ['Story', 'The dock and mountain elders have their stories to tell.'],
  ],
  [
    'Orc patrols in the burned village',
    'Coming home after the first venture, three small bands of orcs are still walking the village: one on the street between the north gate and the church, one by the market, one on the west shore. They watch and listen like the enemies on a venture, so you can crouch past them, strike first for double damage, or fight. Venor speaks up the first time you see them. Beaten patrols stay beaten, the rest are gone once the church meeting starts, and you can’t travel by the local map while one is after you. You come home with at least 60% health, and a companion who falls in the village gets back up when it is quiet. The survivors know the orcs are still about, and at the church meeting you ask to hear what happened rather than what did it.',
    ['Campaign', 'The burned village is not as empty as it looks.'],
  ],
  [
    'Dialogue versions',
    'In edit mode, every scene now lists its versions under its lines: what it said before, why it was changed, who asked for it and what is true in the story when it plays.',
    ['Behind the scenes', 'Dialogue now keeps a record of its changes.'],
  ],
  [
    'Musketeers fight with shot and blade',
    'Musketeer companions now go back and forth between musket and bayonet. They fire, fix the bayonet and charge while the musket reloads, step back as the reload ends, and fire again. Before, they never used the bayonet unless you had allowed melee in their orders. They now start at MID distance with melee and ranged both on; turn either off, or order them FAR, to hold them back.',
    ['Musketeer', 'Musketeer companions switch between shooting and the bayonet all through a fight.'],
  ],
  [
    'Dialogue that follows what happened',
    'With one companion along, Venor and Beatrice now answer what you actually said in 540 venture scenes; many replies had been written for a different line. In the story, you no longer promise beds first and then pick the forge, Beatrice counts eight here instead of eight who made it out, she asks to join without quoting a talk you may have missed, and the ending no longer makes the campaign sound a few days long. Villagers stop saying things that are no longer true once their building stands, the dock and mountain watches warn you that the raid comes after you leave, and you notice the smoke yourself when Venor is down.',
    ['Campaign', 'People answer what you said and remember what happened.'],
  ],
  [
    'Who led the attack',
    'The elders now describe the three demons more closely, and Venor works out what the third one was: a demon prince, with two demons working for it.',
    ['Story', 'The elders remember more about the attack.'],
  ],
  [
    'Venor and Beatrice find their voices',
    'The last 151 venture scenes with both companions along are rewritten as real conversations, in place of stock lines such as "We have a minute to take a spare lamp". Drivers, captives, refugees, camp folk and the waystation keeper speak in more of them.',
    ['More to say', 'Richer talk with both companions on ventures.'],
  ],
  [
    'Fantasy zombie battlefields',
    'Zombie Waves adds six handcrafted maps—Salt-Mirror Cistern, Basalt Tideway, Sunken Root-Sanctum, Astrolabe Mesa, Ashen Springs, and Mountain Ravine—with distinct terrain, lighting and per-map FX. Party setup’s Battlefield list offers Procedural plus those six; your pick is saved for the next run. Maps also load via ?stage=map-id and the Dev lab Waves scenes.',
    ['Zombie Waves', 'Six fantasy battlefields and a Battlefield picker (Procedural + six maps).'],
  ],
  [
    'Melee opens at max reach',
    'Every melee combo now opens on that weapon’s longest natural strike: one-handed swords on a crisp forward thrust at 2/3 speed with DPS unchanged; greatswords, axes, hammers, maces and tomes on a lunging overhead reach; daggers and staves on an extended thrust; bare hands on a long jab — then each string chains into varied follow-ups. Stamina and damage tuning stay balanced.',
    ['Combat', 'The first swing of every melee weapon reaches out first.'],
  ],
  [
    'The lair waits for both elders',
    'You could walk across the world map straight into the demons’ lair and win without visiting either village. The lair now stays closed, with a red outline, until the elders of the dock and mountain villages have both told you what they know. Pointing at it says who you still have to ask, and so does its quest. A campaign that had already explored up to the lair can still go in.',
    ['Campaign', 'The lair stays closed until you have heard both elders.'],
  ],
  [
    'Splitting, Storm and Mercy staffs',
    'Three more staffs, each on five tiers. The Splitting staff sends Fireball, Rubble stones and Smite out as three, each for 45% of the damage; an enemy is only ever hit by one of them. With the Storm staff, Wind Current runs a spark through up to four enemies soaked by water, for twice the damage of the gust. With the Mercy staff, healing someone at full health gives them a shield of up to 15% of their health that fades in 6 seconds, shown as the pale part of their health bar. Mages find Splitting and Storm, Clerics and Nuns find Mercy.',
    ['Magic', 'Three new staffs: one splits spells, one sparks, one shields.'],
  ],
  [
    'Quick Nock without the wait',
    'From level 5, the free instant arrow a Ranger earns with a hit is ready the moment the arrow lands. Before, the first one had to wait about a second for the bow to reload.',
    ['Classes', 'A Ranger can follow up a hit at once.'],
  ],
  [
    'Holy brand',
    'Smite now leaves a Holy brand on a living enemy for 5 seconds. Everyone in the party who hits a branded enemy heals a little, up to a set amount for each brand. Against the undead Smite hits hard, as before.',
    ['Classes', 'Smite is worth casting on the living too.'],
  ],
  [
    'Flames find the gaps',
    'The flamethrower still breaks on every body it hits, and what is left now flows round it and through the gaps in a crowd. Each lick of flame gets through at most three enemies; anyone behind the third in line is safe from it. Before, it burned everyone in reach.',
    ['Magic', 'Fire moves through a crowd more believably.'],
  ],
  [
    'Stream and Lightning',
    'Two new spells for Mages, made to be used together. Stream, under Water, is a high-pressure hose: hold it to shove enemies back, soak them, put out fires and leave a trail of water. It barely hurts, and the water goes through up to three enemies. Lightning, under Air, strikes the first enemy in its way or the spot you aim at. If there is water there, the current runs along all of the water that touches and shocks every enemy standing in it. Your party is safe. With the Storm staff it also leaps on to soaked enemies out of the water. Puddles now flow together instead of lying as squares.',
    ['Magic', 'Hose the ground with Stream, then send Lightning through the water.'],
  ],
  [
    'Freeze',
    'A new Water spell for Mages. It throws three shards of ice that slow whoever they hit. If one lands in water, such as the trail Stream leaves, the whole pool turns to ice and every enemy standing in it is frozen solid for 3.5 seconds. Heavy enemies and bosses break out much sooner, enemies on fire thaw four times as fast, and someone who has just thawed can’t be frozen again for 4 seconds. Your party never freezes.',
    ['Magic', 'Soak them with Stream, then freeze the pool.'],
  ],
  [
    'Warmup waves',
    'Zombie Waves opens with three brisk warmup rounds: 100, then 150, then 200 easy shamblers (and a few runners from wave 2) tuned to drop in about a second against starter weapons. Wave 4 picks up where the old wave 1 left off—same counts, health curve, specials, “The Push” surges and weapon unlocks, just three waves later.',
    ['Zombie Waves', 'Three easy opening hordes, then the climb you remember.'],
  ],
  [
    'Engineer paths',
    'The Engineer class now splits three ways in party setup. The Engineer mans a swivel volley gun that only shoots while you hold interact beside it, and keeps the iron-and-ballista bonuses. The Glyph Engineer sets rune turrets that track and shoot on their own, below the Engineer’s top firepower. The Carpenter still throws up quick spiked barricades, repairs faster, and finishes wood tougher.',
    ['Classes', 'Engineer, Glyph Engineer and Carpenter each build differently.'],
  ],
  [
    'Four spell tiers',
    'Spells now come in four tiers that open as you level: tier 1 from the start, tier 2 at level 5, tier 3 around level 10 and tier 4 at level 15. A new Mage starts with one new spell, Firebolt: a quick bolt of fire that hits hard, sets its target alight and can be thrown every 1.5 seconds. Everything else is learned. A new Cleric or Nun starts with Simple Heal. Flamethrower, Firewall (level 6) and Big Heal are tier 2, Lightning (level 9) and Healing Prayer are tier 3, and Fireball is tier 4. In Dungeons and Zombie Waves each level still pays for one new spell in the skill tree. In the campaign, a scroll only teaches spells of a level you have reached, and stays in your satchel until then. Spells you already know in a saved campaign stay yours.',
    ['Magic', 'Magic now grows with you: one spell to begin with, the strongest much later.'],
  ],
  [
    'Water that looks like water',
    'Puddles are no longer circles. Water that touches runs together into one uneven pool with damp soil round it, a bank, drifting reflections and slow ripples, and it shrinks from the edges as it dries. Rain puddles are uneven too, and frozen pools turn pale and crack. Freeze itself looks plainer: rime round the feet of slowed enemies and ice up to the waist of frozen ones.',
    ['Visuals', 'Puddles and pools look more natural.'],
  ],
  [
    'Three power tiers',
    'The campaign now has three power tiers, one for each third of the world map. They start at levels 1, 8 and 15, and numbers run in one and two digits, then three and four, then five and six. In each tier ordinary enemies take a good while at first and fall in one or two swings by the end; then the next tier makes them dangerous again, in health and in damage. Lands of a finished tier stay weak and teach you little. Weapons you find follow your level inside the land’s tier instead of the number of ventures. Firebolt and every melee swing look stronger in tier 2 and superhuman in tier 3, and hits throw enemies further. Dungeons and Zombie Waves are unchanged.',
    ['Campaign', 'Grow from ordinary to superhuman, in three steps you can see.'],
  ],
  [
    'Shots and first spells grow too',
    'Bows, crossbows, muskets and every tier 1 spell now look stronger in the campaign’s second power tier and superhuman in the third, as Firebolt and melee swings already did. Arrows leave a streak and rings in the air, muskets fire like cannons, Water Whip and Stream swell, Rubble Revolver’s stones glow in their cracks, Freeze raises ice out of the ground, Wind Current sends walls of air, Smite calls down a pillar of light, and Simple Heal and Fatigue Sapping shine. Who gets hit, reach and damage are unchanged.',
    ['Visuals', 'Ranged weapons and first spells look stronger as you grow.'],
  ],
  [
    'Four more instruments for the Bard',
    'The Bard now carries six instruments. E or the mouse wheel changes between them. New songs, played for 3 seconds and lasting 30: the protoguitar gives everyone near 15% more damage, spells included; the protosax takes 20% off stamina, mana and ink costs; the trumpet makes shots and spells reach 20% farther and swings 10%, and lets everyone see 2 tiles more. New rhythm: the fife makes everyone near move 20% faster while it is played. Companion bards play the protoguitar before a fight, the lute when someone is below half health, the snare drum in the fight, and the fife while you keep sprinting. The new instruments are silent until they get tunes.',
    ['Classes', 'The Bard gets a fife, a protoguitar, a protosax and a trumpet.'],
  ],
  [
    'A piano for the Bard',
    'With a Bard in the party, build mode in Zombie Waves has a ninth piece: a piano, for 8 wood and 4 iron, one for each Bard. Rotate turns the keys to the other side. Once it is built, a Bard beside the stool presses interact to sit down and play, hands free, until they press it again, walk off or are knocked away. Everyone within 14 tiles attacks, reloads and recovers spells 15% faster and takes 15% less damage. Right click is still the accent. It takes the place of the snare drum or fife, and its protection does not add to the lute. Companion Bards use a piano close by instead of the snare drum. It is silent until it gets a tune.',
    ['Zombie Waves', 'Build a piano for your Bard to play.'],
  ],
  [
    'The great spells look great',
    'In the campaign, every other spell now has power tier looks too, and never looks weaker than its own tier. Flamethrower, Firewall and Big Heal look tier 2 when you learn them and superhuman in the third power tier. Lightning, Healing Prayer and Fireball look superhuman from the start: Lightning calls more bolts out of the sky, a prayer draws a turning seal and ends in a pillar of light, and Fireball is a small sun that bursts into a column of fire. Damage, healing and reach are unchanged, and so are Dungeons and Zombie Waves.',
    ['Visuals', 'Flamethrower, Firewall, Lightning, Fireball and the great heals look their part.'],
  ],
  [
    'A musician on the road',
    'The Bard can now be learned in the campaign. A wandering musician travels with one of the refugee groups between the Dock and the Mountain Village that had no teacher before. The other teachers stay where they were. In new campaigns the musician is one of the people you have to have met before anyone offers an apprenticeship; campaigns already begun don’t need it, but can still find the musician.',
    ['Campaign', 'Someone new travels with the refugees.'],
  ],
  [
    'Menus keep their shape at every size',
    'Zooming the browser out, a large screen or a low window no longer stretches the arches above the menus: they keep their own shape on the main menu, party select, character creation, multiplayer, settings, the keyboard map, the satchel, traders, skills and the end screens, and the wood behind them does too. On windows larger than 1920 by 945 the menus grow evenly, so 75% zoom looks the same as 100%. The window with the knight is back on the main menu, and the arches no longer cover the text above them in the multiplayer lobby.',
    ['Menus', 'Menus keep their shape at every zoom and screen size.'],
  ],
  [
    'Two villages of their own',
    'The dock and the mountain village no longer look alike. Both now stand around a church: the dock is a half circle of streets with its main pier running up to the church door, and the mountain village is a ring of cottages in a bowl of snowy cliffs with one bare street through it. The walk from the gate to the elder is about a third of what it was. The watch stops you at the gate the first time and tells you who to see, the villagers have something to say, and the F key only shows on people you are close enough to talk to. The local map now works in both villages, so you can go straight to the church, a gate or the pier. The map keys have traded places: M is the local map, N is the world map (keys you had changed yourself stay as they are).',
    ['Campaign', 'The dock and mountain villages are new places to walk into, and M and N have swapped.'],
  ],
  [
    'Zombie Waves in three tiers',
    'Zombie Waves now grow like the campaign. The power tiers start at waves 1, 11 and 18: each opens with a smaller crowd of tougher zombies and ends with a huge one you cut down in a hit or two, and from wave 25 that repeats every 7 waves without end. Experience alone makes you stronger: levels no longer stop at 20 here, and each gives damage, health and stamina you can really spend. Attacks and spells look stronger in each tier, and so do your buildings, which gain strength with every level: timber, then timber on stone, then cut stone set with steel. The gamble chest gives weapons of the tier you are in and costs 100, 300 or 600 points. Zombies bite harder as the waves go on. Dungeons are unchanged.',
    ['Zombie Waves', 'Waves rise in tiers, and your experience carries you and your buildings.'],
  ],
  [
    'Zombie Waves maps rebuilt',
    'All six authored Zombie Waves maps are laid out again from the ground up, as plain blockouts: islands and causeways in the Cistern, three tide roads up two terraces in the Tideway, a sunken court inside root corridors in the Sanctum, three ringed tiers in four quadrants on the Mesa, staggered pools and crust shelves in the Springs, and a two-mouthed gorge with ledges and clefts in the Ravine. Zombies now come down named lanes: each round leans on one of them, a Push comes down a single lane and says which, and the gamble chest moves between fixed spots away from your safe ground. The Mesa stays in daylight. Zombies also no longer freeze against trees or rock on their way to something you built behind them.',
    ['Zombie Waves', 'All six battlefields have new layouts, with lanes to hold and ways to escape.'],
  ],
  [
    'Act 1 tidied up',
    'The raids on the dock and mountain villages are orcs now, like the attack that burned them, and about as hard as before. Going back to a village and straight home no longer pays wood and iron each time; the first visit and beating the raid still do. If hearing the second elder finishes act 1, that scene waits until you are home. If you call the church meeting too early, Beatrice names the people who were left behind. Venor and Beatrice offer to teach you in their own words, and the village quests say how many people are ready to join the watch, or where to find some.',
    ['Campaign', 'Orc raids on the villages, and act 1 scenes that fit better.'],
  ],
  [
    'Multiplayer co-op fixes',
    'Hosting no longer crashes the party roster, Quick room code loads Trystero reliably, and guests send attack, jump, interact and ability presses to the host. Copy-paste linking waits for the data channel before hello, the host keeps each party slot’s class and Engineer subclass, Zombie Waves map choice syncs, forts and deployables mirror on guests, and snapshots carry many more zombies at once.',
    ['Multiplayer', 'Co-op linking, combat input and world sync are much more dependable.'],
  ],
  [
    'Boats, a mountain pass and quick travel',
    'The dock and mountain villages no longer ask for the same work. At the dock you mend three burned boats and find people to crew them, and orcs come for the boats once you have been away. At the mountain village rock has closed the road at both ends: hold F to dig it out, with orcs coming when they hear you, and hold the pass when it opens. The world map has buttons for home and both villages (keys 1, 2 and 3): once you have been to a village you can go straight there, also from the other village. The lair stays shut until both villages are safe. Venor tells you once, early on, that the people on the road are worth talking to. Repairs already made in a saved campaign count toward the new work.',
    ['Campaign', 'Each village has its own job, and you can travel straight between them.'],
  ],
  [
    'Where the settlers come from',
    'New settlers are survivors from farms and camps already inside the area nobody can leave, and the first to walk in on their own says so. The lines later settlers have when you talk to them match.',
    ['Campaign', 'Settlers tell you where they came from.'],
  ],
  [
    'Multiplayer made simple',
    'The friends lobby is just Host game or Join game. Room codes and invite links now share one reliable connection path, with a big readable code plus one-click copy for the code and the link. Manual copy-paste linking stays under “Having trouble connecting?” for strict networks. Status and party slots use plain language.',
    ['Multiplayer', 'Host or join with a room code or invite link — no technical setup.'],
  ],
  [
    'Right click a teammate to give orders',
    'The F1 orders wheel is gone. A short right click on a teammate, or on their card at the top left, opens a list of what they can do; holding right click still guards, aims and draws. Everyone can follow you, take point, stay at your side, hold a spot or attack a target you pick, and you choose whom they fight and how close. Each class adds its own: a Cleric heals you until you are whole, prays beside you or restores your stamina, a Barbarian charges, a Ranger marks, Engineers set up and pick up turrets, a Bard plays the song you ask for. Switches decide what they do on their own, such as healing, shooting, building or using potions. Shift and click gives everyone the order. On a phone, hold a finger on a teammate.',
    ['Party', 'Right click a teammate for a list of orders, with something for every class.'],
  ],
  [
    'The demon prince',
    'The lair at the far end of the world map now belongs to the demon prince who burned the villages. He watches while his two demons fight you together: the red one rushes in with quick cuts you can parry, the blue one keeps away, slows you with void bolts and opens pools of void under your feet. When one falls, the other is enraged. Then the prince steps in, with orcs. No guard stops his wide, slow swings, so get out of the ring; stay far away and he steps through the void to you. At a third of his health he draws on the leyline, cracks of void burst out of the ground, which you can also jump, and his orcs run. Killing him, not opening the chest, now wins the campaign.',
    ['Campaign', 'Someone is waiting for you in the lair.'],
  ],
  [
    'The Mage Musketeer, a Ranger subclass',
    'Pick it under Ranger in party setup. Load the musket as usual, then the same keys inscribe runes on it: R explosive, G piercing, X volley. Each takes a moment and appears as a magic circle around the barrel, and one shot spends up to three, in any mix. Explosive balls burst on everyone they hit and throw those around off their feet. Piercing balls go through three more enemies and through zombie armour. A volley fires five weaker balls in a fan that each go through two more. More of the same rune makes it stronger. Crouch to shoot well: one click, a tight cone and little kick. On your feet you have to hold left click, the shot goes much wider and it throws you back, further with every rune. Companions inscribe two or three runes when enemies are far enough away, and an order switches that off.',
    ['Classes', 'A new Ranger subclass that puts runes on its musket.'],
  ],
  [
    'A ragged volley',
    'The Mage Musketeer’s volley rune no longer fires a neat fan at once. Hold left click and the balls pour out one after another, each its own random way, wider when you stand. Let go to stop, and hold again to fire the rest.',
    ['Classes', 'The Mage Musketeer’s volley is wilder.'],
  ],
  [
    'The Islands',
    'A new Zombie Waves map takes the place of Salt-Mirror Cistern: a big island with a boardwalk, huts and docks, four beaches and a palisade island, joined by hanging rope bridges. Zombies walk off a pirate ship and drop out of two airships. Water is shallow along the beaches and deep a few tiles out. Only you can swim there, it takes a lot of stamina, and with none left you drown. The current then carries you to the shallows, where the others can lift you.',
    ['Zombie Waves', 'A new map of islands and rope bridges. Stay out of the deep water.'],
  ],
  [
    'Airships',
    'Three steampunk ships, drawn in the game’s own style from 16 sides: a small airship, a pirate steamship that flies or floats on the water, and a large airship. They stand still, as decoration: the funnels smoke and each ship throws its shadow on the ground below. One that passes in front of you turns see-through. They are ready for maps to use; none has them yet.',
    ['World', 'Something with propellers is being built.'],
  ],
  [
    'A boardwalk at the dock',
    'The dock village’s four piers no longer end in bare sand. A plank boardwalk runs along the water’s edge and joins them all, with planks up the beach to the quay road and a landing at every boathouse. The piers have proper boards too.',
    ['Campaign', 'The dock village has a boardwalk.'],
  ],
  [
    'Bigger islands',
    'The Islands map is half again as large, with longer crossings. Its rope bridges are redrawn with thick ropes, knotted hangers, capped posts and uneven planks, and the steampunk ships now stand off the islands.',
    ['Zombie Waves', 'The island map is bigger and its bridges look better.'],
  ],
  [
    'Quarantine station',
    'The Islands now show what they were: an airship waystation turned quarantine station. Docks with a crane and crates, check gates and registers, a doctor’s post with yellow flags, a rusting mooring mast, barricades, dropped luggage, a cut rope and covered bodies.',
    ['Zombie Waves', 'The island map has a story to look at.'],
  ],
  [
    'The Islands, redrawn',
    'The Islands now look like the burnt village: sand that slopes into the water through foam and shallows, worn plank walks, patched huts with lit windows, and working docks. Each island has something to find your way by: a mooring mast, a lighthouse, a burned camp, a fallen airship, a signal tower. The airships are redrawn to match, with sewn panels, riveted copper and soot.',
    ['Zombie Waves', 'The Islands and the airships have a new look.'],
  ],
  [
    'The Islands make sense',
    'Each of The Islands has its own coastline now, with coves, points and sandbars. The boardwalk shows what it was for: boats unload at the east pier, people queue at the gate, wash and give their names, wait on benches by the huts, and board at the mooring mast, which has been shut off. The sick lie in long tents instead of out in the open, with graves beside the burned camp and beyond the palisade. Every rope bridge now stands on sand or planks at both ends.',
    ['Zombie Waves', 'The Islands have new coastlines and a boardwalk with a purpose.'],
  ],
  [
    'Maps in the workshop',
    'Basalt Tideway, Sunken Root-Sanctum, Astrolabe Mesa, Ashen Springs and Mountain Ravine are off the Zombie Waves list until they get their new look. They are still in Dev Test.',
    ['Zombie Waves', 'Some maps are being reworked.'],
  ],
  [
    'Steadier phone screen',
    'On iPhones the page is told its exact zoom, notices late size changes after a turn or when Safari’s bars come and go, and no longer zooms by accident or shrinks for the keyboard. The mode list fits without scrolling, and slow phones draw a lighter HUD. Zombies near many walls cost a quarter of what they did.',
    ['Interface', 'Phone fixes.'],
  ],
  [
    'Stream lands where you point',
    'The water from Stream now comes down at your cursor instead of always flying its full length, and it reaches 12 tiles instead of 9. It floods a wider patch where it lands and leaves a broader trail. Puddles from water magic fade out smoothly over their last five seconds, with motes of mana rising from them.',
    ['Magic', 'Stream lands where you point, leaves more water, and the puddles fade out smoothly.'],
  ],
  [
    'Sprint button on phones',
    'On touch screens the stick only walks now. A Sprint button turns running on and off, and it turns itself off when stamina runs out.',
    ['Interface', 'Phone controls improved.'],
  ],
  [
    'The Mage Musketeer on phones',
    'On a phone each rune now has its own button, with its colour, how many are on the barrel and how far the one being inscribed is. The three places on the barrel show under your character, with whether your shot will be steady. Crouch stays on until you tap it again, so you can crouch and shoot with one thumb. Every musket has a Bayonet button, and the reload steps show their names.',
    ['Phones', 'The Mage Musketeer has proper buttons on a phone.'],
  ],
  [
    'Slower runes',
    'Each rune of the Mage Musketeer now takes 5 seconds to inscribe instead of 1.3 (4 while crouched), so a full barrel has to be prepared before the fight. Companions inscribe fewer runes while enemies are around, so they still fire.',
    ['Classes', 'Mage Musketeer runes take longer to inscribe.'],
  ],
  [
    'Credits page',
    'The main menu has a Credits page for everything made by someone else: the sound recordings, the title font, and the code that reads 3D models and connects players online, each with its source and license. The menu pictures and class emblems are now marked as AI made in AI detection.',
    ['Main menu', 'A Credits page.'],
  ],
  [
    'New musket, falling tree and menu click',
    'The musket shot, the falling tree and the menu click are new, mixed from free recordings with a known source. The musket has four versions and the falling tree three.',
    ['Sound', 'A few familiar sounds have changed.'],
  ],
  [
    'Turning the phone',
    'On phones the game now shrinks itself to the screen instead of using the browser’s zoom, so the buttons and panels stay in place when the phone is turned back and forth.',
    ['Interface', 'Phone fixes.'],
  ],
  [
    'Wading in',
    'Walking off a beach now takes you into the water a little at a time: ankles, then knees, then wading depth two tiles out. Narrow streams only come partway up.',
    ['World', 'Water has a shallow edge.'],
  ],
  [
    'Ropes that hold',
    'The rope bridges of The Islands can no longer be walked off the side of (a jump still clears the rope), and benches, carts, desks, rails and the other big pieces there now block the way. Bridge posts that sometimes went missing are always drawn.',
    ['World', 'Ropes and furniture are solid.'],
  ],
  [
    'Bigger damage numbers',
    'Damage numbers slam in and have a style for every size: plain at one and two digits, gold and then glowing at three and four, burning red at five and six. They grow with how much of the enemy’s health the hit took and with every hit in a row, and from the third hit on they count your chain. A swing into a crowd adds up to one big number. Your own hits are larger than your companions’.',
    ['Combat', 'Damage numbers react to big hits and to hits in a row.'],
  ],
  [
    'Clearer view behind damage numbers',
    'Damage numbers now stand above the enemy’s head, or above the whole group on a swing into a crowd. They land at full size, then quickly shrink and fade, and any that would still cover an enemy are see-through. They are a little smaller on phones.',
    ['Combat', 'Damage numbers no longer cover enemies.'],
  ],
  ['Two editions', 'The game is now built from set releases.', ['Releases', 'The game now has set releases.']],
  [
    'Themes',
    'Settings > Theme changes the look of the menus, panels, bars and titles: Mahogany (the look so far), Gothic, Brass and steam, Runestone and Embers. Each has its own frames, walls, window and lettering, on computers and phones.',
    ['Interface', 'Pick the look of the menus and bars in Settings.'],
  ],
  [
    'Barebones theme',
    'Settings > Theme has a sixth choice, Barebones: flat panels, plain type and thin bars, with no ornaments, wall art or window. Everything on the screen stays where it was.',
    ['Interface', 'A plain look for the menus and bars.'],
  ],
  [
    'A live fight on the main menu',
    'Four companions fight zombies on The Islands in the window of the main menu, in every theme that has one. Settings > Theme can also put the fight behind the whole menu, or go back to the still picture. It makes no sound and stops as soon as you leave the main menu. With reduced motion turned on in your system, the picture stays still.',
    ['Menus', 'The main menu shows live combat. Settings has the choices.'],
  ],
  [
    'Steady companions',
    'Companions no longer flick left and right between two enemies that are equally close, or while dodging a bomber: they stay on one target until another is clearly the bigger threat, finish a sidestep once begun, and turn at a natural speed.',
    ['Party', 'Companions hold their eyes on one enemy at a time.'],
  ],
  [
    'Melee falloff',
    'A melee swing loses half its damage with each enemy it goes through: full on the one you aim at, then a half, a quarter and an eighth, down to a tenth.',
    ['Combat', 'Melee hits crowds less hard.'],
  ],
  [
    'Eight spells on the wheel',
    'The spell wheel now holds eight spells of your choice, one step from the key to the spell, instead of kinds of magic with spells behind them. The centre of the wheel (or Spell list in the pack) opens a list of all spells by category: click or drag one onto a place on the wheel, right click a place to clear it. Newly learned spells take a free place by themselves.',
    ['Magic', 'Choose the eight spells on your wheel from one list.'],
  ],
  [
    'Home and public side by side',
    'The main menu can list the updates since the last release, numbered.',
    ['Menus', 'Menu improvements.'],
  ],
  [
    'A death for every weapon and spell',
    'Enemies now die by what killed them: five animations for each of ten kinds of magic (fire, explosions, water, ice, wind, lightning, earth, holy, dark and arcane) and each of thirteen kinds of weapon, from swords and axes to muskets, torches and spikes. The same one never plays twice in a row, and anyone frozen solid shatters whatever hits them.',
    ['Combat', 'Enemies fall in many new ways, depending on what hit them.'],
  ],
  [
    'Zombies find the way round',
    'On The Islands, zombies from the pirate ship could walk up behind the barricade on the shore, or against a rope of a hanging bridge, and stay there for good. They now turn and go round. Nobody can stand inside a rail or barricade on the walks any more, either.',
    ['Zombie waves', 'Zombies on The Islands no longer get held up on the shore and the bridges.'],
  ],
  [
    'Zombies jump from the airships',
    'On The Islands the airships now hang over the beaches where their zombies land. The dead climb over the rail at six places on each ship, walk out along a plank, and drop in one of eight ways: flailing, diving, somersaulting, flat on their face, rolled into a ball, stiff as a board, backwards or cartwheeling, each with its own landing. A shadow shows where each one comes down. A second small airship now brings those that attack the palisade island.',
    ['Zombie Waves', 'You can see zombies leave the airships and drop.'],
  ],
  [
    'F3 names the graphics card',
    'The performance panel (F3) says which graphics card the browser draws with, or that it is not using one, which is the usual reason for a low frame rate on a good computer.',
    ['Performance', 'The F3 panel shows whether the graphics card is in use.'],
  ],
  [
    'Faster without a graphics card',
    'On computers without a graphics card the game draws faster: the plank walks of The Islands are laid down with the ground instead of plank by plank, and the soft light is enlarged in a cheaper way. It looks the same.',
    ['Performance', 'The game runs faster on computers without a graphics card.'],
  ],
  [
    'Party setup on one screen',
    'Setting up a party no longer scrolls: the members stand in a row at the top, a click on one shows them in the arch with every class beside them and their class details or appearance on the right, and Start is always in view. Companions are added and removed one at a time, and character creation for the Campaign has the same layout. In play each party member is one slim row of bars; point at a row for the numbers. Anyone who is down stays on the list with the seconds left to lift them.',
    ['Menus', 'Setting up a party and keeping an eye on it are simpler.'],
  ],
  [
    'Less work for the graphics chip',
    'Every map takes less drawing work per frame, which helps most on laptops with built-in graphics. The floor in full light is copied in strips from ready-made pictures, and raised ground, bridges, weapons, legs, hands and faces are stamped from pictures instead of being outlined anew every frame. Zombies also decide faster whether a wall stands between them and you. It looks the same.',
    ['Performance', 'The game runs smoother on laptops with built-in graphics.'],
  ],
  [
    'Crowd physics at a distance',
    'In Zombie Waves, zombies far from the party still march at the same pace as before, but they push each other apart less often and only check nearby fort tiles when deciding if a wall blocks the way. Fog of war waits until you move, build, or light a fire.',
    ['Performance', 'Big hordes cost less when most zombies are still far away.'],
  ],
  [
    'A simpler Mage Musketeer screen',
    'Reloading, runes and the volley now share one small strip under the Mage Musketeer instead of rows of tiles. The reload is five marks with the next key, the runes are three circles that fill up, and a volley counts down in dots. A red edge means you are standing and will shoot wide. Messages only appear when there is something to do. On a phone the rune buttons go away once the barrel is full.',
    ['Interface', 'The Mage Musketeer shows everything in one small strip.'],
  ],
  [
    'See the map before the waves',
    "The Zombie Waves setup shows a picture of the map you will play. Click it to choose between the procedural field and The Islands, each with a large picture. The procedural field has a seed: ask for a new random map until you like one, or type a seed to get the same map again. The end screen says which seed you played. In every setup a × on a companion's tile takes them out of the party. In multiplayer, guests now get the same procedural map as the host.",
    ['Zombie Waves', 'See and choose your map before you start.'],
  ],
  [
    'Enemy health bars',
    'Once an enemy has taken damage, a short red health bar appears at its feet showing what is left; untouched foes show nothing, and the bar vanishes when they die. Zombies and every other enemy use the same bar, and fog of war still hides enemies you cannot see.',
    ['Combat', 'Hurt enemies show how much health they have left.'],
  ],
  [
    'Wave skip carries zombies forward',
    "In Zombie Waves, N during a round jumps straight into the next wave without a break between them. Zombies still alive and any not yet spawned are carried forward into that wave with the same health and mix they would have had; they still pay kill points and experience as the wave they came from, but they do not count toward the new wave's size or progress. End-of-wave wood, iron and best-wave credit still use only the wave you skipped. N during the break still starts the next round early, and holding N through a break does not affect the wave that just began. Touch uses the same behavior.",
    ['Zombie Waves', 'Skipping a wave pushes its leftovers into the next one.'],
  ],
  [
    'The Mage Musketeer strip moved',
    "The strip with the Mage Musketeer's reload, runes and volley now sits just above the health bar, instead of under the character.",
    ['Interface', 'The Mage Musketeer strip sits above the health bar.'],
  ],
  [
    'Buy the party back',
    'In Zombie Waves, when everyone has fallen you can spend points to revive the whole party on the same wave, including members who bled out. The first buy costs 300 points and each one in a run costs twice as much as the last; the price resets on a new run. Say yes only if you have enough points, or end the run as before. Everyone comes back at the same health as a normal revive.',
    ['Zombie Waves', 'Spend points to revive the whole party on the same wave.'],
  ],
  [
    'Experience bar on the belt',
    'Your experience now has a bright gold bar on the hotbar, in the gap under the health row (never on the row border or weapon trim), always thinner than the health bar in every theme, with an XP label beside the bar. Party cards use the same gold track.',
    ['Interface', 'Experience is easier to see on the hotbar.'],
  ],
  [
    'Five tiers of clothing for every class and subclass',
    'Every class and subclass (8 base classes plus Bowman, Nun, Musketeer, Mage Musketeer, Carpenter and Glyph Engineer) now has five tiers of clothing at tiers 1, 3, 5, 7 and 9 — 70 outfits in all — with matching satchel icons, tooltips and stat bonuses (armor plus stamina, stamina regen, mana regen, mana cost reduction or move speed). Higher tiers add trim, straps, pauldrons, stoles, wimple bibs, bandoliers, double sashes, gilded borders, standing collars, boot greaves and split capes. All classes and subclasses start in their own Tier 1 outfit outside the campaign; chests, traders and the Zombie Waves gamble chest roll clothing for each class/subclass (upgrading companions automatically), and equipping another outfit changes your appearance to match.',
    ['Gear', 'Five tiers of clothing per class and subclass with distinct looks and stats.'],
  ],
  [
    'Crossbow aim and manual span',
    'Crossbows aim like muskets: hold right-click to tighten the shot (left-click still hip-fires when loaded), and crouching steadies aim faster. After a shot, press R for a top-down crossbow and quiver: pull straight down on the string with weighted resistance until it latches (faster when crouched, with attack speed, or on the Knight level-5 spike), then pick a bolt from the quiver and push it into the rail. Interrupting before the latch snaps the string back; after it latches you only load the bolt next time. Companions still reload on their own; touch uses Span / Seat bolt and drag on Shoot.',
    ['Combat', 'Crossbows aim with right-click and reload in two hands-on steps at a crossbow and quiver.'],
  ],
  [
    'Lifting the fallen works in a fight',
    'Holding F over a downed party member now gets them up even while zombies are hitting you: each blow used to undo the work, now it only slows it. The tag over them counts REVIVING up with a bigger bar, you kneel while you hold, and nobody is told to revive themselves. Party members now fall for real: knocked off their feet with the weapon flying from their hand, then breathing, coughing and trying to get up while the clock runs, propped up as you lift them, and a last breath if nobody comes. The last one standing goes to their knees and falls before the end screen shows.',
    ['Combat', 'Reviving is reliable under attack, and downed characters are animated.'],
  ],
  [
    'Companions on their feet',
    'Companions ease into and out of a walk, wait at the edge of a blast instead of stepping back into it, and turn to their other side only when they clearly mean to.',
    ['Party', 'Your companions move more smoothly.'],
  ],
  [
    'Firebolt bursts on impact',
    'Firebolt now bursts into flame where it lands, on an enemy, a wall or the ground, with sparks, a puff of smoke and a small scorch mark.',
    ['Magic', 'An early spell now has an impact effect.'],
  ],
  [
    'Party rows flash red',
    "A party member's row at the top left flashes red when they lose health, on desktop and phone, and their Down row flashes for the blow that put them there.",
    ['Interface', 'Easier to notice when your side is taking hits.'],
  ],
  [
    'Buy back the fallen',
    'In Zombie Waves, points now bring back a dead party member while the run is still going: walk to the supply post and buy Revive (tile 6, shown while somebody is dead). The first one costs 300 points and each later one in a run costs twice as much. They stand up beside you at a quarter health. Points no longer rescue a lost party: when everyone has fallen, the run ends.',
    ['Zombie Waves', 'Spend points to bring back a fallen companion.'],
  ],
  [
    'Smoother on built-in graphics, quicker to load',
    'With a graphics chip, small pictures are gathered on shared sheets before they are drawn, which is less work for it. The game is also sent in a more compact form, so there is less to download. It looks the same.',
    ['Performance', 'The game runs smoother and loads a little faster.'],
  ],
  [
    'Crossbow drawstring reload',
    'Crossbows still aim like muskets on right-click, with crouching for a faster settle. After a shot, press R for a centered top-down crossbow panel: pull straight down on the string with weighted resistance until it latches and you are loaded in one step (faster when crouched, with attack speed, or on the Knight level-5 spike). Interrupting before the latch snaps the string back to empty. Companions still reload on their own; touch uses Span and drag on Shoot while you span.',
    ['Combat', 'Crossbows reload with one weighted drawstring pull after a shot.'],
  ],
  [
    'No more phantom bridges',
    'After a run on The Islands, the next map kept its rope bridge posts and ropes: they showed up in the middle of the field and blocked the way. A new map now starts clean.',
    ['Fix', 'Bridge posts and ropes no longer follow you onto other maps.'],
  ],
  [
    'Zombie Waves kills give double XP',
    'In Zombie Waves every kill now gives twice the XP, with every weapon and spell, in the warmup rounds too. Clearing a round is worth about two levels for each party member instead of one.',
    ['Zombie Waves', 'Kills give more experience.'],
  ],
  [
    'Zombie rounds breathe',
    'Zombie Waves: half as many zombies stand on the map at once (250, and 160 in the warmup rounds) with the same number in each round, runners arrive evenly spaced, and clearing each of the three warmup rounds tops anyone who took part up to level 3, 4 and then 5.',
    ['Zombie mode', 'Rounds are paced differently and early progress is faster.'],
  ],
  [
    'Torches and mage light',
    'Press L to light up, you and your companions together. Mages call a ball of light that follows them: fire if fire is their main element, white otherwise. Everyone else carries a torch, and two-handed weapons stow it. The skill tree moved to U.',
    ['Lighting', 'A new way to see in the dark, and one key has moved.'],
  ],
  [
    'Multiplayer session chat',
    'While you are connected for co-op (friends lobby or in a Zombie Waves / Dungeons run), press Enter or tap Chat to send short plain-text messages to everyone in the session. Each line shows who sent it. Messages are length-limited and rate-limited; Escape closes chat without leaving keys stuck, and typing does not move or attack.',
    ['Multiplayer', 'Text chat with friends in the same online session.'],
  ],
  [
    'Waves pay XP',
    'Zombie Waves: from wave 4, clearing a wave gives everyone who took part a sum of XP, a quarter of a level, on top of kills.',
    ['Zombie mode', 'Finishing a round now rewards a little experience.'],
  ],
  [
    'Guest co-op control',
    'Joining players’ movement, camera and combat input now stay on the party slot the host assigned (or you picked in the lobby before start). Guests no longer inherit the host’s character when snapshots arrive or when using single-player character switch; changing party member in the friends lobby sends a pick request to the host.',
    ['Multiplayer', 'Joining a friend’s game controls the right character.'],
  ],
  [
    'Dialogue writing page',
    "A new page, reached from the editor, lists every line in the game to read, search and rewrite, with each scene's past versions. Rewrites are saved in the browser and downloaded as one file.",
    ['Tools', 'Added a new tool for working on the words.'],
  ],
  [
    'Open public lobbies',
    'The Multiplayer screen lists currently open Public games (host name, mode, player count) so you can join with one click. Hosts toggle Public or Private: private rooms still work with a code or invite link, they just stay off the list. A listing drops when the host closes, starts the run, fills the party, or switches to Private.',
    ['Multiplayer', 'Open public games show up in the friends list; you can keep a room off that list.'],
  ],
  [
    'Editing tools on phones',
    'The main menu on a phone or tablet now shows Open editor and Character creator, and the dialogue page fits above the browser bars without zooming in on its search box.',
    ['Tools', 'The design tools can be reached from a phone.'],
  ],
  [
    'A new opening with Venor',
    'The opening scene is rewritten in the designer’s words: Venor says no, the player bets 50 silver pieces on a change of mind, and Venor gives in to the scouting job at the mage tower.',
    ['Story', 'A conversation has been rewritten.'],
  ],
  [
    'Venor when you are seen',
    'The alarm when the player is spotted going for a weapon, including on the first venture, and the scolding on the way back are rewritten in the designer’s words: Venor swears, calls the player back to him, and later offers to see to their skills.',
    ['Story', 'Some conversations have been rewritten.'],
  ],
  [
    'Venor in the burned village',
    'The first sight of the burned village, when the player got through the first venture unseen, is rewritten in the designer’s words, ending with the church as the likely refuge.',
    ['Story', 'A conversation has been rewritten.'],
  ],
  [
    'Multiplayer chat layout',
    'Session chat no longer covers the bottom-left controls hint on PC or touch sticks and action buttons on phones. The log wraps long lines, sits in a cleared corner chosen against the HUD, and only the compose field takes clicks; keyboard players still open chat with Enter, while touch keeps a top-corner Chat button.',
    ['Multiplayer', 'Friends chat stays out of the way of play.'],
  ],
  [
    'Dialogue page play notes',
    'The dialogue writing page marks the scenes new games never show and says when conditional scenes play.',
    ['Tools', 'Improved a tool for working on the words.'],
  ],
  [
    'Campaign prompts, Beatrice and the dialogue page',
    'Choice prompts in campaign (such as leaving a map tile) now draw cleanly instead of staying invisible; Beatrice’s mana lesson is now a numbered choice (1. Talk, 2. Ask for mana teaching) when speaking to her rather than a church-wide prompt; and the dialogue writing page now reads code lines on the deployed site and clears or flags outdated browser drafts.',
    ['Campaign', 'Fixed missing interaction prompts and refined a village conversation.'],
  ],
  [
    'Cutscenes',
    'Campaign story beats can play as in-engine cutscenes on the real map: letterbox, portrait dialogue, Esc to skip (everyone in co-op must skip). Venor agreeing at village start is the first scene. Watched scenes replay from the Scenes entry on the home menu. Agents draft placeholder JSON under data/cutscenes/ and preview with node tools/cutscene-preview.js; the editor Cutscenes tab polishes blocking.',
    ['Story', 'Some story moments now play as short scenes on the map.'],
  ],
  [
    'Venor’s lines tidied up',
    'Venor’s new scenes have clearer wording and fewer typos: the alarm now tells the player to grab a sword or not, then get to him.',
    ['Story', 'Some conversations have been tidied up.'],
  ],
  [
    'Burned village after being seen',
    'Updated the burned-village return scene when spotted on the first venture to match the designer’s rewrite of the unseen scene while keeping the player’s guilt about being seen.',
    ['Story', 'A conversation has been updated.'],
  ],
  [
    'Voices on the trail',
    'Solo venture remarks and exchanges with Venor now vary with the job and who is there. Villagers and companions have new reactions to familiar sounds.',
    ['Campaign', 'New dialogue on the road and at home.'],
  ],
  [
    'Co-op control and chat',
    'In online co-op, joining players animate correctly again on every screen, each person’s camera stays on their own character (including after cutscenes), two friends can’t claim the same party slot, and session chat stays off the playfield: Enter or T opens it on a computer with no Chat button, and on a phone a Chat button with an unread badge sits under the party list.',
    ['Multiplayer', 'Online co-op handles characters and friends chat more reliably.'],
  ],
  [
    'Chat stays put until a session',
    'The Chat button and the typing box no longer show on the main menu or in solo play. In a co-op session the log, the box you type in, and Send stay fully on screen; long lines wrap without being cut in half. On a computer there is still no Chat button (Enter opens chat). On a phone the Chat button sits beside the messages instead of on top of them.',
    [
      'Multiplayer',
      'Friends chat stays hidden until you play with others, and the box you type in is fully on screen.',
    ],
  ],
  [
    'Chat has its own lobby place',
    'In a co-op lobby, chat sits in its own column beside the Host and Party cards (or under them on a narrow screen) so it never covers Play with friends, the header, or the card arches. In a session on a phone it hugs the left edge under the party list, clear of the character, the stick and the stage banner; a new message shows briefly then fades, and the Chat button stays when the log is gone.',
    ['Multiplayer', 'Friends chat no longer sits on top of the lobby or the party list.'],
  ],
  [
    'Phone chat you can read',
    'On a phone in a session, a new message shows the sender and the start of the line, with an ellipsis if it is long — never the tail or a half-cut line. With chat open the typing box is wide enough for about twenty characters (Send moves to its own row if needed) and the log shows whole lines only.',
    ['Multiplayer', 'Friends chat on a phone now shows who spoke and leaves room to type.'],
  ],
  [
    'Knight Warden skills',
    'The Galvanian Knight skill tree is now three paths — Duelist, Warden and Vanguard — with fewer percentage nodes. The Warden path adds Cover (allies behind your block take less damage), Arrow Parry (timed blocks return enemy shots) and Last Stand (one automatic survive per wave, dungeon floor or three minutes). Older saves refund spent Knight skill points once when they load. Vanguard and Duelist nodes are visible but locked until their updates land.',
    ['Classes', 'The Knight skill tree has new defensive paths and refunds old saves.'],
  ],
  [
    'Knight Vanguard skills',
    'The Vanguard path on the Galvanian Knight tree adds Sweeping ender (combo finishers strike in a full circle), Parry shock (parries stagger nearby foes) and Wheel strike on V (a stamina-fueled spin that hits all around you). Duelist nodes stay locked until their update.',
    ['Classes', 'The Knight can learn area-combat skills on a new Vanguard path.'],
  ],
  [
    'Knight riposte',
    'After a parry or block stagger, Knights see a brief RIPOSTE WINDOW tag, then a short two-handed hilt counter-thrust that deals 50% more damage and throws zombies back harder, with its own Riposte! callout and sound. Other classes keep the existing riposte timing; co-op syncs the cue and counter animation from the host.',
    ['Combat', 'Knights get a clearer riposte counter after a successful block or parry.'],
  ],
  [
    'Knight Execution',
    'The Galvanian Knight can finish stunned enemies below 30% health with a separate rebindable key (; by default) and an on-screen prompt over the target. A short two-handed sword finisher kills ordinary foes and restores 35% of max stamina; heavies, trolls, brutes, elites and bosses take a heavy hit instead. Works in co-op (the host decides) and ends cleanly if the target dies mid-animation. Tunable in data under sword.knightExecution; not the Executioner perk.',
    ['Combat', 'Knights can deliver a finisher on helpless foes.'],
  ],
  [
    'Skills screen on U again',
    'Pressing U opens class perks on the Class tab again. The Galvanian Knight path tree moved to the Paths tab; Dungeons and Zombie Waves spell dots stay on Tree (still pop up after a level-up). Close works with U, Escape, the Close button, or a click outside.',
    ['Interface', 'The skills menu opens and closes normally from U again.'],
  ],
  [
    'Safer melee combos',
    'Combo steps now stop near the end of your weapon’s reach instead of up against the enemy. A melee hit on a light enemy during its wind-up makes it flinch and lose that attack, then it cannot flinch again for a couple of seconds. Heavies, trolls, brutes, elites and bosses never flinch, and a flinch opens no Riposte or Execution.',
    ['Combat', 'Close fighting is less risky.'],
  ],
  [
    'Knight Duelist skills',
    'The Duelist path unlocks Riposte (upgraded counter after a block stagger), Execution (a finisher on low stunned foes), Dual Wield on V (+35% attack speed while toggled) and Sword Flurry as the capstone (a 2s burst of quick thrusts; parries extend the burst). Riposte and Execution require their tree nodes — they no longer apply to every Knight by default.',
    ['Classes', 'The Knight Duelist path adds Riposte, Execution, Dual Wield and Sword Flurry from the skill tree.'],
  ],
  [
    'Perks and skill tree',
    'The levels screen (U) is split into Class perks, General perks and Skill tree, each with a short description. Class perks are unique traits per class; General perks hold plain stat upgrades for everyone; the skill tree is only abilities and button behaviour. Every class has new trait lines in data (Knights get cheaper blocks, wider parries and longer Follow-through). Older saves refund spent class-stat and dot-tree stat ranks once.',
    ['Classes', 'Class, general and skill-tree sections are separate on the levels screen.'],
  ],
  [
    'Cleaner play HUD',
    'During play on a keyboard and mouse, the long controls cheat sheet and the companion orders reminder are gone from the bottom edge. Your weapon, class prompts and the facing readout stay; every binding is still listed under Settings > Controls.',
    ['Interface', 'The bottom of the screen no longer lists every control while you play.'],
  ],
  [
    'Main menu music',
    'The main menu now plays its own track, “Main Menu!!”, composed by CrosSHaru in BandLab. It starts with your first click or key press, fades in the first time, loops, and follows the Music volume slider. Credits names it.',
    ['Sound', 'The main menu has music.'],
  ],
  [
    'Teto and Miku hairstyles',
    'Added two new female hairstyles: Teto drills (f_teto, layered corkscrew twin-drills with wispy parted bangs) and Miku twin-tails (f_miku, extra-long split-tip twin-tails with dark square cuffs and magenta trim, straight slotted bangs, and long side locks). Extended drawHairParts to support per-part fill/shade colors and a wider cel-shadow plane.',
    ['Character creator', 'Added two new hairstyles.'],
  ],
  [
    'Menu music no longer muffles',
    'Musket shots in the silent fight on the main menu were muffling the menu music for a moment each time. They no longer do; musket shots in your own games still muffle as before.',
    ['Sound', 'The main menu music stays clear.'],
  ],
  [
    'Longer, slimmer knight swords',
    'Every knight sword, iron sword to mythril zweihander, has 20% more reach and a longer, thinner blade.',
    ['Combat', 'Some blades are longer, slimmer and reach farther.'],
  ],
  [
    'Companion target priority',
    'The companion orders list has a new Target setting under Fighting: Biggest threat (how they always chose), Closest, Highest HP or Lowest HP. Shift + click sets everyone, and the choice is saved. Venor starts on Highest HP.',
    ['Companions', 'You can choose which enemy each companion goes for first.'],
  ],
  [
    'Main menu window on load',
    'The home screen no longer flashes the old still picture inside the gothic window before the live menu fight draws; you see a dark plate until the real Islands scene fades in, and the still window art for reduced-motion and “off” modes is regenerated from the current game (run npm run theme-art).',
    ['Interface', 'The main menu window loads more cleanly.'],
  ],
  [
    'Load button before the menu',
    'The game opens on a screen with one Load button in the middle. Pressing it starts the sound, so the main menu appears with its music already playing and fading in. Links straight into a game skip it.',
    ['Main menu', 'A Load button comes before the main menu.'],
  ],
  [
    'Levels screen layout',
    'Pressing U opens a clearer Levels screen with three tabs — Class perks, General perks, and Skill tree — each with a short description and how many points you can spend there. Every perk and path node shows its name, effect, rank, and whether it is locked, available, or maxed; buying asks you to confirm before spending a point. Knight paths are labelled Warden, Vanguard, and Duelist in three columns; spell trees use the same chrome in Dungeons and Zombie Waves. Arrow keys and Tab move around; Esc closes.',
    ['Interface', 'The levels screen is easier to read and navigate.'],
  ],
  [
    'Cutscene editor preview',
    'The Cutscenes tab’s Preview scene button plays unsaved timeline edits on the home village in a full-screen letterboxed player (no play HUD). Esc or Close returns to the editor; in-game cutscenes also hide the HUD. The headless cutscene-preview tool captures real frames again.',
    ['Tools', 'Cutscene previews in the editor now match in-game gameplay.'],
  ],
  [
    'Recorded rain ambience',
    'Replaced the procedural weather_rain loop with a soft, filtered 18-second padded MP3 loop cut, equal-power crossfaded, and loudness-matched (-22 dBFS RMS) from the CC0 field recording "Soft rain" by barkenov on Freesound (640655). Removed tools/gen-weather-rain.js and credited the source in data/origins.json.',
    ['Sound', 'Improved rain ambience audio.'],
  ],
  [
    'Attack tickets',
    'Melee enemies now take turns, as in Doom. Each party member has three attack tickets, and an enemy needs one to come in and swing; brutes, trolls, bears and other big ones use two. The rest circle just outside and step in as tickets come free. Zombies have their own count, six at a time in the first wave and up to twelve by wave 20, while the others hang back a step so you can see who is coming. Enemies in front of you go before those behind. Blocking, stunning, flinching or killing an attacker frees its ticket, and the next one hurries in. One enemy alone fights as before, bosses and demons never wait, and archers, mages, bombers and blows at buildings need no ticket.',
    ['Combat', 'Enemies in a crowd take turns attacking instead of all swinging at once.'],
  ],
  [
    'Phone health and hotbar back',
    'On phones, and anywhere the render scale was lowered, health, stamina, mana and the hotbar were missing: the cutscene preview’s “Scene finished · Esc to close” card showed during normal play and wiped the rest of the screen text. The card now shows only in the editor’s preview, and dialogue in cutscenes is no longer wiped either.',
    ['Interface', 'The bottom bars show again on phones.'],
  ],
  [
    'Leave the Spell tree again',
    'On the levels screen, the Class paths and Spell tree buttons above the dot tree were drawn lower than the spot that answered a tap or click, so a Galvanian Knight who opened the empty Spell tree could not get back to their paths.',
    ['Interface', 'The buttons that switch between skill trees answer where they are drawn.'],
  ],
  [
    'Companions jump barricades',
    'Zombie Waves: party members no longer get stuck on the low one-tile barricades. They jump over them, and their paths now cross them instead of going the long way round. Walls and gates work as before, and zombies still have to break through.',
    ['Over the barricade', 'Your party can now hop the low barricades.'],
  ],
  [
    'Procedural wave biomes',
    'Seeded fields mix two compatible biomes, rarely three. Mountains turn in any direction, with a walkable river crossing and woodland only where the climate supports it.',
    ['Zombie Waves', 'Procedural battlefields have more varied landscapes.'],
  ],
  [
    'Main menu window mask',
    'The live fight in the main menu window is masked to the glass opening on `.menu-live-scene` and the loading plate; the still `*-window.webp` picture never shows while the fight is live, and an iron-only live overlay (`*-frame-overlay.webp`, derived from each theme’s `*-frame.webp` with baked still scenery stripped) draws on top with plain wood outside the arch; glass masks are cut from the same frame so the scene meets the iron. `#c` stays hidden in window mode. Regenerate with `node tools/theme-art.js`.',
    ['Interface', 'The menu window fight stays inside the arch.'],
  ],
  [
    'Gathering on The Islands',
    'Counted wave clears wash driftwood ashore. Chop the piles for wood, or hold interact at the active wreck for iron and a little wood.',
    ['Zombie Waves', 'Gather supplies along the shore.'],
  ],
  [
    'Last zombies highlighted',
    'In Zombie Waves, once every zombie in a wave has arrived and only the last tenth remain (three left in a wave of twenty-five), each survivor gets a bright outline you can see through trees and walls, plus a small arrow on the screen edge when they are off-screen. Skipped waves still track their own leftovers. Co-op shows the same markers from the host counts.',
    ['Zombie Waves', 'The last few zombies in a wave are easier to spot.'],
  ],
  [
    'Projectile collision',
    'Projectiles now use a small world collision radius separate from enemy hit radius, pass over low props (fences, boulders, stumps, bushes, crates, water), collide with tree trunks and tall prop bases instead of full sprites, spawn safely outside walls, slip past near-miss corners, and sweep continuously so fast shots never skip obstacles or hit enemies behind walls. Added F4 debug view and co-op projectile stop syncing.',
    ['Ranged combat', 'Arrows, bullets, and spells glide past low cover and edges instead of snagging unexpectedly.'],
  ],
  [
    'Main menu music always resumes',
    'Ensured music_menu always starts and resumes whenever returning to the main menu, on tab refocus, or after a blocked play attempt by tracking wanted music, adding _ensureMusicPlaying() recovery in js/sound.js, guarding musicSlot() on visible menu state, and starting music_menu synchronously in showMenu() and the Load gate.',
    ['Sound', 'Main menu music reliably resumes when returning to the menu.'],
  ],
  [
    'Clean edge on the menu window',
    'The window on the main menu no longer shows slivers while the live fight plays: no leftover picture outside the Mahogany iron or thread beside its left post, and no gaps through the Brass and Runestone frames or the gems.',
    ['Menus', 'A window on the main menu has cleaner edges.'],
  ],
  [
    'Skip wave safeguards',
    'In Zombie Waves, N only works when the HUD allows it: during the break, or mid-fight once every zombie for this wave has arrived and at most three are still up (including carry). Hold N to confirm; the bar shows your hold and, in co-op, how many players agree. One skip at a time until the next wave has fully spawned. Skipping never counts as clearing: no wave XP, unlocks, best-wave bump, Last Stand recharge, or Island shipwreck payout credit for that wave. Wood, iron, heal, driftwood and salvage still pay once every zombie from that wave is dead. Boss waves (stretch ends) cannot be skipped, nor can you skip into a boss while zombies remain. Disabled while someone is down or dead, at the supply post, or in dialogue or a cutscene.',
    ['Zombie Waves', 'Skip wave is gated, hold-to-confirm, and never counts as a clear.'],
  ],
  [
    'Ranger shortbow paths',
    'The Ranger skill tree mirrors the Knight: three columns on the Levels screen — Deadeye, Warden and Volley — for the starter shortbow only (not muskets or upgraded bows). Deadeye adds Steady Draw, Weak Point, Pierce and Heartseeker [Q]. Warden adds Quickstep, Pinning Shot, Kick Off [Y] and Untouchable. Volley adds Split Shot, Ricochet, Fire Arrows and Arrow Rain [E], replacing Mark Target when learned. Tunings live in rangerSkills; level-5 Quick Nock for all bows is unchanged.',
    ['Classes', 'Rangers can learn shortbow combat paths from the skill tree.'],
  ],
  [
    'Class perk trait rework',
    'Every class now has three or four unique class traits that change how you play — not plain stat boards. Knight unchanged; Rangers get kiting traits separate from the shortbow path tree. Barbarian Rage and charge, Mage burn chains, Cleric triage heals, Dark Priest void tricks, Engineer fort play, Bard performance tricks. Old plain-stat class lines moved to General perks; spent points on removed traits refund once on load (perkSplitMig 3 for Ranger).',
    ['Progression', 'Class perks are distinct playstyles; boring stat bumps live under General perks.'],
  ],
  [
    'Last zombie markers fixed at night',
    'The last tenth of a Zombie Waves horde now shows as a flat red silhouette (with matching edge arrows when off-screen) drawn after the night tint, without glow or canvas shadows, so dusk and soft lighting no longer stutter, gray out the screen or scramble draw order.',
    ['Zombie Waves', 'Last zombies stay visible at night without warping the picture.'],
  ],
  [
    'New Levels screen',
    'The Levels screen is redrawn. Class perks and general perks are one Perks page, class perks first, as clean rows with an icon and rank dots, explained in one panel; mana perks no longer show for classes that cast nothing. Paths shows three coloured columns with every skill on its own row, its unlock level and its links: Vanguard, Warden and Duelist for the Knight (Dual Wield branches off Riposte), Deadeye, Warden and Volley for the Ranger. Mages and Clerics have their spells on the same page. Path points come at levels 3, 5, 8, 10, 13, 15, 18 and 20 and a perk point at every other level, 19 in all. Outside the campaign spells cost their own spell points, enough for about two thirds of them by level 20. The oath is free. Saved campaigns get every spent point back once, and companions spend all their points by themselves.',
    [
      'Progression',
      'The Levels screen is clearer, and there are separate points for paths, perks and spells. Spent points are returned once.',
    ],
  ],
  [
    'Class paths',
    'The Mage, Cleric, Barbarian, Engineer and Bard now have three paths each on the Levels screen, like the Knight and Ranger: a skill at level 3, one at 10 and an ability at 18. Mage: Elementalist (combine elements), Battlemage (fight up close), Sage (slow and hold). Cleric: Mender, Exorcist, Guardian. Barbarian: Berserker, Warbreaker, Juggernaut. Engineer, also for the Carpenter and Glyph Engineer: Gunner, Fortifier, Tinkerer. Bard: Warsong, Lullaby, Troubadour. The ability is on Y (Settings can move it), on the Skill button on phones and on Y of a controller; Turn Undead stays on Q. Companions use theirs by themselves. Bosses can’t be stunned, shoved, put to sleep or finished off by them. In co-op the host works everything out, and friends now see the effects, their own levels and cooldowns, and can spend their points. New: play with a controller, in fights and on the Levels screen.',
    [
      'Classes',
      'Three new paths each for the Mage, Cleric, Barbarian, Engineer and Bard, with a new ability at level 18. You can also play with a controller.',
    ],
  ],
  [
    'Zombie Waves share XP',
    'In Zombie Waves, last hits no longer decide who levels. Every member who qualifies in a wave gets the same XP, paid as the party removes zombies. You qualify by dealing a tenth of a fair share of the wave’s health, healing a tenth of a member’s missing health, blocking a tenth of your own max health, keeping a buff on fighting allies for ten seconds, or reviving an ally — and by being present for half the wave (half the time since you returned if you were revived or joined mid-wave). Turret, trap and fire damage counts for whoever placed or lit it, up to half the damage bar. The clear bonus and the warmup catch-up floor stay. Kill points and on-kill perks are unchanged. Other modes still use last-hit XP.',
    ['Zombie Waves', 'Experience is shared by who takes part, not by who lands the last hit.'],
  ],
  [
    'Class rebalance',
    'Rebalanced classes globally via data/defaults.json (including new abilities, rage, works, and glyphEngineerStats blocks): Knight stays ~30-31 DPS with light cleave (2 on thrust, 3 on slashes); Barbarian is now ~28 DPS (~56 dmg every ~2s) with heavy sweeping Sapper greataxe swings that deal full damage to up to 6 targets, move speed 3.0, and no building role; Carpenter ~19-20 DPS; Engineer and Glyph Engineer ~22 DPS averaged with buffed Swivel Gun / Glyph Turret; Cleric Smite 12 and Nun Smite 16 per zombie with Holy Brand now applying to zombies (same per-ally cooldown and pool); plain musket pierce capped at 3 targets. Companions and co-op share the exact same values.',
    ['Combat balance', 'Classes, cleaves, turrets, and holy magic have been tuned for clearer roles.'],
  ],
  [
    'Attack Codex',
    'The main menu now has a Codex of every attack at base values: melee, ranged and magic, with damage, speed, reach, dummy DPS on switchable layouts (line, cluster, ring, wedge) and a live preview on dummies. The same card sits on the Levels screen. Public players cannot open the Dev lab; the preview uses it internally.',
    ['Menus', 'A Codex on the main menu lists every attack and can preview it.'],
  ],
  [
    'Codex numbers',
    'The Codex now fills follow-through, Quick Nock, reload timers, the Shoulder Charge lane, glyphs and the rest from the live game instead of leaving them unknown, and the catalogue file is packed so the menu loads less.',
    ['Menus', 'The Codex lists more of each attack’s real numbers, and the menu loads less data.'],
  ],
  [
    'Faster Barbarian swings',
    'Barbarian greataxe swings (every tier, every combo step including the finisher) wind up and land sooner. The pause after a swing is the same as before, so the string is snappier without becoming a blur. Damage per second is a little higher, still within a small band of the old numbers. Other classes are unchanged.',
    ['Combat', 'Barbarian axe swings land sooner, with the same pause between them.'],
  ],
  [
    'Codex melee kits',
    'The Codex Melee list is now one box per weapon family (swords, greataxes, maces and the rest) with a Tier selector for that ladder’s real weapon names and a Character level selector at the weapon levels (Lvl 1, 8, 15, 20). Combo steps sit inside the box. Each kit shows generalized single-target and AoE DPS for the whole combo (full stamina, no Rage). Dummy tables round to one decimal and mark when a layout is capped at fewer targets; on-screen Campaign/Waves and Dungeons hit damage is labelled plainly. Ranged bows, crossbows and muskets use the same kit box. Rage, Shoulder Charge and path skills stay as their own rows.',
    ['Menus', 'The Codex groups melee weapons into kits, with a simple single-target and crowd DPS.'],
  ],
  [
    'Main menu window emblem',
    'The shield emblem on the main menu gothic window is centered on the arch apex again: the window layer uses whole-pixel 608×843 sizing so the frame, glass mask, and still window picture stay aligned instead of drifting with subpixel layout.',
    ['Menus', 'The emblem atop the main menu window is centered on the arch.'],
  ],
  [
    'Bomber powder trails',
    'Breaching bombers in Zombie Waves now spill gunpowder their whole walk. Death or any fire on the trail sends flame racing back to the keg; burning trail hurts zombies and the party, water washes it away, and companions step off it. Burning trails and keg blasts use the same chunky flamethrower flames and dark smoke as spell fire, with a plain ground scorch and barrel debris; BREACH alerts and sound only when a wall piece is destroyed. Tuned in waves.bomber; co-op syncs the trail.',
    ['Zombie Waves', 'Bombers leave flammable powder trails that can chain-detonate the keg.'],
  ],
  [
    'Crossbowman',
    "The Knight's ranged subclass is now called Crossbowman in party setup, HUD labels, satchel tooltips, trader loot, God Mode and the Codex. Saves still use the bowman id under the hood.",
    ['Classes', 'The Knight ranged specialist has a clearer name in the UI.'],
  ],
  [
    'Rotating airships on The Islands',
    'The three flying airships over The Islands now rotate slowly in place (alternating clockwise and counter-clockwise, deterministic from match time so co-op guests stay in sync), with their baked 4-frame propellers, wheels and gears animated. The moored pirate steamer stays docked beside the pier with idling wheels. Zombies stay on the turning planks while climbing and walking, then detach cleanly at the launch heading.',
    ['Zombie Waves', 'The airships over The Islands now turn slowly with spinning propellers and gears.'],
  ],
  [
    'Cleric and Nun reworked',
    'The Cleric and the Nun have a new kit in place of Simple Heal, Big Heal, Healing Prayer, Fatigue Sapping, Smite and Turn Undead. Both share Heal: hold left click on an ally within 5 tiles for 2.5 health a second, more with level. The Cleric turns Melee Divinity on with Q (15% more melee damage for 3 mana a second, while regeneration gives back at most half of that) and draws a Divine Barrier of up to six hexagonal pieces, 25 mana each, that stops enemy shots, that the party walks and shoots through and that enemies have to break. The Nun queues up to three prayers on the wheel (health, stamina, three blessings and a Divine Shield that stops whole hits), then prays in a circle that companions walk into. New paths: Zeal, Bulwark and Mercy for the Cleric; Mercy, Supplication and Grace for the Nun. Points spent on the old paths and spells come back. Companions, controller, touch and co-op all use the new kit.',
    ['Classes', 'Two classes fight and help their party in new ways.'],
  ],
  [
    'Nun attacks',
    'The Nun can fight. Divine Smite (level 1): hold left click for a second and a half and a white beam drops on the cursor, for 90 damage in a small circle and 15 mana. Angel Summon (level 5): a golden cleric of light walks six tiles, sweeps a glaive that does 30 damage and shoves enemies on, and is gone; 25 mana, 15 second wait. Void Circle (level 15): wind it up for two seconds, then let go to dash eight tiles. Ordinary zombies in the way die, bosses take 400, nothing can hurt her on the way, and walls stop her; 50 mana, 60 second wait. A hit while she winds it up stops it and costs nothing. Companions use all three, and so do controller, touch and co-op.',
    ['Classes', 'One class gets three ways to attack.'],
  ],
  [
    'Cutscene engine overhaul',
    'Cutscenes now zoom the world properly while keeping letterbox and dialogue crisp, ease cameras cleanly from start to finish with optional follow targets, run concurrent walks/camera pans/fades with a sync barrier, animate actor walk stride and elevation, support lookAt, anchor, emotes wired to portraits, poses, fx, shake, music cues, temporary spawned actors, and multi-line or auto-held dialogue. Ambient weather and time keep moving while combat stays paused. Skipping lands actors at their intended final positions. Co-op guests now sync camera, fades, dialogue, skip counts and clean exit, and touch/gamepad have dedicated skip and advance controls.',
    [
      'Campaign',
      'Cutscenes have smooth zooming, parallel movement, expressive portraits, and better skip and co-op support.',
    ],
  ],
  [
    'Shallow water and slippery ice',
    'Water from Stream, Water Whip and Freeze now lies on the ground as a thin, see-through film, drawn smaller than before, with the damp soil round it kept. Water Whip’s water dries from view after five seconds and leaves the damp patch. Ice from Freeze now stays on the ground for eight seconds, and the character you control slides on it: slower to get going, to turn and to stop.',
    ['Magic', 'Water looks shallower, and ice is slippery.'],
  ],
  [
    'Magic rework: fallbacks and specials',
    'Mage magic is now split into free fallbacks, everyday spells and specials. Codex math counts mana regen on non-cooldown spells and models burst/cooldown specials. Fallback: Firebolt (0 mana, 24 dmg, 1.5 s cd). Specials: Flamethrower (45 dmg/s, 7 mana/s, 4 s max burst, 20 s cd after burst, 6 targets max), Firewall (24 dmg/s, 4 mana/tile, 8 tiles max, 1 wall, 18 s cd from release), Lightning (130 dmg, 14 mana, 10 s cd) and Fireball (120 dmg, 20 mana, 12 s cd). Specials are limited to 1 on the wheel from level 5 and 2 from level 9, swap only with no enemies near, keep cooldowns across swaps, and trim extras to the spell list on old saves. Spell recharge speed bonuses cap at +40% with no shared lockout. Cooldowns save in campaigns and sync to multiplayer guests. AI mages cast specials only on 5+ foes or a boss, include Lightning (never Firewall), and hold Flamethrower for the full 4 s. Stream is 10 dmg/s and 7 knockback. The wheel, spell list, HUD, touch, keyboard and gamepad all show specials and cooldowns. The Cleric and Nun use the reworked divine kit.',
    [
      'Magic',
      'Mage spells are now organized into free fallbacks, everyday casts, and powerful cooldown specials with updated menus and HUD.',
    ],
  ],
  [
    'A new angel',
    "The Nun's Angel Summon is redrawn. A winged cleric in plate with a halo, drawn like your party and turned to golden light, carries a real glaive, draws it back at the end of the walk and brings it round with a streak of light. What the spell does has not changed.",
    ['Classes', 'A summoned helper looks much better.'],
  ],
  [
    'Two mana prayers',
    'The Nun has two more prayers. Restore Mana gives everyone else in the circle 35% of their mana back for 20 mana and never fills her own. Max Mana raises the most mana everyone can hold by 20% for 25 seconds, for 30 mana. They follow the same rules as the other prayers. Companions use them, and you can put them on the wheel from the spell list.',
    ['Classes', 'A class has new ways to help its party.'],
  ],
  [
    'A picture for every spell',
    'Every spell and prayer has its own small icon on the spell wheel, in the spell list, on the strip above the belt, in the prayer queue and on the levels screen. The wheel and list tiles are a little wider to fit them.',
    ['Magic', 'Spells are easier to tell apart at a glance.'],
  ],
  [
    'Firebolt goes through',
    'As your power tier rises in the campaign and Zombie Waves, Firebolt passes through enemies: it hits 2 from level 8 and 4 from level 15, each taking 25% less damage than the one before, with the full burn. Mastering it now offers a quicker cast (every 1.2 s instead of 1.5) where it used to offer a cheaper one, which did nothing for a free spell; anyone who had picked that has the quicker cast now.',
    ['Magic', 'A first spell grows with you.'],
  ],
  [
    'A heavier Fireball',
    'Fireball is now a rare, big spell: the ball flies half as fast and looks half again as large, its blast reaches 3.5 tiles instead of 2.6, and it does 250 damage at the centre and 125 at the edge, up from 120 and 60. It reaches as far as before, costs the same and sets no more of the ground alight.',
    ['Magic', 'A high spell hits harder.'],
  ],
  [
    'The angel is a knight',
    "The Nun's Angel Summon has a look of its own. It is now a tall knight of golden light in full plate, with a closed helm, wide pauldrons, a cloak, wings and a halo, in place of one that looked like a party member. What the spell does has not changed.",
    ['Classes', 'A summoned helper has a look of its own.'],
  ],
  [
    'A quieter Firebolt',
    'When a level 15 or higher Firebolt passes through several enemies, only the first now gets the big blast and the others a small spark. Damage and burn are the same.',
    ['Visuals', 'A spell is easier on the eyes.'],
  ],
  [
    'Nothing stops a Fireball but the living',
    'A Fireball now flies on through any enemy its hit kills, without bursting. It bursts on the first one that survives, on a wall, or at the end of its flight.',
    ['Magic', 'A high spell carries further through a crowd.'],
  ],
  [
    'Petrify and Stone Moon',
    'Two higher earth spells. Petrify (tier 2, level 5) is a short cone that walls stop: each hit slows an enemy more and greys it, and the third freezes it in stone for 3 seconds. Stone Moon (a special, tier 3, level 10) is held to tear up four great pieces of ground, grass, soil and stones, which circle you for 6 seconds, knocking enemies back, then fly off on their own.',
    ['Magic', 'Two new spells.'],
  ],
  [
    'Tornado and Tidal Wave',
    'Two new special spells at level 10, 24 mana and 18 seconds cooldown each. Tornado (Air) is a funnel that travels to where you aim for 5 seconds, spins up to 8 ordinary enemies and drops them where it ends; bosses and heavies are only pulled and slowed, and fire or a powder trail turns it into a fire tornado. Tidal Wave (Water) is a wall 5 tiles wide that rolls 8 tiles, hurting, pushing and soaking enemies once, putting out fire and washing powder away.',
    ['Magic', 'Two new spells.'],
  ],
  [
    'Void Circle in her hand',
    'The Nun now holds the Void Circle in her casting hand. While she winds it up, a purple and gold sphere grows there from a marble to about the size of her head, clerical mana pools at her feet and streams into it, and spikes and arcs jump off it. On release she still dashes, with it thrust out ahead: the ground bursts into spikes and thrown rock on both sides, each enemy she goes through sets off its own blast, and it ends in an explosion that leaves a torn, glowing trench for a few seconds. The look is all that changed: damage, reach, cost and wait are as before.',
    ['Spells', 'The Nun holds her Void Circle in her hand, and its dash is far flashier'],
  ],
  [
    'A new Divine Smite',
    'Divine Smite looks far bigger. While the Nun calls it she raises her hand, gold mana arcs up into a spiked star over the target, and a turning seal fills on the ground whose rim is exactly what will be hit. She throws her hand forward and a thick pillar of light wrapped in lightning slams down, with bursts, spikes and thrown rock, leaving a glowing cracked crater for a few seconds. Only the look changed: damage, area, cost and charge time are as before.',
    ['Spells', "The Nun's Divine Smite has a new, much bigger look"],
  ],
  [
    'Prayer book',
    'The Nun chooses her prayers in an open book: her ultimate key (Q) opens it, restoring prayers on the left, blessings on the right, three ribbons for the order. The key again begins praying; Esc or right click closes it. Prayers left the spell wheel and spell list, and a prayer under way shows a progress bar and who is inside the circle.',
    ['Magic', 'A new way to choose some spells.'],
  ],
  [
    'Companions hold their own in a horde',
    'Companions now guard against zombies only when a blow is about to land, mage companions cast with enemies on top of them and back away while doing it, and with no Cleric or Nun a break clears more infection.',
    ['Allies', 'Companions fight better when surrounded.'],
  ],
  [
    'A gentler first night',
    'Zombie Waves opens with 60 zombies and no infection, then shorter waves. Four tips you can skip teach attacking, guarding, reviving, building and buying. The levels screen no longer opens by itself, you are told who you become when you fall, the first revive costs 100, a cleared wave shows kills, points and level, and the end screen counts the waves to your next weapon. Fixed: the Execute button on phones, and the build bar covering the supply post.',
    ['Waves', 'The opening of a run is easier to learn.'],
  ],
  [
    'Late waves rebalanced',
    'In Zombie Waves a Knight, Cleric or Carpenter hits more zombies and harder from wave 18, musket balls and crossbow bolts go through more from waves 11 and 18, and bigger parties meet tougher zombies and earn more points.',
    ['Waves', 'Later rounds are balanced differently.'],
  ],
  [
    'Windows version launcher',
    'A small portable Windows program (tools/launcher, WebView2) lists every published milestone — each fiftieth Beta plus the live public build — downloads that commit’s game files from GitHub, and plays them on a local server so each version keeps its own saves. The Dev lab (F4, WT_DEV, test links) stays locked, including in old builds. New milestones show up from versions.json on the site; the exe does not need a rebuild.',
    ['Launcher', 'A Windows program can open older published builds of the game.'],
  ],
  [
    'Divine Smite grows with the Nun',
    'Divine Smite now looks modest when the Nun first has it and grows with her. Levels 1 to 7: a plain ring, a small star and a thin beam that leaves a small crater, with no screen shake. Levels 8 to 14: a few spikes and marks, a thicker beam with one strand of lightning and a light shake. From level 15: the full pillar of light. The marked area, damage, cost and charge time are the same at every level.',
    ['Spells', "Divine Smite's look now grows with the Nun's level"],
  ],
];
const versionButton = document.getElementById('versionButton');
const versionHistory = /** @type {HTMLDialogElement} */ (document.getElementById('versionHistory'));
const versionList = versionHistory.querySelector('ol');
const versionLabel = 'Beta ' + versionNotes.length;
versionButton.textContent = versionLabel + '   ·   Version history';
document.getElementById('versionBuild').textContent =
  versionLabel + '   ◆   ' + (WT_BUILD.startsWith('__') ? 'Local build' : 'Build ' + WT_BUILD);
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
versionPhrase.oninput = async () => {
  const specific = (await WT_isWord(versionPhrase.value)) && versionHistory.open;
  if (specific !== versionHistory.classList.contains('specific')) showVersionNotes(specific);
};
// Every opening starts spoiler-free.
versionButton.onclick = () => {
  versionPhrase.value = '';
  showVersionNotes(false);
  versionHistory.showModal();
  versionList.scrollTop = 0;
};
versionHistory.addEventListener('close', () => versionButton.focus());
// Credits: what other people made, from the list in data/origins.json. A source found later still shows, by its link.
const creditsButton = document.getElementById('creditsButton');
const creditsPage = /** @type {HTMLDialogElement} */ (document.getElementById('credits'));
function showCredits() {
  const link = (text, href) => {
    const a = document.createElement('a');
    a.textContent = text;
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  };
  const line = text => {
    const p = document.createElement('p');
    p.textContent = text;
    return p;
  };
  const { credits, marks } = window.WT_ORIGINS_DEFAULT,
    all = [...credits];
  for (const [key, m] of Object.entries(marks))
    if (m.origin === 'outside' && m.source && !all.some(c => c.source === m.source))
      all.push({ title: key.replace(/^\w+:(.*\/)?/, '').replace(/_/g, ' '), text: m.note, source: m.source });
  creditsPage.querySelector('ul').replaceChildren(
    ...all.map(c => {
      const row = document.createElement('li'),
        title = document.createElement('strong');
      title.textContent = c.title;
      row.append(
        title,
        line((c.by ? 'By ' + c.by + '. ' : '') + (c.text || '')),
        ...(c.source ? [link('Source', c.source)] : []),
        ...(c.license ? [link('License: ' + c.license, c.licenseUrl)] : []),
        ...(c.links || []).map(([text, href]) => link(text, href))
      );
      return row;
    })
  );
  creditsPage.showModal();
}
creditsButton.onclick = showCredits;
creditsPage.addEventListener('close', () => creditsButton.focus());
// The list of updates in js/edition.js's builds: version notes that public.json (tools/build-site.js) doesn't have.
const diffButton = document.getElementById('diffButton');
const diffPage = /** @type {HTMLDialogElement} */ (document.getElementById('editionDiff'));
let diffKnown = false;
async function loadEditionDiff() {
  if (WT_EDITION !== 'home') return;
  const r = await fetch('public.json?v=' + WT_V);
  if (!r.ok) throw new Error('public.json: HTTP ' + r.status);
  const released = await r.json(),
    has = new Set(released.notes),
    fresh = versionNotes.filter(([title]) => !has.has(title)).reverse(),
    row = (title, note) => {
      const li = document.createElement('li'),
        strong = document.createElement('strong');
      strong.textContent = title;
      li.append(strong);
      if (note) {
        const p = document.createElement('p');
        p.textContent = note;
        li.append(p);
      }
      return li;
    },
    waiting = fresh.length + (fresh.length === 1 ? ' update' : ' updates') + ' not public yet';
  document.getElementById('diffFrom').textContent =
    'The public game is from ' +
    new Date(released.date).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) +
    '.';
  document.getElementById('diffKept').textContent = WT_HOME_ONLY.names.join(', ') + '.';
  document.getElementById('diffCount').textContent = fresh.length ? waiting : 'Everything else is public';
  // the oldest is 1, so a number stays with its update until the next release
  document
    .getElementById('diffNew')
    .replaceChildren(...fresh.map(([title, note], i) => row(fresh.length - i + '. ' + title, note)));
  diffButton.textContent = fresh.length ? waiting : 'Home and public';
  diffKnown = true;
  diffButton.hidden = menu.dataset.screen !== 'home';
}
loadEditionDiff().catch(err => console.warn('no list of what is public:', err));
diffButton.onclick = () => {
  diffPage.showModal();
  diffPage.querySelector('section').scrollTop = 0;
};
diffPage.addEventListener('close', () => diffButton.focus());
/** Escape in the main menu: same as Back / Close, one step at a time. */
function menuEscapeKey() {
  if (menu.style.display === 'none') return false;
  if (typeof km !== 'undefined' && km.open) return false;
  if (rebinding) return false;
  if (settingsOpen()) return false;
  if (diffPage.open) {
    diffPage.close();
    return true;
  }
  if (creditsPage.open) {
    creditsPage.close();
    return true;
  }
  if (mapPage.open) {
    mapPage.close();
    return true;
  }
  if (versionHistory.open) {
    versionHistory.close();
    return true;
  }
  if (typeof codexIsOpen === 'function' && codexIsOpen()) {
    closeCodex();
    return true;
  }
  const active = document.activeElement;
  if (
    active instanceof HTMLInputElement ||
    active instanceof HTMLTextAreaElement ||
    active instanceof HTMLSelectElement
  ) {
    if (menu.contains(active) || active.closest('#settings')) {
      active.blur();
      return true;
    }
  }
  if (goButton.dataset.sure === '1') {
    delete goButton.dataset.sure;
    goButton.textContent = goLabel();
    return true;
  }
  if (importedSave) {
    importedSave = null;
    importButton.textContent = 'Import save';
    saveNote('');
    return true;
  }
  if (!menuBack.hidden) {
    menuBack.click();
    return true;
  }
  return false;
}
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
  if (typeof attractSyncWindow === 'function') attractSyncWindow();
  menu.querySelector('.screen-label').textContent = screen === 'home' ? 'Main menu' : 'Game mode';
  menu.scrollTop = 0;
  playButton.hidden =
    versionButton.hidden =
    creditsButton.hidden =
    document.getElementById('codexButton').hidden =
      screen !== 'home';
  diffButton.hidden = screen !== 'home' || !diffKnown;
  const sceneCount = document.getElementById('ventureSceneCount');
  sceneCount.hidden = screen !== 'home';
  if (screen === 'home') sceneCount.textContent = ventureDialogueCount().toLocaleString() + ' venture dialogue scenes';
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
  if (menu.dataset.screen === 'multiplayer') {
    if (typeof mpLeaveLobby === 'function') mpLeaveLobby();
    else if (typeof menuScreenMp === 'function') menuScreenMp('home');
    playButton.focus();
    return;
  }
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
    if (mode !== 'waves') wavesMapId = null;
    else applyWavesMapChoice(loadWavesMapChoice());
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
      'Click to shoot a ranged weapon. Melee: hold to wind up (it holds while you keep holding), let go to strike. Swords: click in succession to chain a five-hit combo that steps forward, and toward an enemy under the cursor. More stamina means a faster, harder swing',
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
    [
      K('reloadA') + ' / ' + K('reloadB') + ' / ' + K('dumpCharge'),
      'Mage Musketeer, once the musket is loaded: inscribe an explosive, piercing or volley rune, up to three for one shot. Crouch to shoot: one click, steady, little kick. Standing you hold left click, the shot goes wide and it throws you back',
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
      'Right click on a teammate',
      'Companion orders (same as clicking their card at top left). Over an enemy or while aiming, right click still blocks or cancels instead',
    ],
    ['Bow', 'Hold right click to draw, left click to fire'],
    ['Crossbow', 'Hold right click to aim, left click to fire, ' + K('reloadA') + ' to reload'],
    [
      K('healing'),
      'Hotbar: ready healing (left click uses it). Hold ' +
        K('healing') +
        ' for the heal radial: point at bandage or health potion and let go',
    ],
    [
      K('skills'),
      'Levels: perks, paths and spells. Kills give the party XP; each level gives a path point or a perk point.',
    ],
    [
      K('ability'),
      'Class ability on E (Shoulder Charge, Mark Target, and similar). Rangers with Arrow Rain mark the ground on E instead of Mark Target. Magic users: the spell wheel instead, with the eight spells you chose (point and click, or hold and let go, to pick). Its centre, or a right click on a place, opens the list of all spells to choose from. Picking a spell readies it: hold left click to aim, let go to cast, right click cancels. Firewall: hold left click and drag (mana per tile, lasts 6 s, passable)',
    ],
    [
      K('pathAbility'),
      'The ability you learned on a path: Kick Off, Sword Flurry, Dual Wield, Wheel Strike and the like. With more than one, choose which on the Paths page. Muskets keep Fix Bayonet on V.',
    ],
    [
      K('ultimate'),
      'Ultimate. A Nun opens her prayer book: choose up to three prayers, then press it again to begin (again, or right click, to stop). Rangers with Heartseeker charge it on Q. Glyph users: hold to lock the tile under the cursor and open a see-through page there, draw with the left button, let go to cast (you walk slower meanwhile). Wheel: cast at once or leave a floor trap (3 at most). Right click: hold a Light Ward to chain a Dark Burst onto it (once learned), or on an empty page start the burst glyph',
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
      'Zombie Waves: build mode. 1 wall, 2 gate, 3 barricade, 4 spikes, 5 platform, 6 steps, 7 ballista, 8 brazier, and with a bard in the party 9 piano. ' +
        'Drag to draw a line, right drag to remove one. A gate goes onto a wall. ' +
        K('buildMaterial') +
        ' switches to pieces with iron, and drawing those over wooden ones adds the iron. ' +
        'Companions build and repair when nothing attacks; hold ' +
        K('interact') +
        ' to do it yourself',
    ],
    [
      'Swing at a tree',
      'Cut it for wood and seeds. Axes cut fastest; a morning star hits several trees. Cut trees never grow back',
    ],
    [K('plant'), 'Plant a seed in front of you. It grows into a tree after one wave'],
    [K('nextWave'), 'Zombie Waves: skip the current wave, or start the next one now'],
    [K('worldMap'), 'Campaign: the world map'],
    [K('manage'), 'Campaign: local map (travel) in any village, and village management at home'],
    [
      K('command'),
      'Campaign, at home: command mode. Click or drag to select party members, right click to send them, chop a tree or rebuild a ruin. E selects all on screen, R releases, WASD moves the camera',
    ],
    [K('switchChar'), 'Control the next party member'],
    [K('scores'), 'Leaderboard: damage, kills, deaths, knocks and revives of each party member'],
    [K('settings'), 'Settings (Exit to main menu is in here)'],
    [K('perf'), 'Performance overlay: frame times and what is alive'],
    [K('saveBug'), 'Something went wrong? Saves the last half minute as a file to send'],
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
  buildThemes();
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
  inputEl('sMenuFight').value = SET.menuFight;
  inputEl('sSoftLight').checked = softLight();
  inputEl('sTouch').value = SET.touch;
  inputEl('sTouchSize').value = String(SET.touchSize);
  inputEl('sTouchSwap').checked = !!SET.touchSwap;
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
    if (i === 5) settingsGuide.open = true;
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
inputEl('sMenuFight').onchange = e => {
  SET.menuFight = inputVal(e);
  saveSettings();
};
inputEl('sSoftLight').onchange = () => {
  setSoftLight(inputEl('sSoftLight').checked);
  saveSettings();
};
for (const [id, read] of /** @type {[string, () => void][]} */ ([
  ['sTouch', () => (SET.touch = inputEl('sTouch').value)],
  ['sTouchSize', () => (SET.touchSize = +inputEl('sTouchSize').value)],
  ['sTouchSwap', () => (SET.touchSwap = inputEl('sTouchSwap').checked)],
]))
  inputEl(id).onchange = () => {
    read();
    saveSettings();
    touchSetup();
  };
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
  SET.menuFight = 'window';
  applyTheme('classic');
  setSoftLight(true);
  Object.assign(SET, { touch: 'auto', touchSize: 1, touchSwap: false });
  touchSetup();
  applyRenderScale();
  SET.vol = { master: 1, sfx: 1, ui: 1, ambience: 1, music: 1 };
  Object.assign(WT_SND.user, SET.vol);
  WT_SND.applyVolumes();
  saveSettings();
  buildSettings();
};
document.getElementById('sClose').onclick = closeSettings;
document.getElementById('sExport').onclick = exportGame;
document.getElementById('sMenu').onclick = () => {
  closeSettings();
  closeInv();
  closeBook(false);
  aiming = false;
  saveAtHome();
  showMenu();
};
document.getElementById('openSet').onclick = () => openSettings(true);

const classListEl = document.getElementById('classList');
const rosterEl = document.getElementById('roster');
let partyEdit = 0, // which member the party setup shows
  partyTab = 'class'; // the open half of the member's card: 'class' or 'looks'
for (const id of OPEN_CLASS_IDS) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.cid = id;
  const icon = document.createElement('img');
  icon.src = 'ui/' + id + '.webp?v=' + WT_V;
  icon.alt = '';
  button.append(icon, id === 'darkpriest' ? 'Dark Priest' : id[0].toUpperCase() + id.slice(1));
  button.onclick = () => {
    const slot = partySlots[partyEdit];
    if (slot.cid === id) return;
    slot.cid = slot.subclass = id;
    buildCard();
  };
  classListEl.append(button);
}
/** The class as this slot plays it, with what its subclass changes. */
const slotClass = slot => {
  const base = Object.assign({}, CL[slot.cid]),
    prof = subclassProfile(slot.cid, slot.subclass);
  return prof ? Object.assign(base, prof) : base;
};
/** Fills a card's Class half: what the class is, its numbers and what it starts with. */
function showClass(card, slot, kit) {
  const c = slotClass(slot);
  card.querySelector('.blurb').textContent = c.blurb || '';
  const stats = card.querySelector('.stats');
  stats.replaceChildren();
  const values = {
    Health: Math.round(c.hp * SC.base),
    Stamina: Math.round(maxSta({ c })),
    Mana: c.mana,
    Ink: c.ink,
  };
  for (const [label, n] of Object.entries(values)) {
    if (!n) continue;
    const row = document.createElement('div'),
      bar = document.createElement('progress'),
      value = document.createElement('span');
    row.textContent = label;
    value.textContent = String(n);
    bar.max = Math.max(label === 'Health' ? 150 * SC.base : 150, n);
    bar.value = n;
    bar.setAttribute('aria-label', label);
    row.append(value, bar);
    stats.append(row);
  }
  fillKit(card.querySelector('.kit'), kit);
}
function fillKit(list, kit) {
  list.replaceChildren();
  for (const [id, n] of kit) {
    const item = document.createElement('li'),
      it = IT[id];
    item.textContent = it.name + (n > 1 ? ' × ' + n : '');
    if (it.range) {
      const how = document.createElement('small');
      how.textContent =
        fmtNum(it.damage * SC.base) +
        ' damage · ' +
        it.maxTargets +
        (it.maxTargets === 1 ? ' target' : ' targets') +
        ' · ' +
        (it.shape === 'musket' ? musketLoadTime(it).toFixed(1) + 's manual reload' : it.reload + 's reload');
      item.append(how);
    }
    list.append(item);
  }
}
/** The row of members: click one to edit it, × takes a companion out, the last tile adds one. */
function buildRoster() {
  rosterEl.replaceChildren();
  for (let i = 0; i < partySize; i++) {
    const slot = partySlots[i],
      tile = document.createElement('div'),
      b = document.createElement('button'),
      art = document.createElement('canvas'),
      who = document.createElement('span'),
      what = document.createElement('small');
    b.type = 'button';
    b.dataset.member = String(i);
    b.setAttribute('aria-pressed', String(i === partyEdit));
    art.width = art.height = 96;
    who.textContent = i ? 'Ally ' + i : 'You';
    what.textContent = slotClass(slot).name;
    b.append(art, who, what);
    b.onclick = () => {
      partyEdit = i;
      buildRoster();
      buildCard();
      focusMember(i);
    };
    tile.className = 'member';
    tile.append(b);
    if (i) {
      const out = document.createElement('button');
      out.type = 'button';
      out.className = 'take-out';
      out.textContent = '×';
      out.title = 'Remove from party';
      out.setAttribute('aria-label', 'Remove Ally ' + i + ', ' + slotClass(slot).name + ', from the party');
      out.onclick = () => removeMember(i);
      tile.append(out);
    }
    rosterEl.append(tile);
    drawRosterTile(i);
  }
  if (partySize < PARTY_MAX) {
    const add = document.createElement('button');
    add.type = 'button';
    add.id = 'partyAdd';
    add.textContent = '+ Add';
    add.setAttribute('aria-label', 'Add a companion');
    add.onclick = () => {
      partyEdit = partySize++;
      buildRoster();
      buildCard();
    };
    rosterEl.append(add);
  }
}
function focusMember(i) {
  /** @type {HTMLElement} */ (rosterEl.querySelector('[data-member="' + i + '"]')).focus();
}
function drawRosterTile(i) {
  const b = rosterEl.querySelector('[data-member="' + i + '"]');
  if (!b) return;
  const slot = partySlots[i];
  readySlot(slot, i);
  b.querySelector('small').textContent = slotClass(slot).name;
  drawSlotLook(b.querySelector('canvas'), slot, {}, 1 / 34, 1.84);
}
/** Takes a companion out. Their slot goes to the end, so adding one again brings back who was taken out last. */
function removeMember(i) {
  if (!i || partySize < 2) return;
  const [gone] = partySlots.splice(i, 1);
  partySlots.splice(--partySize, 0, gone);
  // whoever was being edited still is, unless it was them
  if (partyEdit > i) partyEdit--;
  partyEdit = Math.min(partyEdit, partySize - 1);
  buildRoster();
  buildCard();
  focusMember(partyEdit);
}
function buildMenu() {
  controlsTable();
  partySetup.classList.toggle('story', storyPick);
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
  const help = document.getElementById('partyHelp');
  help.hidden = !storyPick;
  help.textContent =
    'You start at level 1 with only a dagger. Your class comes from the weapon you go after on the first venture. ' +
    Object.values(STORY.companions || {})
      .map(c => c.name + ' (level ' + c.level + ')')
      .join(', ') +
    ' goes with you.';
  rosterEl.hidden = document.getElementById('classes').hidden = storyPick;
  const showWaveMaps = mode === 'waves' && !storyPick;
  document.getElementById('wavesMapPick').hidden = !showWaveMaps;
  if (showWaveMaps) mapBar();
  partyEdit = Math.min(partyEdit, partySize - 1);
  if (!storyPick) buildRoster();
  buildCard();
  const scenesBtn = document.getElementById('scenesButton');
  if (scenesBtn && typeof cutsceneListWatched === 'function') {
    const list = storyPick && saved && typeof cutsceneListWatched === 'function' ? cutsceneListWatched() : [];
    scenesBtn.hidden = !list.length;
    scenesBtn.textContent = list.length ? 'Scenes · ' + list.length : 'Scenes';
  }
}
/** Shows the member being edited. */
function buildCard() {
  const slot = storyPick ? storyPlayerSlot : partySlots[partyEdit];
  document.getElementById('slots').replaceChildren(partyCard(slot, storyPick ? 0 : partyEdit));
  for (const b of classListEl.querySelectorAll('button'))
    b.setAttribute('aria-pressed', String(b.dataset.cid === slot.cid));
}
/** A slot starts with only a class; this gives it a whole face. */
function readySlot(slot, index) {
  const own = slot.gender === 'Female' ? 'f_default' : 'm_default';
  slot.beard ||= 'none';
  slot.mustache ||= 'none';
  slot.eyes ||= own;
  slot.eyeColor ||= 'default';
  slot.brows ||= 'default';
  slot.mouth ||= own;
  slot.blemish ||= 'none';
  if (!Array.isArray(slot.faceAcc)) slot.faceAcc = [];
  // Female and Male offer their own sets. Unspecified and Nonbinary offer the full catalog.
  if (!slot.hair || !hairIdsFor(hairGroupFor(slot.gender)).includes(slot.hair))
    slot.hair = defaultHair(slot.gender, index);
  slot.hairColor ||= defaultHairColor(index);
}
function partyCard(slot, index) {
  const story = slot === storyPlayerSlot,
    card = document.createElement('div');
  card.className = 'slot';
  const you = `
      <label>Gender<select name="gender"></select></label>
      <div class="pair">
        <button type="button" class="hair-btn" name="randomize">Randomize</button>
        <button type="button" class="hair-btn" name="nekomimi" title="Nekomimi eyes and mouth">Nekomimi (&gt;.&lt; 3)</button>
      </div>`;
  card.innerHTML = `
    <div class="arch portrait">
      <canvas width="440" height="440"></canvas>
      <strong></strong>
      ${
        story
          ? ''
          : `<div class="subs" role="group" aria-label="Subclass"></div>
      ${mode === 'waves' ? '<label>Weapon<select name="weapon"></select></label>' : ''}
      ${index ? '<button type="button" class="hair-btn" name="remove">Remove from party</button>' : ''}`
      }
    </div>
    ${
      story
        ? `<div class="pane about">
      <label>Name<input name="name" maxlength="24" placeholder="Your name" /></label>${you}
      <h3>You carry</h3><ul class="kit"></ul>
    </div>`
        : ''
    }
    <div class="pane more">
      ${
        story
          ? ''
          : `<div class="halves" role="tablist">
        <button type="button" role="tab" data-half="class">Class</button>
        <button type="button" role="tab" data-half="looks">Appearance</button>
      </div>
      <div class="half" data-half="class">
        <p class="blurb"></p><div class="stats"></div><h3>Starting kit</h3><ul class="kit"></ul>
      </div>`
      }
      <div class="half" data-half="looks">${story ? '' : you}</div>
    </div>`;
  const canvasEl = card.querySelector('canvas'),
    named = card.querySelector('strong'),
    subs = /** @type {HTMLElement} */ (card.querySelector('.subs')),
    gender = /** @type {HTMLSelectElement} */ (card.querySelector('[name=gender]')),
    weaponPick = /** @type {HTMLSelectElement} */ (card.querySelector('[name=weapon]')),
    nameIn = /** @type {HTMLInputElement} */ (card.querySelector('input[name=name]')),
    halves = /** @type {NodeListOf<HTMLElement>} */ (card.querySelectorAll('[role=tab][data-half]'));
  if (nameIn) {
    nameIn.value = slot.name || '';
    nameIn.oninput = () => {
      slot.name = nameIn.value;
      named.textContent = slot.name.trim() || 'You';
    };
  }
  for (const name of ['Unspecified', 'Female', 'Male', 'Nonbinary']) gender.add(new Option(name, name));
  gender.value = slot.gender;
  readySlot(slot, index);
  const looks = looksPicker(slot, canvasEl, () => refresh());
  card.querySelector('.half[data-half=looks]').append(looks.el);
  function showHalf() {
    for (const b of halves) b.setAttribute('aria-selected', String(b.dataset.half === partyTab));
    for (const h of /** @type {NodeListOf<HTMLElement>} */ (card.querySelectorAll('.half')))
      h.hidden = !story && h.dataset.half !== partyTab;
  }
  for (const b of halves)
    b.onclick = () => {
      partyTab = b.dataset.half;
      showHalf();
    };
  showHalf();
  function refresh() {
    const kit = story ? storyKitList(slot) : parseList(startingItems(slot.cid, slot.subclass));
    if (story) fillKit(card.querySelector('.kit'), kit);
    else {
      const opts = subclassOptions(slot.cid);
      if (!opts.some(o => o.id === slot.subclass)) slot.subclass = slot.cid;
      subs.hidden = opts.length < 2;
      subs.replaceChildren();
      for (const o of opts) {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.sub = o.id;
        b.textContent = o.name;
        b.setAttribute('aria-pressed', String(o.id === slot.subclass));
        b.onclick = () => {
          slot.subclass = o.id;
          refresh();
          /** @type {HTMLElement} */ (subs.querySelector('[aria-pressed=true]')).focus();
        };
        subs.append(b);
      }
      showClass(card, slot, kit);
      drawRosterTile(index);
    }
    named.textContent = story ? (slot.name || '').trim() || 'You' : slotClass(slot).name;
    if (weaponPick) {
      weaponPick.replaceChildren(new Option('Usual', ''));
      for (const w of waveWeapons(slot.cid, slot.subclass)) {
        const option = new Option(w.open ? IT[w.id].name : 'Clear round ' + w.round, w.id);
        option.disabled = !w.open;
        weaponPick.add(option);
      }
      weaponPick.value = waveWeapons(slot.cid, slot.subclass).some(w => w.open && w.id === slot.waveWeapon)
        ? slot.waveWeapon
        : '';
      weaponPick.onchange = () => (slot.waveWeapon = weaponPick.value);
    }
    drawSlotLook(canvasEl, slot);
    looks.sync();
  }
  gender.onchange = () => {
    slot.gender = gender.value;
    readySlot(slot, index);
    refresh();
  };
  const press = (name, act) => {
    const b = /** @type {HTMLButtonElement} */ (card.querySelector('[name=' + name + ']'));
    if (b) b.onclick = act;
  };
  press('randomize', () => {
    randomizeLook(slot);
    refresh();
  });
  press('nekomimi', () => {
    slot.eyes = slot.mouth = 'nekomimi';
    refresh();
  });
  press('remove', () => removeMember(index));
  refresh();
  return card;
}
function showMenu() {
  sandbox = devGod = devFreeze = devPlain = false;
  devView = null;
  devSpeed = 1;
  if (godmode) {
    godmode = false;
    document.getElementById('godPanel').hidden = true;
  }
  state = 'menu';
  freshWaveSeed();
  buildMenu();
  menuScreen('home');
  menu.style.display = 'flex';
  if (typeof WT_SND !== 'undefined') {
    WT_SND.setMusic('music_menu');
    WT_SND.unlock();
  }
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
document.getElementById('saveExport').onclick = exportGame;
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
  const s = f.size > 0 && f.size < CAMPAIGN_IMPORT_MAX ? parseSaveFile(await f.text()) : null;
  if (!s) return saveNote('That file is not a campaign save.');
  if (!campaignSave()) return finishImport(s);
  // there is one save: importing replaces it, so ask with a second click
  importedSave = s;
  importButton.textContent = 'Replace save?';
  saveNote('The file has ' + hexCount(s) + '. It replaces the save in this browser.');
};
resumeButton.onclick = () => {
  if (loadCampaign()) menu.style.display = 'none';
  else buildMenu();
};
goButton.addEventListener('click', () => {
  if (storyPick && campaignSave() && goButton.dataset.sure !== '1') {
    goButton.dataset.sure = '1'; // there is one save: starting over replaces it, so ask with a second click
    goButton.textContent = 'Replace your save?';
    return;
  }
  menu.style.display = 'none';
  if (storyPick) startStory();
  else startRun();
});
buildMenu();
menuScreen('home');
state = 'menu';
// The Load screen: browsers allow no sound before a click, so this one comes first and the menu opens with its music.
(function loadScreen() {
  const gate = document.getElementById('loadGate');
  if (!gate) return;
  const button = gate.querySelector('button'),
    shell = /** @type {HTMLElement} */ (menu.querySelector('.menu-shell'));
  shell.inert = true;
  button.disabled = false;
  button.focus();
  const open = () => {
    gate.remove();
    shell.inert = false;
    playButton.focus();
  };
  button.onclick = async () => {
    button.disabled = true;
    button.textContent = 'Loading…';
    const playing = () => {
      const cur = WT_SND.music.cur;
      return !!cur && cur.id === 'music_menu' && !cur.el.paused && cur.el.currentTime > 0;
    };
    await WT_SND.unlock();
    WT_SND.setMusic('music_menu');
    // never keep anyone out: a browser without sound, or a failed download, opens the menu after a few seconds
    for (let i = 0; i < 100 && WT_SND.ctx && !playing(); i++) await new Promise(done => setTimeout(done, 50));
    open();
  };
})();
// index.html?stage=… skips the menu: devtest or any authored waves map (preview / smoke tests).
(function bootStageFromUrl() {
  const stage = new URLSearchParams(location.search).get('stage');
  if (!stage || !MAPS[stage]) return;
  if (stage === 'devtest' && MAPS.devtest.kind === 'devtest') mode = 'devtest';
  else if (MAPS[stage].kind === 'waves') {
    mode = 'waves';
    wavesMapId = stage;
  } else return;
  menu.style.display = 'none';
  startRun();
})();
if (typeof cutscenePreviewBootFromUrl === 'function') cutscenePreviewBootFromUrl();

let last = performance.now(),
  noted = -1e9,
  loopPaused = false; // tests pause the real loop and step frames themselves (window.__game.paused)
function frame(now) {
  const raw = now - last,
    dt = Math.min(0.05, raw / 1000);
  last = now;
  const touch = typeof touchFrame === 'function'; // the scripts after this one may still be loading
  if (loopPaused || (touch && touchTurned())) return requestAnimationFrame(frame);
  try {
    tickRenderScale(raw);
    if (touch) touchFrame();
    if (typeof updateGamepad === 'function') updateGamepad(dt);
    recFrame(dt);
    const t0 = performance.now();
    if (devGod) devTick();
    const scale =
      typeof codexPreviewTimeScale === 'function' && codexPreviewTimeScale() != null
        ? codexPreviewTimeScale()
        : devSpeed;
    if (scale === 1) update(dt);
    else for (let i = 0, n = Math.ceil(scale); i < n; i++) update((dt * scale) / n);
    if (typeof codexPreviewTick === 'function') codexPreviewTick(dt * (scale == null ? 1 : scale));
    if (typeof attractFrame === 'function') attractFrame(dt);
    const t1 = performance.now();
    // Settings and the keyboard map cover the game, so there is nothing to draw behind them
    if (!settingsOpen() && state !== 'menu') recDraw();
    if (typeof drawCodexPreview === 'function') drawCodexPreview();
    if (perf.sync) perfFlush();
    perfFrame(raw, t1 - t0, performance.now() - t1);
  } catch (err) {
    console.error(err);
    if (now - noted > 2000) {
      noted = now;
      WT_noteError(err);
    }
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
  get projDebug() {
    return PROJ_DEBUG.on;
  },
  set projDebug(v) {
    PROJ_DEBUG.on = !!v;
  },
  PROJ_DEBUG,
  PROJ,
  get projs() {
    return projs;
  },
  sweepProjectileWorld,
  placeProjectileSpawn,
  projectileBlockerShapesInTile,
  projectileWorldRadius,
  projectileEnemyRadius,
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
  setLamp,
  toggleLight,
  light,
  orbOf,
  makeMember,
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
  get visFade() {
    return visFade;
  },
  get draws() {
    return draws;
  },
  get structures() {
    return structures;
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
  get orderMenu() {
    return orderMenu;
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
  openSpellList,
  spellListRows,
  openOrders,
  closeOrders,
  orderRows,
  setCtrl(i) {
    if (party && party[i]) takeControl(party[i]);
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
  get wavesMapId() {
    return wavesMapId;
  },
  get zSpawns() {
    return zSpawns;
  },
  spawnEnemy,
  resetFlow,
  flowEnemyDist,
  get book() {
    return book;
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
  turnBookPage,
  get traps() {
    return traps;
  },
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
  emitFireFx,
  emitWaterSplash,
  emitAirGust,
  placeForts,
  plannedForts,
  startLine,
  endLine,
  tickBuildEffort,
  makeFort,
  startSwing,
  canPlace(k, m, x, y, a) {
    return canPlace(makeFort(k, m, x, y, a || 0));
  },
  setBuild(o) {
    if ('on' in o) buildOn = o.on;
    if ('kind' in o) buildKind = o.kind;
    if ('mat' in o) buildMat = o.mat;
  },
};
// Dev-test gym API (only meaningful on the dev-test stage): jump between bays, set time, weather and torch.
if (WT_EDITION !== 'public')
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

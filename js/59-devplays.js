// Playthroughs for the Dev lab (js/59-devplay.js): each plays a part of the game the way a player does, and every
// `mark` in it is a moment the F4 panel and `npm run dev -- --to <moment>` can jump to. `npm test` plays them all.
// When a story change breaks one, that is either the bug it is here to catch or a script to bring up to date.
/** @type {Record<string, { label: string, script: string }>} */
const DEV_PLAYS = {
  'first-venture': {
    label: 'First venture',
    script: `
      scene campaign-start talk=1
      talk
      mark new-campaign
      walk gate near=1.5
      press interact
      expect asks map
      mark world-map
      press interact
      until away
      talk
      mark camp
      walk quest near=2
      mark venor-on-hill
      walk weapon sneak
      mark at-the-rack
      press interact
      expect holds iron_sword
      mark sword-taken
      until said out of there
      mark bombardment
      talk
      wait 4
      walk quest near=3
      walk venor near=2
      until quest smoke toward home
      talk
      mark smoke-seen
      walk exit near=0.5
      until asks trail home
      choose yes
      until home
      talk
      mark home-burned
    `,
  },
  survivors: {
    label: 'After the fire',
    script: `
      play first-venture
      walk church near=0.4
      press interact
      talk
      # they meet you in the church, or in front of it when they are out in the yard
      expect quest The missing
      mark survivors-met
      walk beatrice near=1.0
      press interact
      choose Ask for mana teaching
      talk
      mark pick-an-element
      choose Fire
      expect asks permanent
      choose yes
      until said It worked
      talk
      mark first-spell
      if js interior, walk door near=0.8
      if js interior, press interact
      until js !interior
      mark search-begins
      walk hidden near=1.2
      press interact 3
      until banner found two
      talk
      mark first-found
      walk hidden near=1.2
      press interact 3
      until banner everyone found
      talk
      mark all-found
      walk church near=0.4
      press interact
      until js interior
      walk meeting near=0.3
      press interact
      expect asks Call the meeting
      mark meeting
      choose yes
      until js dialogue && dialogue.kind === 'board'
      mark first-priority
      choose 1
      until free
      talk
      mark village-yours
    `,
  },
  chest: {
    label: 'Chest venture',
    script: `
      scene venture-chest class=knight level=8 talk=1
      talk
      mark chest-venture
      walk chest near=1.4
      fight
      walk chest near=1.4
      press interact
      loot
      mark chest-looted
      walk exit near=0.5
      until asks finished
      choose yes
      until home
      talk
      mark chest-home
    `,
  },
  floor: {
    label: 'Dungeon floor',
    script: `
      scene floor-1 seed=2
      mark floor-1
      fight
      mark floor-1-clear
      if js depth === 1, walk stairs near=0.2
      until js depth === 2
      mark floor-2
    `,
  },
  wave: {
    label: 'Zombie wave',
    script: `
      scene waves-1 class=knight level=5
      cheat devGod = true
      mark wave-1
      wait 5
      fight
      until js wphase === 'build' max=240
      mark wave-1-done
    `,
  },
  fort: {
    label: 'Building a fort',
    script: `
      scene waves-1 class=knight level=5
      cheat ((ents = []), (toSpawn = 0), (wphase = 'build'), (wT = 900), (res.wood = 200), (res.iron = 20))
      press build
      drag me:-4,-4 me:4,-4
      drag me:4,-3 me:4,4
      drag me:-4,4 me:3,4
      drag me:-4,-3 me:-4,3
      expect js forts.length === 31
      press 2
      drag me:0,4 me:0,4
      expect js fortOn(Math.floor(ctrl.x), Math.floor(ctrl.y) + 4).kind === 'gate'
      press 5
      drag me:-3,-3 me:0,-3
      press 6
      drag me:1,-3 me:1,-3
      press buildMaterial
      press 1
      drag me:-3,-4 me:-2,-4
      expect js forts.filter(f => f.up !== null).length === 2
      press build
      mark fort-planned
      until js forts.every(f => !fortNeeds(f)) max=120
      expect js forts.filter(f => f.mat === 'iron').length === 2
      mark fort-built
      walk 72.5,71.5
      walk 72.5,69.5 near=0.3
      walk 71.5,69.5 near=0.3
      expect js ctrl.z === 1
      mark on-the-platform
      expect js perched(ctrl)
    `,
  },
};

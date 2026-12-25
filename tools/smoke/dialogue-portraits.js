module.exports = async ({ browser, base, check }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(base + 'index.html?stage=devtest');
  await page.waitForFunction(() => window.__game && window.__game.state === 'play');

  const result = await page.evaluate(async () => {
    const kept = dialogue,
      was = party.slice();
    ensurePortraitArt();
    const waitImg = id =>
      new Promise(ok => {
        const im = PORTRAIT_ART[id];
        if (!im) return ok(false);
        if (im.complete && im.naturalWidth) return ok(true);
        im.onload = () => ok(!!im.naturalWidth);
        im.onerror = () => ok(false);
      });
    await Promise.all(Object.keys(CHARACTER_OUTFIT_TIERS).map(waitImg));
    for (const [storyId, outfit] of [
      ['venor', 'venor'],
      ['nun', 'beatrice'],
    ])
      if (!party.some(m => m.storyId === storyId)) party.push({ ...party[0], storyId, outfit });
    const checks = {
      artKeys: Object.keys(CHARACTER_OUTFIT_TIERS).sort().join(','),
      venor: !!dialoguePortraitSpeaker('venor') && !!speakerPortrait(speakerMember('venor')),
      beatrice: !!dialoguePortraitSpeaker('nun') && !!speakerPortrait(speakerMember('nun')),
      player: !dialoguePortraitSpeaker('player') && !speakerPortrait(speakerMember('player')),
      farmer: !dialoguePortraitSpeaker('farmer'),
      venorArt: speakerPortrait(speakerMember('venor')) instanceof HTMLImageElement,
      beatriceArt: speakerPortrait(speakerMember('nun')) instanceof HTMLImageElement,
    };
    openDialogue(
      [
        { speaker: 'venor', text: 'Hello from the road.' },
        { speaker: 'nun', text: 'Peace, traveler.' },
        { speaker: 'player', text: 'I am here.' },
        { speaker: 'farmer', text: 'Just a villager.' },
      ],
      null
    );
    const measure = async speaker => {
      const B = dialogueBox();
      drawTalkPortraits(B, speaker);
      await new Promise(ok => setTimeout(ok, 400));
      drawTalkPortraits(B, speaker);
      return {
        inset: dialoguePortraitLayout(B, speaker).inset,
        pop: talkPose.lit.get(speaker) || 0,
      };
    };
    const venorLine = await measure('venor'),
      nunLine = await measure('nun'),
      playerLine = await measure('player'),
      farmerLine = await measure('farmer');
    dialogue = kept;
    party.length = 0;
    party.push(...was);
    return { checks, venorLine, nunLine, playerLine, farmerLine };
  });

  check(
    result.checks.artKeys === 'beatrice,venor' &&
      result.checks.venor &&
      result.checks.beatrice &&
      result.checks.player &&
      result.checks.farmer &&
      result.checks.venorArt &&
      result.checks.beatriceArt,
    'private outfits auto-load portrait art; Venor and Beatrice resolve; player and unnamed villagers do not ' +
      JSON.stringify(result.checks)
  );
  check(
    result.venorLine.inset > 40 &&
      result.nunLine.inset > 40 &&
      result.playerLine.inset === 0 &&
      result.farmerLine.inset === 0 &&
      result.venorLine.pop > 0.9,
    'portraits render in the dialogue box with text inset only for pictured speakers ' + JSON.stringify(result)
  );

  const narrow = await browser.newPage({ viewport: { width: 540, height: 540 } });
  await narrow.goto(base + 'index.html?stage=devtest&touch=1');
  await narrow.waitForFunction(() => window.__game && window.__game.state === 'play');
  const touchOk = await narrow.evaluate(() => {
    const kept = dialogue,
      was = party.slice();
    if (!party.some(m => m.storyId === 'nun')) party.push({ ...party[0], storyId: 'nun', outfit: 'beatrice' });
    openDialogue(
      [
        {
          speaker: 'nun',
          text: 'A longer line that should still wrap cleanly beside the portrait frame on a narrow screen without errors.',
        },
      ],
      null
    );
    const B = dialogueBox(),
      lay = dialoguePortraitLayout(B, 'nun');
    drawTalkPortraits(B, 'nun');
    const err = !lay.inset || lay.inset >= B.w - 80;
    dialogue = kept;
    party.length = 0;
    party.push(...was);
    return !err;
  });
  check(touchOk, 'narrow viewport leaves room for wrapped dialogue beside the portrait');
};

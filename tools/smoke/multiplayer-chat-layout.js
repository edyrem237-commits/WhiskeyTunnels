/** Layout checks: session chat must not cover HUD, hints, or touch controls. */

const VIEWPORTS = [
  { name: '1920x1080', width: 1920, height: 1080, touch: false },
  { name: '1366x768', width: 1366, height: 768, touch: false },
  { name: '1024x576', width: 1024, height: 576, touch: false },
  { name: '390x844', width: 390, height: 844, touch: true, portrait: true },
  { name: '844x390', width: 844, height: 390, touch: true, mobile: true },
];

/**
 * @param {{ x: number, y: number, w: number, h: number }} a
 * @param {{ x: number, y: number, w: number, h: number }} b
 */
function overlapArea(a, b) {
  const x1 = Math.max(a.x, b.x),
    y1 = Math.max(a.y, b.y),
    x2 = Math.min(a.x + a.w, b.x + b.w),
    y2 = Math.min(a.y + a.h, b.y + b.h);
  return Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
}

module.exports = async ({ browser, base, check }) => {
  for (const vp of VIEWPORTS) {
    for (const touchSize of vp.touch ? [0.85, 1, 1.15] : [1]) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        hasTouch: !!vp.touch,
        isMobile: !!vp.mobile,
        deviceScaleFactor: vp.touch ? 2 : 1,
      });
      const page = await context.newPage();
      await page.goto(base + '?stage=devtest&noaudio=1');
      await page.waitForFunction(() => window.WT_MP_CHAT && window.WT_DEV);
      const tag = vp.name + (vp.touch ? '@' + touchSize : '');
      const result = await page.evaluate(
        async ({ touchSize: ts }) => {
          const fail = [];
          const overlapArea = (a, b) => {
            const x1 = Math.max(a.x, b.x),
              y1 = Math.max(a.y, b.y),
              x2 = Math.min(a.x + a.w, b.x + b.w),
              y2 = Math.min(a.y + a.h, b.y + b.h);
            return Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
          };
          const unionBox = (a, b) => {
            if (!a) return b;
            if (!b) return a;
            const x = Math.min(a.x, b.x),
              y = Math.min(a.y, b.y),
              x2 = Math.max(a.x + a.w, b.x + b.w),
              y2 = Math.max(a.y + a.h, b.y + b.h);
            return { x, y, w: x2 - x, h: y2 - y };
          };
          const layoutOk = label => {
            mpChatApplyLayout();
            const audit = mpChatLayoutAudit();
            const hard = audit.forbidden.filter(r => !r.soft);
            const collapsed = document.getElementById('mpChat')?.dataset.collapsed === '1';
            let box = audit.chat;
            if (collapsed && audit.toggle) box = audit.toggle;
            else if (audit.toggle && !mpChat.open) box = unionBox(box || audit.toggle, audit.toggle);
            if (!box) return fail.push(label + ': no chat/toggle rect');
            for (const f of hard) {
              if (mpChatRectsOverlap(box, f, 2)) fail.push(label + ': chat over ' + (f.id || '?'));
            }
            const center = audit.forbidden.find(r => r.id === 'center');
            if (center && !touchOn) {
              const area = box.w * box.h;
              if (area && overlapArea(box, center) > area * 0.14) fail.push(label + ': chat covers play center');
            }
            const toggle = document.getElementById('mpChatToggle');
            if (!mpChat.open && toggle && toggle.hidden) fail.push(label + ': chat button hidden while panel closed');
          };
          mpLeaveLobby();
          SET.touchSize = ts;
          if (typeof touchLayout === 'function') touchLayout();
          await window.WT_DEV.load('arena', { cls: 'knight', party: 2 });
          MP.role = 'host';
          MP.mode = 'waves';
          MP.running = true;
          state = 'play';
          menu.style.display = 'none';
          partySize = 2;
          party = [
            makeMember({ cid: 'knight', subclass: 'knight', gender: 'm' }, false),
            makeMember({ cid: 'ranger', subclass: 'ranger', gender: 'm' }, true),
          ];
          ctrl = party[0];
          await mpConnectTransport('loopback', { hubId: 'layout-' + Math.random() });
          MP.slotOfPeer.set('guest-1', 1);
          mpChat.lines.length = 0;
          const long =
            'We need more iron at the eastern gate before the next horde arrives and the wall gives way completely';
          for (let i = 0; i < 32; i++) mpChatPushLine('Knight', long.slice(0, 42) + ' · ' + i, false);
          mpChatPushLine('Ranger', 'On my way — bringing wood and a spare turret', false);
          mpChatSyncChrome();
          layoutOk('closed');
          mpChat.open = true;
          mpChat.unread = 0;
          mpChatSyncChrome();
          layoutOk('open');
          const log0 = document.getElementById('mpChatLog');
          if (log0) log0.style.maxHeight = '96px';
          mpChatApplyLayout();
          const scrollable = log0 && log0.scrollHeight > log0.clientHeight + 4;
          if (!scrollable) fail.push('chat log needs scroll overflow');
          const topBefore = log0.scrollTop;
          log0.scrollTop = log0.scrollHeight;
          if (log0.scrollTop <= topBefore + 1) fail.push('chat log did not scroll');
          const line = document.querySelector('#mpChatLog .mp-chat-line');
          const wraps = line && line.scrollHeight > 20;
          if (!wraps) fail.push('long line does not wrap');
          mpChatClose(true);
          mpChat.open = false;
          mpChat.unread = 0;
          mpChatOnWire('guest-1', { t: 'chat', text: 'Hold the line!', from: 'Ranger' });
          if (mpChat.unread < 1) mpChatPushLine('Ranger', 'Hold the line!', false);
          mpChatSyncChrome();
          layoutOk('after messages');
          const badge = document.getElementById('mpChatBadge');
          if (mpChat.unread < 1) fail.push('unread counter missing');
          if (!badge || badge.hidden || !badge.textContent) fail.push('unread badge missing');
          mpLeaveLobby();
          return { fail, portraitBlocked: touchOn && VH > VW && !!document.getElementById('touchTurn')?.offsetParent };
        },
        { touchSize }
      );
      if (result.portraitBlocked && vp.portrait) {
        check(true, tag + ' portrait shows rotate notice (chat layout skipped)');
      } else {
        check(result.fail.length === 0, tag + (result.fail.length ? ': ' + result.fail.join('; ') : ' layout clear'));
      }
      await context.close();
    }
  }
};

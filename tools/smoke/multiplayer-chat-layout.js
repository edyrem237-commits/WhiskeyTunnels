/** Layout checks: session chat must not cover HUD, hints, or touch controls. */

const VIEWPORTS = [
  { name: '1920x1080', width: 1920, height: 1080, touch: false },
  { name: '1366x768', width: 1366, height: 768, touch: false },
  { name: '1024x576', width: 1024, height: 576, touch: false },
  { name: '390x844', width: 390, height: 844, touch: true, portrait: true },
  { name: '844x390', width: 844, height: 390, touch: true, mobile: true },
];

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
          const scale = () => (typeof pageShrink === 'number' && pageShrink > 0 ? pageShrink : 1);
          /** Real painted box: computed display and size, not the hidden attribute. */
          const painted = el => {
            if (!el) return null;
            const cs = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            if (cs.display === 'none' || cs.visibility === 'hidden' || r.width < 0.5 || r.height < 0.5) return null;
            const s = scale();
            return { x: r.x / s, y: r.y / s, w: r.width / s, h: r.height / s, display: cs.display };
          };
          const hiddenShows = el => {
            if (!el || !el.hasAttribute('hidden')) return false;
            return getComputedStyle(el).display !== 'none';
          };
          const clippedByAncestor = el => {
            if (!el) return null;
            const r = el.getBoundingClientRect();
            if (r.width < 1 || r.height < 1) return 'zero-size';
            let p = el.parentElement;
            while (p && p !== document.documentElement) {
              const cs = getComputedStyle(p);
              const clips = v => v === 'hidden' || v === 'clip';
              if (clips(cs.overflowX) || clips(cs.overflowY) || clips(cs.overflow)) {
                const pr = p.getBoundingClientRect();
                if (
                  r.bottom > pr.bottom + 1.5 ||
                  r.top < pr.top - 1.5 ||
                  r.right > pr.right + 1.5 ||
                  r.left < pr.left - 1.5
                ) {
                  return '#' + (p.id || p.className || 'anon');
                }
              }
              p = p.parentElement;
            }
            if (r.bottom > innerHeight + 2 || r.right > innerWidth + 2 || r.top < -2 || r.left < -2) return 'viewport';
            return null;
          };
          const lineCut = (line, log) => {
            const lr = line.getBoundingClientRect();
            const gr = log.getBoundingClientRect();
            const cs = getComputedStyle(log);
            const scale = log.offsetHeight ? gr.height / log.offsetHeight : 1;
            const clip = {
              top: gr.top + (parseFloat(cs.paddingTop) || 0) * scale,
              bottom: gr.bottom - (parseFloat(cs.paddingBottom) || 0) * scale,
            };
            const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
            const rects = [];
            let node;
            while ((node = walker.nextNode())) {
              if (!node.nodeValue || !String(node.nodeValue).trim()) continue;
              const range = document.createRange();
              range.selectNodeContents(node);
              for (const r of range.getClientRects()) {
                if (r.height >= 4 && r.width >= 2) rects.push(r);
              }
            }
            if (!rects.length) {
              const vis = Math.min(lr.bottom, clip.bottom) - Math.max(lr.top, clip.top);
              if (vis <= 0.5) return false;
              return vis < lr.height - 2 && lr.height > 8;
            }
            return rects.some(r => {
              const vis = Math.min(r.bottom, clip.bottom) - Math.max(r.top, clip.top);
              if (vis <= 0.5) return false;
              return vis < r.height - 1.5;
            });
          };
          const inputShowsTwenty = input => {
            if (!input) return false;
            const cs = getComputedStyle(input);
            const probe = document.createElement('span');
            probe.style.cssText =
              'position:absolute;left:-9999px;top:0;white-space:pre;visibility:hidden;font:' + cs.font;
            probe.textContent = '0'.repeat(20);
            document.body.append(probe);
            const need = probe.offsetWidth;
            probe.remove();
            const pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
            return input.clientWidth - pad >= need - 2;
          };
          const chrome = () => ({
            root: document.getElementById('mpChat'),
            log: document.getElementById('mpChatLog'),
            compose: document.getElementById('mpChatCompose'),
            input: document.getElementById('mpChatInput'),
            send: document.getElementById('mpChatSend'),
            toggle: document.getElementById('mpChatToggle'),
            badge: document.getElementById('mpChatBadge'),
            close: document.getElementById('mpChatCloseBtn'),
          });
          const assertGone = (label, el, name) => {
            if (hiddenShows(el))
              fail.push(label + ': #' + name + ' hidden but display=' + getComputedStyle(el).display);
            if (painted(el)) fail.push(label + ': #' + name + ' still painted');
          };
          const chromeHidden = label => {
            const c = chrome();
            assertGone(label, c.root, 'mpChat');
            assertGone(label, c.compose, 'mpChatCompose');
            assertGone(label, c.toggle, 'mpChatToggle');
            assertGone(label, c.badge, 'mpChatBadge');
            assertGone(label, c.close, 'mpChatCloseBtn');
            if (painted(c.input) || painted(c.send) || painted(c.log)) fail.push(label + ': chat parts still painted');
            if (typeof mpChatSessionActive === 'function' && mpChatSessionActive())
              fail.push(label + ': session flagged active');
          };
          const partsOk = label => {
            void document.body.offsetHeight;
            mpChat.layoutKey = '';
            mpChatApplyLayout();
            const c = chrome();
            const open = !!mpChat.open;
            const logBox = painted(c.log);
            const composeBox = painted(c.compose);
            const inputBox = painted(c.input);
            const sendBox = painted(c.send);
            const toggleBox = painted(c.toggle);
            if (hiddenShows(c.compose))
              fail.push(label + ': compose hidden but display=' + getComputedStyle(c.compose).display);
            if (hiddenShows(c.toggle))
              fail.push(label + ': toggle hidden but display=' + getComputedStyle(c.toggle).display);
            if (!open) {
              if (composeBox) fail.push(label + ': compose painted while closed');
              if (inputBox) fail.push(label + ': input painted while closed');
              if (sendBox) fail.push(label + ': send painted while closed');
            } else {
              if (!composeBox) fail.push(label + ': compose missing while open');
              if (!inputBox) fail.push(label + ': input missing while open');
              if (!sendBox) fail.push(label + ': send missing while open');
              const clipIn = clippedByAncestor(c.input);
              const clipSend = clippedByAncestor(c.send);
              if (clipIn) fail.push(label + ': input clipped by ' + clipIn);
              if (clipSend) fail.push(label + ': send clipped by ' + clipSend);
              if (touchOn && state === 'play' && !inputShowsTwenty(c.input))
                fail.push(label + ': input narrower than 20 characters');
              if (c.log && c.log.scrollHeight > c.log.clientHeight + 4) {
                const topBefore = c.log.scrollTop;
                c.log.scrollTop = c.log.scrollHeight;
                if (c.log.scrollTop <= topBefore + 1) fail.push(label + ': chat log did not scroll');
              }
            }
            if (!touchOn) {
              if (toggleBox) fail.push(label + ': desktop paints Chat button');
            } else if (open) {
              if (toggleBox) fail.push(label + ': touch Chat button painted while open');
            } else if (!toggleBox) {
              fail.push(label + ': touch Chat button missing while closed');
            }
            if (toggleBox && logBox && overlapArea(toggleBox, logBox) > 8)
              fail.push(label + ': Chat button overlaps messages');
            if (toggleBox && composeBox && overlapArea(toggleBox, composeBox) > 8)
              fail.push(label + ': Chat button overlaps compose');
            if (toggleBox && inputBox && overlapArea(toggleBox, inputBox) > 8)
              fail.push(label + ': Chat button overlaps input');
            if (c.log) {
              for (const line of c.log.querySelectorAll('.mp-chat-line')) {
                if (lineCut(line, c.log)) fail.push(label + ': message line is cut in half');
              }
            }
            if (state === 'menu' && c.root && painted(c.log)) {
              const r = c.log.getBoundingClientRect();
              const restore = [c.root, c.log].map(el => {
                const v = el.style.pointerEvents;
                el.style.pointerEvents = 'auto';
                return [el, v];
              });
              const hit = document.elementFromPoint(r.x + Math.min(24, r.width / 2), r.y + Math.min(10, r.height / 2));
              restore.forEach(([el, v]) => {
                el.style.pointerEvents = v;
              });
              if (hit && !c.root.contains(hit) && hit !== c.toggle && !c.toggle?.contains(hit)) {
                fail.push(label + ': chat covered by #' + (hit.id || hit.className || hit.tagName));
              }
              const dock = document.getElementById('mpChatDock');
              if (!dock || !dock.contains(c.root)) fail.push(label + ': lobby chat not in dock');
            }
            let box = painted(c.root);
            if (toggleBox) box = unionBox(box, toggleBox);
            if (composeBox) box = unionBox(box, composeBox);
            const peeking = typeof mpChatPeeking === 'function' ? mpChatPeeking() : true;
            if (state === 'play' && !open && !peeking && touchOn && logBox)
              fail.push(label + ': log painted while idle');
            if (!box) {
              if (state === 'play' && !open && !touchOn && !peeking) return;
              return fail.push(label + ': no painted chat');
            }
            const forbidden = typeof mpChatForbiddenRects === 'function' ? mpChatForbiddenRects() : [];
            for (const f of forbidden.filter(r => !r.soft)) {
              if (mpChatRectsOverlap(box, f, 2)) fail.push(label + ': chat over ' + (f.id || '?'));
            }
            if (state === 'play' && party && party.length) {
              const want = party.length;
              const rows = typeof rosterCards !== 'undefined' && rosterCards ? rosterCards.length : 0;
              if (rows && rows !== want) fail.push(label + ': roster rows ' + rows + ' want ' + want);
              const roster = forbidden.find(r => r.id === 'roster');
              if (!roster) fail.push(label + ': missing roster keep-out');
              else if (roster.h < want * 28) fail.push(label + ': roster keep-out too short for ' + want + ' rows');
              const player = forbidden.find(r => r.id === 'player');
              if (player && mpChatRectsOverlap(box, player, 8)) fail.push(label + ': chat over player');
            }
            const center = forbidden.find(r => r.id === 'center');
            if (center && !touchOn) {
              const area = box.w * box.h;
              if (area && overlapArea(box, center) > area * 0.14) fail.push(label + ': chat covers play center');
            }
          };

          SET.touchSize = ts;
          if (typeof touchLayout === 'function') touchLayout();
          if (typeof mpChatSyncChrome === 'function') mpChatSyncChrome();
          chromeHidden('menu');

          await window.WT_DEV.load('arena', { cls: 'knight', party: 1 });
          MP.role = null;
          MP.running = false;
          state = 'play';
          menu.style.display = 'none';
          if (typeof mpChatSyncChrome === 'function') mpChatSyncChrome();
          chromeHidden('solo');

          const rotateOn = () => {
            const el = document.getElementById('touchTurn');
            if (!el) return false;
            const cs = getComputedStyle(el);
            return cs.display !== 'none' && el.offsetWidth > 8 && el.offsetHeight > 8;
          };
          if (rotateOn()) {
            chromeHidden('portrait overlay');
            return { fail, portraitBlocked: true };
          }

          MP.role = 'host';
          MP.mode = 'waves';
          MP.running = true;
          partySize = 4;
          party = [
            makeMember({ cid: 'knight', subclass: 'knight', gender: 'm' }, false),
            makeMember({ cid: 'ranger', subclass: 'ranger', gender: 'm' }, true),
            makeMember({ cid: 'mage', subclass: 'mage', gender: 'm' }, true),
            makeMember({ cid: 'barbarian', subclass: 'barbarian', gender: 'm' }, true),
          ];
          ctrl = party[0];
          if (typeof drawRoster === 'function') drawRoster();
          if (typeof banner === 'function') banner('DEV TEST STAGE', '#7fe3ff');
          await mpConnectTransport('loopback', { hubId: 'layout-' + Math.random() });
          mpChat.lines.length = 0;
          mpChat.peekUntil = 0;
          mpChat.unread = 0;
          mpChatSyncChrome();
          partsOk('closed idle');
          const long =
            'We need more iron at the eastern gate before the next horde arrives and the wall gives way completely';
          const boxVisible = (r, box) =>
            r.right > box.left + 1 && r.left < box.right - 1 && r.bottom > box.top + 1 && r.top < box.bottom - 1;
          const textBox = (node, from, to) => {
            const range = document.createRange();
            range.setStart(node, from);
            range.setEnd(node, to);
            return range.getBoundingClientRect();
          };
          mpChatPushLine('Knight', long, false);
          mpChatSyncChrome();
          partsOk('closed peek');
          if (touchOn && state === 'play') {
            const logEl = document.getElementById('mpChatLog');
            const peekLine = logEl && logEl.querySelector('.mp-chat-line');
            const who = peekLine && peekLine.querySelector('strong');
            const body = peekLine && [...peekLine.childNodes].find(n => n.nodeType === 3);
            const logBox = logEl && logEl.getBoundingClientRect();
            if (!peekLine || !who || !body || !logBox) fail.push('closed peek: missing preview line');
            else {
              if (!boxVisible(who.getBoundingClientRect(), logBox)) fail.push('closed peek: sender not visible');
              const n = body.textContent.length;
              if (n >= 6 && !boxVisible(textBox(body, 0, 6), logBox))
                fail.push('closed peek: start of message not visible');
              if (n >= 12 && boxVisible(textBox(body, n - 8, n), logBox) && !boxVisible(textBox(body, 0, 6), logBox))
                fail.push('closed peek: shows the tail of the message');
              const cs = getComputedStyle(peekLine);
              if (cs.whiteSpace !== 'nowrap') fail.push('closed peek: preview wraps instead of ellipsis');
              if (peekLine.scrollWidth > peekLine.clientWidth + 2 && cs.textOverflow !== 'ellipsis')
                fail.push('closed peek: long preview has no ellipsis');
            }
            const badge = document.getElementById('mpChatBadge');
            if (mpChat.unread < 1) fail.push('closed peek: unread counter missing');
            if (!badge || badge.hidden || !String(badge.textContent || '').trim())
              fail.push('closed peek: unread badge missing');
          }
          mpChatPushLine('Ranger', 'On my way — bringing wood and a spare turret', false);
          mpChatPushLine('Mage', 'Frost on the left lane, then we fall back to the palisade', false);
          mpChatSyncChrome();
          mpChat.peekUntil = 0;
          mpChatSyncChrome();
          partsOk('closed faded');
          mpChatOpen(false);
          partsOk('open');
          const line = document.querySelector('#mpChatLog .mp-chat-line');
          const wraps = line && line.scrollHeight > 20;
          if (!wraps) fail.push('long line does not wrap');
          mpChatClose(true);
          mpChatOnWire('guest-1', { t: 'chat', text: 'Hold the line!', from: 'Ranger' });
          partsOk('after messages');

          state = 'menu';
          menu.style.display = '';
          if (typeof menuScreenMp === 'function') menuScreenMp('multiplayer');
          mpUi.linked = true;
          mpChat.lines.length = 0;
          mpChatPushLine('Knight', long, false);
          mpChatPushLine('Ranger', long, false);
          mpChatPushLine('Mage', 'This message is also long enough to wrap across two lines in the lobby log', false);
          mpChatPushLine('Barbarian', 'Ready when you are — say the word and we start', false);
          mpChatSyncChrome();
          partsOk('lobby closed');
          mpChatOpen(false);
          partsOk('lobby open');
          mpChatClose(true);

          mpLeaveLobby();
          state = 'menu';
          menu.style.display = '';
          if (typeof menuScreenMp === 'function') menuScreenMp('home');
          mpChatSyncChrome();
          chromeHidden('menu after leave');
          return { fail, portraitBlocked: false };
        },
        { touchSize }
      );
      if (result.portraitBlocked) {
        check(
          result.fail.length === 0,
          tag +
            (result.fail.length
              ? ' portrait menu/solo: ' + result.fail.join('; ')
              : ' portrait rotate notice; menu/solo chat hidden')
        );
      } else {
        check(result.fail.length === 0, tag + (result.fail.length ? ': ' + result.fail.join('; ') : ' layout clear'));
      }
      await context.close();
    }
  }
};

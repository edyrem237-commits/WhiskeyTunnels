--!strict
-- HUD rules with no Roblox objects: who the screen flash follows, and what each party card shows after ~.
-- The belt order is the web hotbar plus the approved XP strip: Stamina, Health, then XP (thinner than Health).

local HudView = {}

-- Full-screen hurt flash is only for the body you hold (web `ctrl`). A parked Knight still flashes on his own card.
function HudView.screenFlash(hurtId: number, pilotId: number): boolean
	return hurtId == pilotId
end

-- Damage numbers use the "self" style for the body you hold, not the original Knight UserId.
-- Old client used `hurtId ~= me.UserId`, so after ~ a parked Knight still looked like your hits.
function HudView.hurtNumberOther(hurtId: number, _userId: number, pilotId: number): boolean
	return hurtId ~= pilotId
end

-- Floating numbers on a zombie: "self" style only when the body you hold dealt the blow.
function HudView.dealtNumberOther(byId: number, pilotId: number): boolean
	return byId ~= pilotId
end

-- Parry / level-up / downed copy, riposte window, hurt sound-as-you: the body you hold, not UserId.
-- The class the spell wheel and casting go by. A Mage, Cleric or Nun picked on the menu plays the body the server calls the
-- Knight, so the subclass says what they are.
function HudView.casterClass(cls: any, sub: any): any
	if sub == "cleric" or sub == "nun" then
		return "cleric"
	end
	return if sub == "mage" then "mage" else cls
end

function HudView.mineFeel(id: number, pilotId: number): boolean
	return id == pilotId
end

-- Web knightRiposteOpen: Knight, window still open, stunned target still up.
function HudView.knightRiposteOpen(className: string?, windowLeft: number, targetHp: number?, targetStun: number?): boolean
	return className == "knight" and windowLeft > 0 and (targetHp or 1) > 0 and (targetStun or 1) > 0
end

-- Web drawRiposteWindowCue: pulse 0.7+0.3*sin(time*7), ring alpha 0.35*pulse, radius 18+pulse*4.
function HudView.riposteRing(t: number): (number, number, number)
	local pulse = 0.7 + 0.3 * math.sin(t * 7)
	return pulse, 0.35 * pulse, 18 + pulse * 4
end

-- Web drawKnightExecutionPrompts: `[key] EXECUTION` in #e14b4b.
function HudView.executionPrompt(key: string, touch: boolean): string
	return "[" .. (if touch then "EXECUTE" else key) .. "] EXECUTION"
end

-- Web js/60-touch.js show('execution', play && isGalvanianKnight): pad stays up for the Knight,
-- not only when a target is in range. Label is Execute; the world prompt uses EXECUTE.
function HudView.executeTouchVisible(touch: boolean, className: string?): boolean
	return touch and className == "knight"
end

function HudView.executePadLabel(): string
	return "EXECUTE"
end

-- 8a4ce51 init.client: `Hud.number(..., id ~= me.UserId)`. After ~ onto a companion this
-- paints every parked-Knight hit as yours. Tests assert the current rule disagrees.
function HudView.hurtNumberOther_8a4ce51(hurtId: number, userId: number, _pilotId: number): boolean
	return hurtId ~= userId
end

-- 8a4ce51 zombie numbers: `by ~= me.UserId`. After ~ the mage you hold looks like someone else.
function HudView.dealtNumberOther_8a4ce51(byId: number, userId: number, _pilotId: number): boolean
	return byId ~= userId
end

export type MemberSnap = {
	id: number,
	name: string,
	class: string,
	hp: number,
	maxHp: number,
	stamina: number,
	maxStamina: number,
	mana: number,
	maxMana: number,
	xp: number,
	level: number,
	infection: number,
	down: number?,
	dead: boolean,
	hit: boolean?,
}

export type CardView = {
	id: number,
	name: string,
	class: string,
	selected: boolean,
	showBars: boolean,
	label: string,
	health: number,
	stamina: number,
	mana: number,
	showMana: boolean,
	xp: number,
	level: number,
	infection: number,
	down: number?,
	dead: boolean,
	stroke: string,
	tall: number,
}

export type BeltView = {
	order: { string },
	healthShare: number,
	staminaShare: number,
	xpShare: number,
	manaShare: number,
	showMana: boolean,
	infectionShare: number,
	showInfection: boolean,
}

function HudView.beltOrder(): { string }
	return { "stamina", "health", "xp" }
end

function HudView.belt(m: MemberSnap): BeltView
	return {
		order = HudView.beltOrder(),
		healthShare = if m.maxHp > 0 then math.clamp(m.hp / m.maxHp, 0, 1) else 0,
		staminaShare = if m.maxStamina > 0 then math.clamp(m.stamina / m.maxStamina, 0, 1) else 0,
		xpShare = math.clamp(m.xp, 0, 1),
		manaShare = if m.maxMana > 0 then math.clamp(m.mana / m.maxMana, 0, 1) else 0,
		showMana = m.maxMana > 0,
		infectionShare = math.clamp(m.infection / 100, 0, 1),
		showInfection = m.infection > 0 and not m.dead,
	}
end

-- Pixel layout of the belt: XP finishes, then a gap, then the 160×58 slots. Infection grows the panel.
export type BeltLayout = {
	barsY: number,
	barsH: number,
	xpBottom: number,
	slotsY: number,
	slotH: number,
	beltH: number,
	pad: number,
	manaW: number,
}

function HudView.beltLayout(showMana: boolean, showInfect: boolean): BeltLayout
	local barRow, xpRow, infectRow, pad, slotH = 21, 12, 21, 10, 58
	local barsY = 18
	local barsH = barRow * 2 + xpRow + (if showInfect then infectRow else 0)
	local xpBottom = barsY + barRow * 2 + xpRow
	local slotsY = barsY + barsH + pad
	return {
		barsY = barsY,
		barsH = barsH,
		xpBottom = xpBottom,
		slotsY = slotsY,
		slotH = slotH,
		beltH = slotsY + slotH,
		pad = pad,
		manaW = if showMana then 68 else 0,
	}
end

-- Each card is that member's own vitals. Never copy the piloted body onto the original Knight's row.
function HudView.partyCards(members: { MemberSnap }, pilotId: number): { CardView }
	local out: { CardView } = {}
	for _, m in members do
		local selected = m.id == pilotId
		local health = if m.maxHp > 0 then math.clamp(m.hp / m.maxHp, 0, 1) else 0
		local low = health < 0.25 and not m.dead
		local hit = m.hit == true and not m.dead
		table.insert(out, {
			id = m.id,
			name = m.name,
			class = m.class,
			selected = selected,
			showBars = not selected,
			label = if selected then "◆ " .. m.name else m.name,
			health = health,
			stamina = if m.maxStamina > 0 then math.clamp(m.stamina / m.maxStamina, 0, 1) else 0,
			mana = if m.maxMana > 0 then math.clamp(m.mana / m.maxMana, 0, 1) else 0,
			showMana = m.maxMana > 0 and not selected,
			xp = math.clamp(m.xp, 0, 1),
			level = m.level,
			infection = m.infection,
			down = m.down,
			dead = m.dead,
			-- Hit flash sits on top of the low-HP edge so the blow that puts them down still reads (web drawRowFlash).
			stroke = if hit then "hit" elseif low then "warn" elseif selected then "selected" else "idle",
			tall = if selected then 40 else 52,
		})
	end
	return out
end

-- Web js/43-downed.js drawDowned: REVIVING n% while held, else HOLD F: REVIVE or DOWN plus the clock.
function HudView.reviveHint(held: boolean, share: number, downLeft: number, near: boolean, key: string): string
	if held then
		return "REVIVING " .. math.floor(math.clamp(share, 0, 1) * 100) .. "%"
	end
	local who = if near then "HOLD " .. key .. ": REVIVE" else "DOWN"
	return who .. " · " .. math.ceil(math.max(0, downLeft)) .. "s"
end

-- Held lift uses a bigger bar than the idle clock row (web 92×9, then "bigger" while REVIVING).
function HudView.reviveBar(held: boolean): (number, number)
	return if held then 120 else 92, if held then 12 else 9
end

function HudView.slotArt(class: string, index: number): string
	return `slot_{class}_{index}`
end

function HudView.idlePic(class: string): string
	if class == "" or class == "knight" then
		return "idle_0"
	end
	return `{class}_idle_0`
end

function HudView.waveLabel(wave: number): string
	if wave == 0 then
		return "Zombie Waves"
	end
	return `Wave {wave}`
end

-- Gold XP on a party card: inset from the bottom edge, left-aligned with Health/Stamina.
export type CardXpLayout = { x: number, y: number, right: number, h: number, pad: number }

-- ScreenGui uses IgnoreGuiInset, so y=0 is the top of the screen (under CoreGui).
-- GetGuiInset is screen pixels; Hud applies UIScale, so divide by guiScale or the
-- cards sit under the menu/chat buttons (Studio: scale 0.65 × 66px = 43px).
function HudView.partyTop(insetY: number, guiScale: number?): number
	local s = guiScale or 1
	if s < 0.05 then
		s = 1
	end
	return math.max(insetY, 58) / s + 8
end

function HudView.cardXpLayout(tall: number): CardXpLayout
	local h, pad = 2, 4
	return {
		x = 42,
		y = tall - h - pad,
		right = 50,
		h = h,
		pad = pad,
	}
end

-- Pixel rects of the rest-phase picker vs wave slate, skip, party cards, and build chip.
-- Hud.luau must keep these numbers. Tests fail if a button sits under another tile.
export type Rect = { x: number, y: number, w: number, h: number }

function HudView.rect(x: number, y: number, w: number, h: number): Rect
	return { x = x, y = y, w = w, h = h }
end

function HudView.overlap(a: Rect, b: Rect): boolean
	return a.x < b.x + b.w and b.x < a.x + a.w and a.y < b.y + b.h and b.y < a.y + a.h
end

function HudView.waveBoxRect(vw: number, _vh: number): Rect
	return HudView.rect(vw - 12 - 280, 12, 280, 72)
end

function HudView.skipRect(vw: number, _vh: number): Rect
	return HudView.rect(vw - 12 - 148, 90, 148, 30)
end

-- Right-aligned under Skip so party cards on the left and the wave slate never cover it.
function HudView.mapBarRect(vw: number, _vh: number): Rect
	return HudView.rect(vw - 12 - 510, 128, 510, 36)
end

function HudView.buildChipRect(vw: number, _vh: number): Rect
	return HudView.rect(vw * 0.5 - 210, 12, 420, 36)
end

function HudView.partyRect(_vw: number, _vh: number): Rect
	return HudView.rect(12, HudView.partyTop(0), 220, 220)
end

-- Three stacked Play buttons on the boot menu (Waves, Islands, Dungeons).
function HudView.menuPlayRect(index: number, vw: number, _vh: number): Rect
	local y = 132 + (index - 1) * 52
	return HudView.rect(vw * 0.5 - 160, y, 320, 44)
end

function HudView.reviveButtonRect(): Rect
	-- Inside the 400×300 offer board, anchored at the bottom.
	return HudView.rect(80, 300 - 58 - 36, 240, 36)
end

function HudView.againButtonRect(offer: boolean): Rect
	local h = if offer then 300 else 250
	return HudView.rect(125, h - 14 - 36, 150, 36)
end

function HudView.pickerClear(vw: number, vh: number): boolean
	local mapBar = HudView.mapBarRect(vw, vh)
	local wave = HudView.waveBoxRect(vw, vh)
	local skip = HudView.skipRect(vw, vh)
	local party = HudView.partyRect(vw, vh)
	if HudView.overlap(mapBar, wave) or HudView.overlap(mapBar, skip) or HudView.overlap(mapBar, party) then
		return false
	end
	if HudView.overlap(HudView.reviveButtonRect(), HudView.againButtonRect(true)) then
		return false
	end
	for i = 1, 3 do
		for j = i + 1, 3 do
			if HudView.overlap(HudView.menuPlayRect(i, vw, vh), HudView.menuPlayRect(j, vw, vh)) then
				return false
			end
		end
	end
	return true
end

return HudView

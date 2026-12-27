--!strict
-- HUD rules with no Roblox objects: who the screen flash follows, and what each party card shows after ~.
-- The belt order is the web hotbar plus the approved XP strip: Stamina, Health, then XP (thinner than Health).

local HudView = {}

-- Full-screen hurt flash is only for the body you hold (web `ctrl`). A parked Knight still flashes on his own card.
function HudView.screenFlash(hurtId: number, pilotId: number): boolean
	return hurtId == pilotId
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
			stroke = if low then "warn" elseif hit then "hit" elseif selected then "selected" else "idle",
			tall = if selected then 40 else 52,
		})
	end
	return out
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

-- ScreenGui uses IgnoreGuiInset, so y=0 is under the Roblox menu/chat buttons. Sit below that band.
function HudView.partyTop(insetY: number): number
	return math.max(insetY, 58) + 8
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

return HudView

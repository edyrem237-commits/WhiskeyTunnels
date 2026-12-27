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

-- Each card is that member's own vitals. Never copy the piloted body onto the original Knight's row.
function HudView.partyCards(members: { MemberSnap }, pilotId: number): { CardView }
	local out: { CardView } = {}
	for _, m in members do
		local selected = m.id == pilotId
		local health = if m.maxHp > 0 then math.clamp(m.hp / m.maxHp, 0, 1) else 0
		local hurt = health < 0.25 and not m.dead
		local tall = if selected and not hurt then 112 else 132
		table.insert(out, {
			id = m.id,
			name = m.name,
			class = m.class,
			selected = selected,
			showBars = not selected or hurt,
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
			stroke = if hurt then "warn" elseif selected then "selected" else "idle",
			tall = tall,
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

return HudView

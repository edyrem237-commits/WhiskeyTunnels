--!strict
-- Kind-keyed doll pooling. DollDraw.body and CLI parity tests call this so a
-- performance pass on Panels (pre-warm, BulkMoveTo) still hits the same bind
-- rules: hair never occupies a weapon key, unused keys park.
local SpriteKind = require("./SpriteKind")
local WeaponPose = require("./WeaponPose")

local DrawPool = {}

export type Layer = {
	kind: string,
	pic: string,
	px: number?,
	py: number?,
	angle: number?,
	sx: number?,
	sy: number?,
	z: number?,
	ox: number?,
	oy: number?,
	alpha: number?,
	tint: { number }?,
}

export type Hooks<T> = {
	take: (owner: string, key: string) -> T,
	show: (slot: T, layer: Layer, owner: string, key: string) -> (),
	hide: (slot: T) -> (),
}

function DrawPool.keyOf(kind: string, smearN: number): (string, number)
	if kind == "smear" then
		return "smear:" .. (smearN + 1), smearN + 1
	end
	return kind, smearN
end

function DrawPool.ownerOf(kind: string): string
	return SpriteKind.ofLayer(kind)
end

function DrawPool.apply<T>(byKey: { [string]: T }, layers: { Layer }, hooks: Hooks<T>): (string, { { key: string, owner: string, layer: Layer, slot: T } })
	local used: { [string]: boolean } = {}
	local smearN = 0
	local order = ""
	local shown = {}
	for _, layer in layers do
		local key
		key, smearN = DrawPool.keyOf(layer.kind, smearN)
		used[key] = true
		order ..= key .. "\n"
		local owner = DrawPool.ownerOf(layer.kind)
		local p = byKey[key]
		if not p then
			p = hooks.take(owner, key)
			byKey[key] = p
		end
		local weaponish = string.find(layer.kind, "weapon", 1, true) ~= nil
		if weaponish and not WeaponPose.picOk(layer.pic) then
			hooks.hide(p)
			continue
		end
		hooks.show(p, layer, owner, key)
		table.insert(shown, { key = key, owner = owner, layer = layer, slot = p })
	end
	for key, p in byKey do
		if not used[key] then
			hooks.hide(p)
		end
	end
	return order, shown
end

return DrawPool

--!strict
-- Appearance: gender, hair, face, beard as layered atlas pics (js/49-looks.js, js/19-*.js, js/24-clothes.js feminine()).
local Atlas = require("./data/Atlas")
local Pose = require("./Pose")

local Looks = {}

Looks.hairDefault = { Male = "m_spiky", Female = "f_twintails" }
Looks.mouthDefault = { Male = "m_default", Female = "f_default" }
Looks.eyesDefault = { Male = "m_default", Female = "f_default" }

export type Look = {
	gender: string,
	hair: string,
	hairColor: string?,
	eyes: string?,
	mouth: string?,
	beard: string?,
	mustache: string?,
}

function Looks.blank(gender: string?): Look
	local g = gender or "Male"
	return {
		gender = g,
		hair = Looks.hairDefault[g] or "m_spiky",
		eyes = Looks.eyesDefault[g],
		mouth = Looks.mouthDefault[g],
		beard = "none",
		mustache = "none",
	}
end

function Looks.feminine(o: Look): boolean
	return o.gender == "Female" or (o.gender ~= "Male" and string.sub(o.hair or "", 1, 2) == "f_")
end

local function listed(prefix: string): { string }
	local ids, had = {}, {}
	for name in Atlas.pics do
		local id = string.match(name, `^{prefix}(.+)_0$`) or string.match(name, `^{prefix}(.+)$`)
		if id and not had[id] then
			had[id] = true
			table.insert(ids, id)
		end
	end
	table.sort(ids)
	return ids
end

function Looks.hairs(): { string }
	local ids = listed("hair_")
	if #ids == 0 then
		return { "m_spiky", "f_twintails" }
	end
	return ids
end

function Looks.beards(): { string }
	local ids = listed("beard_")
	if not table.find(ids, "none") then
		table.insert(ids, 1, "none")
	end
	return ids
end

function Looks.eyes(): { string }
	local ids = listed("eyes_")
	for _, id in { "m_default", "f_default" } do
		if not table.find(ids, id) then
			table.insert(ids, 1, id)
		end
	end
	return ids
end

function Looks.mouths(): { string }
	local ids = listed("mouth_")
	for _, id in { "m_default", "f_default" } do
		if not table.find(ids, id) then
			table.insert(ids, 1, id)
		end
	end
	return ids
end

function Looks.bodyPrefix(className: string?, feminine: boolean): string
	local p = Pose.prefix(className)
	if feminine then
		local f = "f" .. p
		if Pose.has(f .. "idle_0") or Pose.has(f .. "idle_2") then
			return f
		end
	end
	return p
end

function Looks.pic(kind: string, id: string, dir: number): string?
	if id == "" or id == "none" then
		return nil
	end
	local d = dir // 1 % 8
	local names = {
		`{kind}_{id}_{d}`,
		`{kind}_{id}_{d - d % 2}`,
		`{kind}_{id}_0`,
	}
	if kind == "armor" then
		table.insert(names, `armor_{d}`)
		table.insert(names, `armor_{d - d % 2}`)
	end
	for _, name in names do
		if Pose.has(name) then
			return name
		end
	end
	return nil
end

function Looks.encode(o: Look): string
	return table.concat({ o.gender, o.hair or "", o.eyes or "", o.mouth or "", o.beard or "none", o.mustache or "none" }, ",")
end

function Looks.decode(s: string?): Look
	if type(s) ~= "string" or s == "" then
		return Looks.blank("Male")
	end
	local p = string.split(s, ",")
	local g = p[1] or "Male"
	local look = Looks.blank(g)
	look.hair = if p[2] and p[2] ~= "" then p[2] else look.hair
	look.eyes = if p[3] and p[3] ~= "" then p[3] else look.eyes
	look.mouth = if p[4] and p[4] ~= "" then p[4] else look.mouth
	look.beard = p[5] or "none"
	look.mustache = p[6] or "none"
	return look
end

function Looks.cycle(list: { string }, cur: string?, dir: number): string
	if #list == 0 then
		return cur or ""
	end
	local at = 1
	for i, id in list do
		if id == cur then
			at = i
			break
		end
	end
	return list[(at - 1 + dir) % #list + 1]
end

return Looks

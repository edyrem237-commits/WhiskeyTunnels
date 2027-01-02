--!strict
-- Rebindable keys (web js/23-keymap.js). Actions match the Roblox client; WASD stay move.
local Keys = {}

export type Bind = { action: string, label: string, key: string, locked: boolean? }

local DEFAULT: { Bind } = {
	{ action = "sprint", label = "Sprint", key = "LeftShift" },
	{ action = "crouch", label = "Crouch / slide", key = "C" },
	{ action = "jump", label = "Jump", key = "Space", locked = true },
	{ action = "help", label = "Interact", key = "F" },
	{ action = "ability", label = "Ability / spell wheel", key = "E" },
	{ action = "path", label = "Ranger: Kick Off", key = "Y" },
	{ action = "execution", label = "Knight: Execution", key = "Semicolon" },
	{ action = "ultimate", label = "Ultimate / glyphs", key = "Q" },
	{ action = "satchel", label = "Satchel", key = "Tab" },
	{ action = "pack", label = "Cycle satchel weapon", key = "I" },
	{ action = "build", label = "Build", key = "B" },
	{ action = "skills", label = "Skill tree", key = "U" },
	{ action = "light", label = "Light: torch or mage light", key = "L" },
	{ action = "skip", label = "Skip / start wave", key = "N" },
	{ action = "switch", label = "Switch member", key = "Backquote" },
	{ action = "reload", label = "Reload / rotate", key = "R" },
	{ action = "prime", label = "Prime / ram", key = "G" },
	{ action = "dump", label = "Dump charge", key = "X" },
	{ action = "bayonet", label = "Bayonet", key = "V" },
	{ action = "map", label = "Keyboard map", key = "K" },
	{ action = "bandage", label = "Bandage", key = "Z" },
}

local draft: { Bind } = table.clone(DEFAULT)

local function copy(src: { Bind }): { Bind }
	local out = {}
	for _, b in src do
		table.insert(out, { action = b.action, label = b.label, key = b.key, locked = b.locked })
	end
	return out
end

draft = copy(DEFAULT)

function Keys.defaults(): { Bind }
	return copy(DEFAULT)
end

function Keys.list(): { Bind }
	return draft
end

function Keys.pretty(key: string): string
	if key == "Semicolon" then
		return ";"
	elseif key == "Quoted" then
		return "'"
	elseif key == "Comma" then
		return ","
	end
	return key
end

function Keys.keyOf(action: string): string
	for _, b in draft do
		if b.action == action then
			return b.key
		end
	end
	return ""
end

function Keys.actionOf(key: string): string?
	for _, b in draft do
		if b.key == key then
			return b.action
		end
	end
	return nil
end

function Keys.bind(action: string, key: string): boolean
	local mine: Bind? = nil
	for _, b in draft do
		if b.action == action then
			mine = b
			break
		end
	end
	if not mine or mine.locked then
		return false
	end
	for _, b in draft do
		if b.key == key and b.action ~= action and not b.locked then
			b.key = mine.key
			break
		end
	end
	mine.key = key
	return true
end

function Keys.reset()
	draft = copy(DEFAULT)
end

local KNOWN_ACTION: { [string]: boolean } = {}
for _, b in DEFAULT do
	KNOWN_ACTION[b.action] = true
end

local KNOWN_KEY: { [string]: boolean } = {
	LeftShift = true,
	RightShift = true,
	LeftControl = true,
	RightControl = true,
	LeftAlt = true,
	RightAlt = true,
	Space = true,
	Tab = true,
	Backquote = true,
	Backspace = true,
	Return = true,
	Escape = true,
	Semicolon = true,
	Quoted = true,
	Comma = true,
	Left = true,
	Right = true,
	Up = true,
	Down = true,
}
for i = 65, 90 do
	KNOWN_KEY[string.char(i)] = true
end
for i = 0, 9 do
	KNOWN_KEY[tostring(i)] = true
end

Keys.MAX_ENCODE = 400

-- Only a valid encoding of known actions and keys, capped so a client cannot stuff the attribute.
function Keys.validEncode(s: string): boolean
	if type(s) ~= "string" or s == "" or #s > Keys.MAX_ENCODE then
		return false
	end
	if string.find(s, "[^%w,=_]") then
		return false
	end
	local seen: { [string]: boolean } = {}
	local n = 0
	for token in string.gmatch(s, "[^,]+") do
		local action, key = string.match(token, "^([%w]+)=([%w]+)$")
		if not action or not key or not KNOWN_ACTION[action] or not KNOWN_KEY[key] then
			return false
		end
		if seen[action] then
			return false
		end
		seen[action] = true
		n += 1
	end
	return n > 0
end

function Keys.encode(): string
	local parts = {}
	for _, b in draft do
		table.insert(parts, `{b.action}={b.key}`)
	end
	return table.concat(parts, ",")
end

function Keys.decode(s: string?)
	draft = copy(DEFAULT)
	if type(s) ~= "string" or s == "" then
		return
	end
	local saved: { [string]: string } = {}
	for token in string.gmatch(s, "[^,]+") do
		local action, key = string.match(token, "([^=]+)=(.+)")
		if action and key then
			saved[action] = key
			Keys.bind(action, key)
		end
	end
	-- Web addLightKey: saved maps from before L-light move skills off L, then give L to light.
	if saved.light == nil then
		if Keys.keyOf("skills") == "L" then
			Keys.bind("skills", "U")
		end
		if Keys.actionOf("L") == nil then
			Keys.bind("light", "L")
		end
	end
	-- Web js/01-config.js: execution defaults to `;`, then `'`, `,`, `y`.
	if saved.execution == nil then
		local want = { "Semicolon", "Quoted", "Comma", "Y" }
		local pick: string? = nil
		for _, k in want do
			if Keys.actionOf(k) == nil or Keys.actionOf(k) == "execution" then
				pick = k
				break
			end
		end
		Keys.bind("execution", pick or "Semicolon")
	end
end

return Keys

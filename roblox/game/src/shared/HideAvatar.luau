--!strict
-- Roblox's own avatar stays invisible; clients draw the party on panels.
-- Server Transparency on spawn is not enough: hair accessories, face, and layered
-- clothing can load late, ApplyDescription can reset parts, and the local client
-- applies appearance the server hide never saw. After ~ the Humanoid root is moved
-- onto the held companion (screen centre), so leftover avatar hair floats there.

local HideAvatar = {}

local function isa(thing: any, className: string): boolean
	if thing == nil then
		return false
	end
	local fn = (thing :: any).IsA
	if type(fn) == "function" then
		local ok, r = pcall(fn, thing, className)
		if ok then
			return r == true
		end
	end
	return (thing :: any).ClassName == className or (thing :: any).class == className
end

function HideAvatar.kind(thing: any): string?
	if isa(thing, "BasePart") then
		return "part"
	elseif isa(thing, "Decal") or isa(thing, "Texture") then
		return "decal"
	elseif
		isa(thing, "ParticleEmitter")
		or isa(thing, "Beam")
		or isa(thing, "Trail")
		or isa(thing, "Fire")
		or isa(thing, "Smoke")
		or isa(thing, "Sparkles")
	then
		return "fx"
	elseif isa(thing, "Highlight") then
		return "highlight"
	elseif isa(thing, "BillboardGui") or isa(thing, "SurfaceGui") then
		return "gui"
	elseif isa(thing, "WrapLayer") or isa(thing, "WrapTarget") then
		return "wrap"
	elseif isa(thing, "Humanoid") then
		return "humanoid"
	end
	return nil
end

function HideAvatar.hide(thing: any)
	local k = HideAvatar.kind(thing)
	if k == "part" then
		thing.Transparency = 1
		pcall(function()
			thing.LocalTransparencyModifier = 1
		end)
	elseif k == "decal" then
		thing.Transparency = 1
	elseif k == "fx" then
		pcall(function()
			thing.Enabled = false
		end)
	elseif k == "highlight" then
		pcall(function()
			thing.Enabled = false
			thing.FillTransparency = 1
			thing.OutlineTransparency = 1
		end)
	elseif k == "gui" then
		pcall(function()
			thing.Enabled = false
		end)
	elseif k == "wrap" then
		pcall(function()
			thing.Enabled = false
		end)
	elseif k == "humanoid" then
		pcall(function()
			local E = (Enum :: any)
			thing.DisplayDistanceType = E.HumanoidDisplayDistanceType.None
			thing.HealthDisplayType = E.HumanoidHealthDisplayType.AlwaysOff
		end)
	end
end

-- 8a4ce51 / current server: BasePart and Decal only, no LocalTransparencyModifier, no Texture.
function HideAvatar.hideOld(thing: any)
	if isa(thing, "BasePart") or isa(thing, "Decal") then
		thing.Transparency = 1
	elseif isa(thing, "Humanoid") then
		pcall(function()
			local E = (Enum :: any)
			thing.DisplayDistanceType = E.HumanoidDisplayDistanceType.None
			thing.HealthDisplayType = E.HumanoidHealthDisplayType.AlwaysOff
		end)
	end
end

function HideAvatar.isVisible(thing: any): boolean
	local k = HideAvatar.kind(thing)
	if k == "part" then
		local t = thing.Transparency
		local ltm = thing.LocalTransparencyModifier
		if type(t) == "number" and t >= 1 then
			return false
		end
		if type(ltm) == "number" and ltm >= 1 then
			return false
		end
		return true
	elseif k == "decal" then
		local t = thing.Transparency
		return type(t) ~= "number" or t < 1
	elseif k == "fx" or k == "highlight" or k == "gui" or k == "wrap" then
		return thing.Enabled ~= false
	end
	return false
end

function HideAvatar.sweep(character: any)
	if not character then
		return
	end
	local list = (character :: any).GetDescendants
	if type(list) == "function" then
		for _, thing in list(character) do
			HideAvatar.hide(thing)
		end
		local find = (character :: any).FindFirstChildOfClass
		if type(find) == "function" then
			local human = find(character, "Humanoid")
			if human then
				HideAvatar.hide(human)
			end
		end
	elseif type((character :: any).descendants) == "table" then
		for _, thing in (character :: any).descendants do
			HideAvatar.hide(thing)
		end
	end
end

-- Event-driven: one sweep at spawn, then DescendantAdded and CharacterAppearanceLoaded.
-- No Heartbeat / RenderStepped / BindToRenderStep — late hair and layered clothes
-- arrive as instances, not as a per-frame scan. Other players use the same watch
-- from PlayerAdded + GetPlayers CharacterAdded on the client.
function HideAvatar.watch(character: any)
	if not character then
		return
	end
	HideAvatar.sweep(character)
	pcall(function()
		(character :: any).DescendantAdded:Connect(function(thing)
			HideAvatar.hide(thing)
		end)
	end)
	local find = (character :: any).FindFirstChildOfClass
	local human = if type(find) == "function" then find(character, "Humanoid") else nil
	if human then
		pcall(function()
			human.CharacterAppearanceLoaded:Connect(function()
				HideAvatar.sweep(character)
			end)
		end)
		if human.HasAppearanceLoaded == true then
			HideAvatar.sweep(character)
		end
	end
end

return HideAvatar

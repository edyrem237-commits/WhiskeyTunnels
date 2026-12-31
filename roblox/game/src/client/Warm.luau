--!strict
-- Load-button work: finish dyes, mint sprite pools, pre-create FX/fog/tells.
-- Play then must not Instance.new, unpack a sheet, or grow a pool.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local PlayStart = require(Shared.PlayStart)
local WarmPool = require(Shared.WarmPool)
local Panels = require(script.Parent.Panels)
local DyeRun = require(script.Parent.DyeRun)
local Effects = require(script.Parent.Effects)
local Fog = require(script.Parent.Fog)
local Trees = require(script.Parent.Trees)
local Hud = require(script.Parent.Hud)

local Warm = {}
local hpSpare: { BillboardGui } = {}

local function mintBar(): BillboardGui
	local bar = Instance.new("BillboardGui")
	bar.Name = "Hp"
	bar.Size = UDim2.fromOffset(30, 5)
	bar.StudsOffset = Vector3.new(0, 0.55, 0)
	bar.AlwaysOnTop = true
	bar.Enabled = false
	local track = Instance.new("Frame")
	track.Size = UDim2.fromScale(1, 1)
	track.BackgroundColor3 = Color3.new(0, 0, 0)
	track.BorderSizePixel = 0
	track.Parent = bar
	local fill = Instance.new("Frame")
	fill.Name = "Fill"
	fill.Size = UDim2.fromScale(1, 1)
	fill.BackgroundColor3 = Color3.fromRGB(198, 61, 61)
	fill.BorderSizePixel = 0
	fill.Parent = track
	return bar
end

function Warm.takeBar(): BillboardGui
	return table.remove(hpSpare) or mintBar()
end

function Warm.giveBar(bar: BillboardGui)
	bar.Enabled = false
	bar.Adornee = nil
	bar.Parent = nil
	table.insert(hpSpare, bar)
end

function Warm.barFill(bar: BillboardGui): Frame?
	local fill = bar:FindFirstChild("Fill", true)
	return if fill and fill:IsA("Frame") then fill else nil
end

function Warm.play(party: string?, progress: ((string) -> ())?)
	local say = progress or function(_s: string) end
	say("Loading dyes")
	DyeRun.warm(PlayStart.clothesKeys(party), task.wait)
	say("Loading sprites")
	local partyN = 4
	local spec = PlayStart.decodeParty(party)
	if spec then
		partyN = math.max(1, #spec.members)
	end
	local need = WarmPool.playPanels(partyN)
	local have = Panels.spareCount()
	if have < need then
		Panels.fill(need - have)
	end
	say("Loading world")
	Fog.fill(WarmPool.FOG)
	Trees.warm(WarmPool.TREES)
	Effects.warm(WarmPool.DUST, WarmPool.RINGS)
	Hud.warm()
	for _ = 1, WarmPool.HP_BARS do
		table.insert(hpSpare, mintBar())
	end
	say("Loading")
end

function Warm.pendingDye(): number
	return DyeRun.pending()
end

return Warm

--!strict
-- Client→server Act packing. Roblox RemoteEvent drops the rest of the argument
-- list at the first nil, so `FireServer("attack", nil, face, slot)` arrives as
-- `"attack"` alone. Tests pack the same way as Studio, then dispatch.

local Act = {}

function Act.pack(...: any): { any }
	local n = select("#", ...)
	local out: { any } = {}
	for i = 1, n do
		local v = select(i, ...)
		if v == nil then
			break
		end
		out[i] = v
	end
	return out
end

function Act.face(b: any, fallback: number): number
	if type(b) == "number" and b == b and math.abs(b) < 100 then
		return b
	end
	return fallback
end

function Act.aimed(c: any): number
	return if type(c) == "number" then c else 0
end

function Act.seq(a: any): number?
	if type(a) == "number" and a == a and a >= 0 then
		return a
	end
	return nil
end

-- Same attack/strike/ability decode the live server uses after OnServerEvent.
function Act.combat(run: any, m: any, what: any, a: any, b: any, c: any)
	local face = Act.face(b, m.face)
	local aimed = Act.aimed(c)
	local seq = Act.seq(a)
	if what == "attack" then
		run:attack(m, face, aimed, seq)
	elseif what == "strike" then
		run:strike(m, face, aimed)
	elseif what == "ability" then
		run:ability(m, face)
	end
end

function Act.apply(run: any, m: any, packed: { any })
	local what = packed[1]
	if what == "move" then
		local a, b, c, d, e, f, g = packed[2], packed[3], packed[4], packed[5], packed[6], packed[7], packed[8]
		if type(a) == "number" and type(b) == "number" and type(c) == "number" then
			run:applyMove(m, a, b, c, e == true, f == true, g == true, if type(d) == "number" then d else nil)
		end
		return
	end
	Act.combat(run, m, what, packed[2], packed[3], packed[4])
end

-- What the client must send so face/slot/seq survive RemoteEvent.
function Act.fireArgs(what: string, seq: number, toward: number, slot: number?): (string, number, number, number)
	return what, seq, toward, slot or 0
end

return Act

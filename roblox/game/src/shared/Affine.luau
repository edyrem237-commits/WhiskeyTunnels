--!strict
-- 2×3 affine maps (canvas order). x' = a*x + c*y + e;  y' = b*x + d*y + f.
-- Matches HTML canvas and the 2D meaning of Panels.showDoll (origin + angle + sx/sy).
local Affine = {}

export type M = { a: number, b: number, c: number, d: number, e: number, f: number }

function Affine.id(): M
	return { a = 1, b = 0, c = 0, d = 1, e = 0, f = 0 }
end

function Affine.mul(p: M, q: M): M
	-- apply q first, then p
	return {
		a = p.a * q.a + p.c * q.b,
		b = p.b * q.a + p.d * q.b,
		c = p.a * q.c + p.c * q.d,
		d = p.b * q.c + p.d * q.d,
		e = p.a * q.e + p.c * q.f + p.e,
		f = p.b * q.e + p.d * q.f + p.f,
	}
end

function Affine.t(tx: number, ty: number): M
	return { a = 1, b = 0, c = 0, d = 1, e = tx, f = ty }
end

function Affine.r(ang: number): M
	local c = math.cos(ang)
	local s = math.sin(ang)
	return { a = c, b = s, c = -s, d = c, e = 0, f = 0 }
end

function Affine.s(sx: number, sy: number): M
	return { a = sx, b = 0, c = 0, d = sy, e = 0, f = 0 }
end

function Affine.rotateFrom(px: number, py: number, ang: number): M
	return Affine.mul(Affine.t(px, py), Affine.mul(Affine.r(ang), Affine.t(-px, -py)))
end

function Affine.scaleFrom(px: number, py: number, sx: number, sy: number): M
	return Affine.mul(Affine.t(px, py), Affine.mul(Affine.s(sx, sy), Affine.t(-px, -py)))
end

function Affine.apply(m: M, x: number, y: number): (number, number)
	return m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f
end

-- Packed-origin placement for Panels.showDoll: world origin, rotation of the x-axis, axis lengths.
function Affine.place(m: M, ox: number, oy: number): (number, number, number, number, number)
	local px, py = Affine.apply(m, ox, oy)
	local ang = math.atan2(m.b, m.a)
	local sx = math.sqrt(m.a * m.a + m.b * m.b)
	local sy = math.sqrt(m.c * m.c + m.d * m.d)
	if m.a * m.d - m.b * m.c < 0 then
		sy = -sy
	end
	if sx < 1e-6 then
		sx = 1e-6
	end
	if math.abs(sy) < 1e-6 then
		sy = if sy < 0 then -1e-6 else 1e-6
	end
	return px, py, ang, sx, sy
end

return Affine

--!strict
-- Print menu layout JSON for the proof renderer. luau --codegen menu-dump.luau
local MenuView = require("./src/shared/MenuView")
local Themes = require("./src/shared/Themes")

local function esc(s: string): string
	s = string.gsub(s, "\\", "\\\\")
	s = string.gsub(s, "\"", "\\\"")
	s = string.gsub(s, "\n", "\\n")
	s = string.gsub(s, "\r", "")
	return s
end

local function num(n: number): string
	return string.format("%.1f", n)
end

print("[")
local firstPack = true
for _, pack in MenuView.proofStates() do
	for _, size in MenuView.SIZES do
		if not firstPack then
			print(",")
		end
		firstPack = false
		local nodes = MenuView.layout(size.w, size.h, pack.state)
		local pal = Themes.of(pack.state.theme)
		print("{")
		print(`"name":"{pack.name}","size":"{size.name}","w":{size.w},"h":{size.h},`)
		print(`"theme":"{pack.state.theme}","screen":"{pack.state.screen}","overlay":"{pack.state.overlay or ""}",`)
		print(`"paper":[{pal.paper.r},{pal.paper.g},{pal.paper.b}],`)
		print(`"on":[{pal.on.r},{pal.on.g},{pal.on.b}],`)
		print(`"ink":[{pal.ink.r},{pal.ink.g},{pal.ink.b}],`)
		print(`"face":[{pal.face.r},{pal.face.g},{pal.face.b}],`)
		print(`"slate":[{pal.slate.r},{pal.slate.g},{pal.slate.b}],`)
		print(`"frame":[{pal.frame.r},{pal.frame.g},{pal.frame.b}],`)
		print(`"backdrop":[{pal.backdrop.r},{pal.backdrop.g},{pal.backdrop.b}],`)
		print(`"text":[{pal.text.r},{pal.text.g},{pal.text.b}],`)
		print(`"font":"{MenuView.displayFont(pack.state.theme)}",`)
		print(`"title1":"{MenuView.TITLE_LINE1}","title2":"{MenuView.TITLE_LINE2}",`)
		print(`"artBack":"{MenuView.artKey(pack.state.theme, "back")}",`)
		print(`"artArch":"{MenuView.artKey(pack.state.theme, "arch")}",`)
		print(`"artWindow":"{MenuView.artKey(pack.state.theme, "window")}",`)
		print(`"artFrame":"{MenuView.artKey(pack.state.theme, "frame")}",`)
		print('"nodes":[')
		for i, n in nodes do
			local comma = if i < #nodes then "," else ""
			local text = if n.text then string.format('"text":"%s",', esc(n.text)) else ""
			print(
				string.format(
					'{"id":"%s","kind":"%s","x":%s,"y":%s,"w":%s,"h":%s,%s"role":"%s","on":%s,"size":%s,"themeArt":"%s","align":"%s","who":"%s","pic":"%s","looks":"%s","seed":%s,"fill":%s}%s',
					n.id,
					n.kind,
					num(n.x),
					num(n.y),
					num(n.w),
					num(n.h),
					text,
					n.role or "",
					if n.on then "true" else "false",
					tostring(n.size or 0),
					n.themeArt or "",
					n.align or "",
					n.who or "",
					n.pic or "",
					esc(n.looks or ""),
					tostring(n.seed or 0),
					tostring(n.fill or 0),
					comma
				)
			)
		end
		print("]}")
	end
end
print("]")

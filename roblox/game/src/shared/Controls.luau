--!strict
-- Held keys to what the client tells the server. Matches canSprint / crouchHeld in js/11-update.js:
-- the sprint key is still counted while C is down, so sprint+C can start a slide.
local Controls = {}

export type SprintIn = {
	sprint: boolean,
	moving: boolean,
	up: boolean,
	blocking: boolean,
	swinging: boolean,
	stamina: number,
}

-- Web: d && sprintKey && !scoped && !blocking && !atk && sta > 0. Crouch is not in this list.
function Controls.canSprint(o: SprintIn): boolean
	return o.sprint and o.moving and o.up and not o.blocking and not o.swinging and o.stamina > 0
end

-- The sprint remote. Clearing it because C is down is what used to stop slides after steer-authority.
function Controls.sprintRemote(canSprint: boolean, sliding: boolean): boolean
	return canSprint and not sliding
end

function Controls.crouchRemote(crouch: boolean, up: boolean): boolean
	return crouch and up
end

return Controls

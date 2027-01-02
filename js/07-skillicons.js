// Small line icons for perks, path skills and schools of magic, on a 24 by 24 grid. Data names them with `icon`.
const SKILL_ICON_LINES = {
  heart: 'M12 20 L4.5 12 A4.4 4.4 0 0 1 12 7 A4.4 4.4 0 0 1 19.5 12 Z',
  bolt: 'M13 3 L6 13 H11 L10 21 L18 10 H13 Z',
  shield: 'M12 3 L19 6 V12 Q19 18 12 21 Q5 18 5 12 V6 Z',
  boot: 'M8 4 V14 L5 17 V20 H20 V17 L13 14 V4 Z',
  sword: 'M20 4 L9 15 M6 12 L12 18 M8 16 L4 20 M20 4 L19 9 L11 17',
  swords: 'M4 4 L17 17 M20 4 L7 17 M13 18 L18 13 M11 18 L6 13 M17 17 L20 20 M7 17 L4 20',
  axe: 'M8 21 L15 4 M13 9 Q19 13 21 9 Q21 5 15 4 Z',
  hammer: 'M6 21 L13 9 M9 5 L19 10 L17 14 L7 9 Z',
  drop: 'M12 3 Q18.5 11 18.5 15 A6.5 6 0 0 1 5.5 15 Q5.5 11 12 3 Z',
  cycle: 'M19 12 A7 7 0 1 1 16.5 6.6 M17 3 V7.5 H12.5',
  quill: 'M19 4 Q9 5 7 16 L5 20 M7 16 Q17 15 19 4 M9 13 L14 9',
  skull:
    'M7 16 Q4 14 4 10.5 A8 7 0 0 1 20 10.5 Q20 14 17 16 V20 H7 Z M10.5 11 a1.5 1.5 0 1 1 -3 0 a1.5 1.5 0 1 1 3 0 M16.5 11 a1.5 1.5 0 1 1 -3 0 a1.5 1.5 0 1 1 3 0 M12 17 V20',
  wind: 'M3 9 H14 A2.6 2.6 0 1 0 11.5 6 M3 13 H18 A2.6 2.6 0 1 1 15.5 16 M3 17 H10',
  flame: 'M13 3 Q18 9 18 14.5 A6 6 0 0 1 6 14.5 Q6 11 9 8 Q9 11 11 12 Q14 9 13 3 Z',
  eye: 'M3 12 Q12 4 21 12 Q12 20 3 12 Z M14.5 12 a2.5 2.5 0 1 1 -5 0 a2.5 2.5 0 1 1 5 0',
  star: 'M12 3 L14.4 9.2 L21 9.6 L15.9 13.8 L17.6 20.2 L12 16.6 L6.4 20.2 L8.1 13.8 L3 9.6 L9.6 9.2 Z',
  target:
    'M19 12 a7 7 0 1 1 -14 0 a7 7 0 1 1 14 0 M14 12 a2 2 0 1 1 -4 0 a2 2 0 1 1 4 0 M12 2 V6 M12 18 V22 M2 12 H6 M18 12 H22',
  arrow: 'M4 20 L19 5 M12 5 H19 V12 M4 15 V20 H9',
  bow: 'M7 3 Q19 12 7 21 M7 3 V21 M3 12 H21 M18 9 L21 12 L18 15',
  fan: 'M12 20 L5 6 M12 20 V3 M12 20 L19 6 M3 9 L5 6 L8.5 7.5 M9.5 6 L12 3 L14.5 6 M15.5 7.5 L19 6 L21 9',
  bounce: 'M3 6 L9 17 L14 9 L20 16 M20 11 V16 H15',
  rain: 'M6 3 L4 10 M12 3 L10 10 M18 3 L16 10 M9 12 L7 20 M15 12 L13 20 M4 7.5 L4 10 L6 9 M10 7.5 L10 10 L12 9 M7 17 L7 20 L9 18.5 M13 17 L13 20 L15 18.5',
  pin: 'M12 21 V14 M7 4 H17 M9 4 V9 L6 14 H18 L15 9 V4',
  note: 'M9 18 V5 L18 3 V15 M9 18 a2.6 2.2 0 1 1 -5.2 0 a2.6 2.2 0 1 1 5.2 0 M18 15 a2.6 2.2 0 1 1 -5.2 0 a2.6 2.2 0 1 1 5.2 0',
  cross: 'M10 3 H14 V9 H20 V13 H14 V21 H10 V13 H4 V9 H10 Z',
  wall: 'M3 6 H21 V19 H3 Z M3 12.5 H21 M9 6 V12.5 M15 6 V12.5 M12 12.5 V19',
  stone: 'M4 19 L6 9 L13 5 L20 11 L20 19 Z M6 9 L12 12 L20 11 M12 12 L11 19',
  gear: 'M16.5 12 a4.5 4.5 0 1 1 -9 0 a4.5 4.5 0 1 1 9 0 M12 3 V7.5 M12 16.5 V21 M3 12 H7.5 M16.5 12 H21 M5.6 5.6 L8.8 8.8 M15.2 15.2 L18.4 18.4 M18.4 5.6 L15.2 8.8 M8.8 15.2 L5.6 18.4',
  hourglass: 'M6 3 H18 M6 21 H18 M7 3 Q7 9 12 12 Q17 15 17 21 M17 3 Q17 9 12 12 Q7 15 7 21',
  snow: 'M12 3 V21 M4 7.5 L20 16.5 M20 7.5 L4 16.5 M10 4.5 L12 6.5 L14 4.5 M10 19.5 L12 17.5 L14 19.5',
  burst:
    'M15 12 a3 3 0 1 1 -6 0 a3 3 0 1 1 6 0 M12 2 V6 M12 18 V22 M2 12 H6 M18 12 H22 M5 5 L7.8 7.8 M16.2 16.2 L19 19 M19 5 L16.2 7.8 M7.8 16.2 L5 19',
  plague:
    'M17 12 a5 5 0 1 1 -10 0 a5 5 0 1 1 10 0 M12 7 V3 M10 3 H14 M12 17 V21 M10 21 H14 M7 12 H3 M3 10 V14 M17 12 H21 M21 10 V14',
  spiral: 'M12 12 A2 2 0 0 1 16 12 A4 4 0 0 1 8 12 A6 6 0 0 1 20 12 A8 8 0 0 1 4 12 A9 9 0 0 1 8 4.5',
  link: 'M10 14 A4 4 0 0 1 10 8.4 L13 5.4 A4 4 0 0 1 18.6 11 L17 12.6 M14 10 A4 4 0 0 1 14 15.6 L11 18.6 A4 4 0 0 1 5.4 13 L7 11.4',
  moon: 'M18 15 A8 8 0 1 1 10 4 A7 7 0 0 0 18 15 Z',
  crown: 'M4 19 L3 7 L8 12 L12 4 L16 12 L21 7 L20 19 Z',
};
const skillIconPaths = {};
/** The icon `id`, centred on x, y and `size` across. */
function drawSkillIcon(id, x, y, size, color) {
  if (!SKILL_ICON_LINES[id]) id = 'star';
  if (!skillIconPaths[id]) skillIconPaths[id] = new Path2D(SKILL_ICON_LINES[id]);
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.8, 30 / size);
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.stroke(skillIconPaths[id]);
  ctx.restore();
}

/** The aspirin molecule in the landing page hero: ball and stick, drawn on a 2D canvas without a 3D library. */
type Vec = [number, number, number];

// Lowest-energy MMFF94 shape, in ångström, centred and laid flat (RDKit, from CC(=O)Oc1ccccc1C(=O)O).
export const ATOMS: [element: 'C' | 'O' | 'H', x: number, y: number, z: number][] = [
  ['C', -3.41, -0.48, 0.04],
  ['C', -1.98, -0.51, 0.47],
  ['O', -1.6, -0.49, 1.63],
  ['O', -1.17, -0.59, -0.67],
  ['C', 0.19, -0.52, -0.36],
  ['C', 0.88, -1.74, -0.32],
  ['C', 2.25, -1.74, -0.06],
  ['C', 2.92, -0.54, 0.16],
  ['C', 2.23, 0.67, 0.11],
  ['C', 0.85, 0.7, -0.16],
  ['C', 0.12, 1.98, -0.26],
  ['O', -1.05, 2.14, -0.56],
  ['O', 0.89, 3.04, 0.04],
  ['H', -4.05, -0.36, 0.92],
  ['H', -3.67, -1.42, -0.45],
  ['H', -3.59, 0.36, -0.63],
  ['H', 0.36, -2.67, -0.5],
  ['H', 2.79, -2.69, -0.01],
  ['H', 3.99, -0.55, 0.37],
  ['H', 2.78, 1.6, 0.27],
  ['H', 0.28, 3.81, -0.04],
];
// prettier-ignore
export const BONDS: [from: number, to: number, order: 1 | 2][] = [
  [0, 1, 1], [1, 2, 2], [1, 3, 1], [3, 4, 1], [4, 5, 2], [5, 6, 1], [6, 7, 2], [7, 8, 1], [8, 9, 2], [9, 10, 1],
  [10, 11, 2], [10, 12, 1], [9, 4, 1], [0, 13, 1], [0, 14, 1], [0, 15, 1], [5, 16, 1], [6, 17, 1], [7, 18, 1],
  [8, 19, 1], [12, 20, 1],
];

// Radius in ångström, then the lit, middle and shaded color of the ball.
const LOOK = {
  C: [0.42, '#8FC7BA', '#3F7A72', '#16403B'],
  O: [0.4, '#F0A794', '#C1654E', '#6E2F20'],
  H: [0.27, '#FFFFFF', '#CFE3DC', '#7FA398'],
} as const;
const CAMERA = 15; // distance of the eye from the centre, in ångström
const VIEW = 4.7; // half the width of the scene, in ångström

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const along = (a: Vec, d: Vec, k: number): Vec => [
  a[0] + d[0] * k,
  a[1] + d[1] * k,
  a[2] + d[2] * k,
];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec): Vec => along([0, 0, 0], a, 1 / Math.hypot(...a));
const place = (i: number): Vec => [ATOMS[i][1], ATOMS[i][2], ATOMS[i][3]];

/** The sticks, each from ball surface to ball surface. A double bond is two, side by side in the plane of its neighbours. */
const STICKS = BONDS.flatMap(([from, to, order]) => {
  const a = place(from);
  const dir = unit(sub(place(to), a));
  const start = along(a, dir, LOOK[ATOMS[from][0]][0] * 0.8);
  const end = along(place(to), dir, -LOOK[ATOMS[to][0]][0] * 0.8);
  if (order === 1) return [{ start, end, width: 0.2 }];
  const next = BONDS.find((b) => b.includes(from) && !b.includes(to))!;
  const other = place(next[0] === from ? next[1] : next[0]);
  const side = unit(cross(cross(dir, sub(other, a)), dir));
  return [0.13, -0.13].map((k) => ({
    start: along(start, side, k),
    end: along(end, side, k),
    width: 0.13,
  }));
});

/** Draws the molecule in the button's canvas. Dragging turns it, scrolling turns it a little, a click stops or restarts the spin. */
export function mountMolecule(button: HTMLButtonElement): void {
  const canvas = button.querySelector('canvas')!;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let spinning = !calm;
  let visible = false;
  let yaw = -0.5;
  let pitch = 0.35;
  let last = 0;
  let frame = 0;
  let drag: { x: number; y: number; moved: boolean } | null = null;

  const draw = () => {
    const size = canvas.width;
    const turn = yaw + (calm ? 0 : scrollY * 0.003);
    const [cy, sy, cp, sp] = [Math.cos(turn), Math.sin(turn), Math.cos(pitch), Math.sin(pitch)];
    // Screen x and y, depth towards the eye, and pixels per ångström at that depth.
    const project = ([x, y, z]: Vec) => {
      const rx = x * cy + z * sy;
      const rz = z * cy - x * sy;
      const depth = y * sp + rz * cp;
      const scale = ((size / 2 / VIEW) * CAMERA) / (CAMERA - depth);
      return { x: size / 2 + rx * scale, y: size / 2 - (y * cp - rz * sp) * scale, depth, scale };
    };
    const parts: { depth: number; paint: () => void }[] = [];
    for (const { start, end, width } of STICKS) {
      const a = project(start);
      const b = project(end);
      const w = (width * (a.scale + b.scale)) / 2;
      parts.push({
        depth: (a.depth + b.depth) / 2,
        paint: () => {
          const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
          const nx = (-(b.y - a.y) / length) * (w / 2);
          const ny = ((b.x - a.x) / length) * (w / 2);
          // Lit from the top left, like the balls.
          const lit = nx + ny < 0 ? 1 : -1;
          const shade = ctx.createLinearGradient(
            a.x + nx * lit,
            a.y + ny * lit,
            a.x - nx * lit,
            a.y - ny * lit,
          );
          shade.addColorStop(0, '#A9CFC4');
          shade.addColorStop(0.4, '#6FA497');
          shade.addColorStop(1, '#2B5650');
          ctx.strokeStyle = shade;
          ctx.lineWidth = w;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        },
      });
    }
    ATOMS.forEach(([element], i) => {
      const p = project(place(i));
      const [radius, light, middle, dark] = LOOK[element];
      const r = radius * p.scale;
      parts.push({
        depth: p.depth,
        paint: () => {
          const shade = ctx.createRadialGradient(
            p.x - r * 0.35,
            p.y - r * 0.4,
            r * 0.05,
            p.x,
            p.y,
            r,
          );
          shade.addColorStop(0, light);
          shade.addColorStop(0.5, middle);
          shade.addColorStop(1, dark);
          ctx.fillStyle = shade;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
        },
      });
    });
    ctx.clearRect(0, 0, size, size);
    ctx.lineCap = 'round';
    parts.sort((a, b) => a.depth - b.depth).forEach((part) => part.paint());
  };

  const tick = (now: number) => {
    frame = 0;
    // A long gap is a hidden tab, not time to catch up on.
    if (spinning && !drag) yaw += Math.min(now - last, 50) * 0.0004;
    last = now;
    draw();
    if (spinning) ask();
  };
  const ask = () => {
    if (visible && !frame) frame = requestAnimationFrame(tick);
  };

  new ResizeObserver(() => {
    canvas.width = canvas.height = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2));
    draw();
  }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    ask();
  }).observe(canvas);
  addEventListener('scroll', ask, { passive: true });

  button.addEventListener('pointerdown', (event) => {
    drag = { x: event.clientX, y: event.clientY, moved: false };
    button.setPointerCapture(event.pointerId);
  });
  button.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    // A few pixels of wobble is still a click.
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    yaw += dx * 0.01;
    pitch = Math.max(-1.4, Math.min(1.4, pitch + dy * 0.01));
    drag = { x: event.clientX, y: event.clientY, moved: true };
    ask();
  });
  let dragged = false;
  button.addEventListener('pointerup', () => {
    dragged = drag?.moved ?? false;
    drag = null;
  });
  button.addEventListener('pointercancel', () => {
    drag = null;
  });
  button.addEventListener('click', () => {
    if (dragged) dragged = false;
    else spinning = !spinning;
    ask();
  });
}

"use client";

import { useEffect, useRef } from "react";
import type { RoomId } from "@/lib/expedition";

const WIDTH = 288;
const HEIGHT = 106;

type Palette = readonly [sky: string, back: string, rock: string, rim: string, light: string];

const palettes: Record<RoomId, Palette> = {
  mouth: ["#0c1a30", "#162d42", "#264858", "#3f7280", "#79bed0"],
  grotto: ["#0b1822", "#163b3d", "#255e57", "#479074", "#a8dd91"],
  fault: ["#15172f", "#2b2448", "#463960", "#6f5097", "#c8a6fb"],
  camp: ["#1e1829", "#39293a", "#5a413f", "#88605a", "#ffca80"],
  bridge: ["#241624", "#47282e", "#6b3a38", "#98574a", "#ff9c62"],
  stair: ["#12192b", "#242d4d", "#3b4570", "#616d9d", "#aebffc"],
  ruins: ["#132035", "#1b3752", "#275775", "#4587a2", "#96dded"],
  vault: ["#211626", "#3e2c38", "#705142", "#ac8056", "#ffdb8f"],
};

const ceiling = [42, 32, 25, 27, 18, 13, 14, 10, 5, 8, 7, 12, 8, 16, 22, 25, 36, 48];
const ground = [72, 80, 91, 94, 89, 91, 91, 95, 93, 96, 93, 85, 87, 89, 84, 82, 75, 68];

function paintScene(ctx: CanvasRenderingContext2D, room: RoomId, torch: number, hero: boolean, frame = 0) {
  const [sky, back, rock, rim, light] = palettes[room];
  const ink = "#0a0e1b";
  const rect = (color: string, x: number, y: number, width: number, height: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x), Math.floor(y), width, height);
  };
  const disk = (color: string, cx: number, cy: number, radius: number) => {
    for (let dy = -radius; dy <= radius; dy++) {
      const extent = Math.floor(Math.sqrt(radius * radius - dy * dy));
      rect(color, cx - extent, cy + dy, extent * 2 + 1, 1);
    }
  };

  function crystal(x: number, y: number, height: number) {
    rect(ink, x - 1, y - height + 2, 10, height - 1);
    rect(rim, x, y - height + 2, 7, height - 2);
    rect(light, x + 2, y - height, 4, height - 4);
    rect("#f2daff", x + 3, y - height + 2, 1, Math.floor(height / 2));
  }

  function column(x: number, y: number, height: number) {
    rect(ink, x - 1, y - height, 15, height + 2);
    rect(rock, x + 2, y - height, 9, height);
    rect(rim, x + 3, y - height + 3, 2, height - 4);
    rect(rim, x, y - height, 13, 3);
    rect(back, x, y - 3, 13, 3);
    rect(back, x + 7, y - height + 10, 4, 2);
  }

  rect(sky, 0, 0, WIDTH, HEIGHT);
  for (let x = 0; x < WIDTH; x += 6) {
    const index = Math.floor(x / 16);
    const sway = (x * 13 + index * 29) % 10;
    rect(back, x, 0, 6, ceiling[index]! + sway + 10);
    rect(back, x, ground[index]! - 9 + sway, 6, HEIGHT - ground[index]! + 10);
    if (sway < 4) rect(rock, x, ceiling[index]! + 12 - sway, 4, 1);
  }

  if (room === "mouth") {
    disk("#16334b", 154, 52, 42);
    disk("#22445b", 154, 53, 33);
    disk("#628a9c", 163, 41, 12);
    disk("#c5d9cf", 164, 40, 8);
    for (let length = 0; length < 5; length++) {
      rect("#102c45", 100 - length * 7, 61 + length * 4, 100 + length * 11, 4);
      rect("#15283b", 170 - length * 4, 58 + length * 5, 52 + length * 7, 5);
    }
  }

  for (let dot = 0; dot < 124; dot++) {
    const x = (dot * 71 + 13) % WIDTH;
    const y = (dot * dot * 11 + dot * 3 + 5) % HEIGHT;
    if (dot % 12 === 0) rect(light, x, y, 1, 1);
    else rect(dot % 3 === 0 ? rock : back, x, y, dot % 5 + 1, dot % 4 === 0 ? 2 : 1);
  }

  ceiling.forEach((height, index) => {
    const x = index * 16;
    rect(rock, x, 0, 16, height);
    rect(ink, x, height - 6, 16, 4);
    if (index % 3 === 0) rect(rim, x + 6, height - 3, 8, 2);
    if (index % 4 === 0) {
      rect(rock, x + 8, height - 5, 5, 11);
      rect(ink, x + 9, height + 6, 3, 5);
    }
  });

  const watery = room === "grotto" || room === "ruins";
  if (watery || room === "bridge") {
    rect(watery ? "#163c53" : "#651f33", 37, 86, 214, 20);
    for (let wave = 0; wave < 19; wave++) {
      const x = 38 + (wave * 47 + (wave % 3 + 1) * frame) % 199;
      const y = 86 + wave * 73 % 19;
      rect(watery ? (wave % 4 === 0 ? light : rim) : (wave % 4 === 0 ? "#ffb45d" : "#b94b41"), x, y, 7 + wave % 6, 1);
    }
  }

  if (room === "grotto" || room === "fault") {
    const stems = room === "fault" ? [[48, 91, 21], [68, 91, 27], [80, 91, 14], [211, 91, 35], [227, 91, 26]] : [[61, 91, 13], [75, 92, 8], [227, 89, 14]];
    stems.forEach(([x, y, height]) => crystal(x!, y!, height!));
    const x = room === "fault" ? 216 : 65;
    const y = (room === "fault" ? 53 : 73) - Math.floor(frame / 3) % 3;
    rect(light, x - 2, y, 5, 1);
    rect("#f2daff", x, y - 2, 1, 5);
  }

  if (room === "camp") {
    rect(ink, 33, 70, 62, 23);
    for (let line = 0; line < 24; line++) rect(line % 3 === 0 ? rim : rock, 63 - line, 56 + line, line * 2 + 1, 1);
    rect("#ab6a4f", 39, 78, 49, 13);
    rect(ink, 57, 75, 12, 17);
    rect(rim, 212, 38, 4, 54);
    rect(rock, 229, 38, 4, 54);
    for (let rung = 0; rung < 6; rung++) rect(light, 214, 43 + 8 * rung, 17, 2);
    rect("#743f3b", 154, 88, 16, 4);
    rect("#ca6540", 158, 79, 8, 9);
    rect("#ffc272", 160, 75 + frame % 3, 4, 11 - frame % 3);
    for (let ember = 0; ember < 4; ember++) rect(light, 155 + (ember * 7 + frame) % 16, 76 - (ember * 8 + frame * 2) % 26, 1, 1);
  }

  if (room === "bridge") {
    rect("#2c212a", 36, 77, 208, 13);
    for (let plank = 0; plank < 27; plank++) rect(plank % 3 === 0 ? "#cc875e" : "#915a54", 37 + plank * 8, 78, 6, 4);
    rect(ink, 37, 87, 208, 2);
    for (const x of [40, 83, 126, 169, 212, 240]) rect("#ada17a", x, 73, 3, 12);
  }

  if (room === "stair") {
    for (let stair = 0; stair < 9; stair++) {
      const x = 157 + stair * 11;
      const y = 89 - stair * 5;
      rect(ink, x - 1, y - 1, 13, HEIGHT - y);
      rect(rock, x, y, 12, HEIGHT - y);
      rect(rim, x, y, 12, 2);
    }
    crystal(62, 88, 14);
  }

  if (room === "ruins" || room === "vault") {
    for (const x of [56, 96, 180, 220]) column(x, 90, x % 3 ? 46 : 53);
    rect(back, 109, 36, 67, 50);
    rect(rock, 113, 41, 58, 48);
    rect(ink, 120, 44, 44, 49);
    rect(rim, 123, 43, 38, 3);
    if (room === "vault") {
      rect(rock, 127, 49, 30, 42);
      rect(light, 131, 54, 22, 30);
      rect("#9d5c45", 133, 57, 18, 24);
      rect(light, 140, 62, 5, 12);
      rect(light, 136, 66, 13, 4);
    }
  }

  ground.forEach((y, index) => {
    if ((room === "bridge" || watery) && index > 2 && index < 15) return;
    const x = index * 16;
    rect(ink, x, y - 2, 16, HEIGHT - y + 2);
    rect(rock, x, y, 16, HEIGHT - y);
    if (index % 2 === 0) rect(rim, x + 1, y, 11, 2);
    rect(back, x + 3, y + 5, 9, 2);
  });

  if (room === "mouth") {
    // The quarry rails narrow into the shaft, with sleepers across the foreground.
    for (let y = 70; y < HEIGHT; y++) {
      const spread = Math.floor((y - 70) * 1.25) + 7;
      if ((y - 70) % 6 < 2) rect("#694b42", 155 - spread - 4, y, 2 * spread + 8, 1);
      rect("#889c9d", 155 - spread, y, 2, 1);
      rect("#889c9d", 155 + spread, y, 2, 1);
    }
    rect(ink, 219, 60, 22, 11);
    rect("#aa784a", 220, 61, 20, 6);
    rect("#e4ae66", 220, 61, 20, 2);
    rect("#8b6450", 228, 71, 3, 14);
    rect("#26313b", 79, 82, 27, 9);
    rect("#69797d", 76, 80, 33, 3);
    rect("#435963", 81, 83, 23, 5);
    rect("#be9166", 87, 84, 11, 1);
    rect(ink, 81, 91, 5, 4);
    rect(ink, 99, 91, 5, 4);
  }

  // A small lamplit explorer anchors the scene. A low torch changes the view.
  const explorer = hero ? 196 : room === "camp" || room === "vault" || room === "ruins" ? 112 : 136;
  const feet = room === "bridge" ? 78 : watery ? 85 : 93;
  ctx.globalAlpha = torch ? 0.13 + torch * 0.035 : 0;
  disk("#e9a85d", explorer + 15, feet - 15, 11 + torch * 2 + [0, 1, 0, -1][frame % 4]!);
  ctx.globalAlpha = 1;
  rect(ink, explorer - 4, feet - 15, 11, 13);
  rect("#e7a84c", explorer - 3, feet - 17, 8, 4);
  rect("#ffde88", explorer - 2, feet - 18, 6, 2);
  rect("#fff1b0", explorer + 3, feet - 16, 3, 2);
  rect("#e9c495", explorer, feet - 13, 6, 4);
  rect("#5ea49a", explorer - 2, feet - 9, 8, 6);
  rect("#27253e", explorer - 2, feet - 3, 4, 3);
  rect("#27253e", explorer + 3, feet - 3, 4, 3);
  rect("#b58a67", explorer + 3, feet - 8, 7, 2);
  rect("#d3a068", explorer + 10, feet - 15, 2, 9);
  rect(torch ? "#ffb663" : "#5f5260", explorer + 9, feet - 18, 4, 5);
  if (torch) rect("#ffeab2", explorer + 10, feet - 20 - frame % 2, 2, 4 + frame % 2);
  if (torch < 3) {
    ctx.globalAlpha = torch ? (3 - torch) * 0.115 : 0.54;
    rect(ink, 0, 0, WIDTH, HEIGHT);
    ctx.globalAlpha = 1;
  }
}

export default function ExpeditionScene({ room, torch = 5, hero = false, animated = false, className }: {
  room: RoomId; torch?: number; hero?: boolean; animated?: boolean; className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    paintScene(context, room, torch, hero);
    if (!animated || !torch || typeof IntersectionObserver === "undefined") return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let frame = 0;
    let timer: number | undefined;
    function sync() {
      window.clearInterval(timer);
      if (reduced.matches) paintScene(context!, room, torch, hero);
      if (visible && !document.hidden && !reduced.matches) {
        timer = window.setInterval(() => paintScene(context!, room, torch, hero, ++frame), 140);
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      sync();
    });
    observer.observe(element);
    const supportsEvents = typeof reduced.addEventListener === "function";
    if (supportsEvents) reduced.addEventListener("change", sync);
    else reduced.addListener(sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearInterval(timer);
      observer.disconnect();
      if (supportsEvents) reduced.removeEventListener("change", sync);
      else reduced.removeListener(sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [room, torch, hero, animated]);
  return <canvas className={className} width={WIDTH} height={HEIGHT} ref={canvas} aria-hidden="true" />;
}

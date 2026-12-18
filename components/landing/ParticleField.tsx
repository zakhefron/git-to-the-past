"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "@/hooks/useReducedMotion";

/**
 * Three.js contribution-skyline: an instanced field of columns that breathe
 * like a year of commits, with drifting motes and pointer parallax. Purely
 * decorative, renders behind the hero, and fully disposes on unmount.
 */
export function ParticleField({ className = "" }: { className?: string }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let cleanup: (() => void) | null = null;

    (async () => {
      try {
        const THREE = await import("three");
        if (disposed) return;

        const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: "high-performance" });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.setClearColor(0x000000, 0);
        const canvas = renderer.domElement;
        canvas.style.width = "100%";
        canvas.style.height = "100%";
        canvas.style.display = "block";
        host.appendChild(canvas);

        const scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(0x070812, 0.04);

        const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);
        camera.position.set(0, 5.2, 14.5);
        camera.lookAt(0, 0.6, 0);

        const COLS = 30;
        const ROWS = 15;
        const GAP = 0.42;
        const COUNT = COLS * ROWS;

        const geo = new THREE.BoxGeometry(0.24, 1, 0.24);
        geo.translate(0, 0.5, 0);
        const mat = new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        });
        const bars = new THREE.InstancedMesh(geo, mat, COUNT);
        bars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

        const palette = [
          new THREE.Color("#272b5c"),
          new THREE.Color("#3d4290"),
          new THREE.Color("#6c63ff"),
          new THREE.Color("#5cf2d6"),
          new THREE.Color("#c8ff4d"),
          new THREE.Color("#ff6b45"),
        ];
        // Deterministic per-cell seeds + base activation.
        const seeds = new Float32Array(COUNT);
        const base = new Float32Array(COUNT);
        const color = new THREE.Color();
        let s = 20260101;
        const rand = () => {
          s = (s * 1664525 + 1013904223) >>> 0;
          return s / 0xffffffff;
        };
        for (let i = 0; i < COUNT; i++) {
          seeds[i] = rand() * Math.PI * 2;
          const r = rand();
          const active = r > 0.46 ? (r - 0.46) / 0.54 : 0;
          base[i] = 0.14 + active * active * 2.1 + rand() * 0.2;
          const tone = Math.min(palette.length - 1, Math.floor(active * 4.4 + (rand() > 0.8 ? 1 : 0)));
          color.copy(palette[tone]);
          bars.setColorAt(i, color);
        }
        if (bars.instanceColor) bars.instanceColor.needsUpdate = true;
        scene.add(bars);

        // Drifting motes.
        const P = 340;
        const pGeo = new THREE.BufferGeometry();
        const pPos = new Float32Array(P * 3);
        const pSpeed = new Float32Array(P);
        for (let i = 0; i < P; i++) {
          pPos[i * 3] = (rand() - 0.5) * 22;
          pPos[i * 3 + 1] = rand() * 10 - 2;
          pPos[i * 3 + 2] = (rand() - 0.5) * 16 - 2;
          pSpeed[i] = 0.08 + rand() * 0.2;
        }
        pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
        const pMat = new THREE.PointsMaterial({
          color: new THREE.Color("#fff6e9"),
          size: 0.055,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
          sizeAttenuation: true,
        });
        const points = new THREE.Points(pGeo, pMat);
        scene.add(points);

        const dummy = new THREE.Object3D();
        const pointer = { x: 0, y: 0 };
        const target = { x: 0, y: 0 };

        const resize = () => {
          const w = host.clientWidth || 1;
          const h = host.clientHeight || 1;
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        };
        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(host);

        const onPointer = (e: PointerEvent) => {
          target.x = (e.clientX / window.innerWidth - 0.5) * 2;
          target.y = (e.clientY / window.innerHeight - 0.5) * 2;
        };
        window.addEventListener("pointermove", onPointer, { passive: true });

        const renderFrame = (time: number, animate: boolean) => {
          pointer.x += (target.x - pointer.x) * 0.045;
          pointer.y += (target.y - pointer.y) * 0.045;
          camera.position.x = pointer.x * 0.9;
          camera.position.y = 5.2 - pointer.y * 0.5;
          camera.lookAt(pointer.x * 0.25, 0.6, 0);

          const t = time * 0.001;
          let idx = 0;
          for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
              const x = (c - (COLS - 1) / 2) * GAP;
              const z = (r - (ROWS - 1) / 2) * GAP;
              const radial = Math.exp(-(x * x * 0.018 + z * z * 0.028));
              const wave = animate ? 0.72 + 0.28 * Math.sin(t * 0.7 + seeds[idx] + c * 0.19) : 0.9;
              const sweep = animate ? 0.82 + 0.18 * Math.sin(t * 0.35 - c * 0.22 + r * 0.1) : 1;
              const h = Math.max(0.05, base[idx] * (0.5 + radial * 1.15) * wave * sweep);
              dummy.position.set(x, -2.6, z);
              dummy.scale.set(1, h, 1);
              dummy.updateMatrix();
              bars.setMatrixAt(idx, dummy.matrix);
              idx++;
            }
          }
          bars.instanceMatrix.needsUpdate = true;

          if (animate) {
            const arr = pGeo.attributes.position.array as Float32Array;
            for (let i = 0; i < P; i++) {
              arr[i * 3 + 1] += pSpeed[i] * 0.012;
              arr[i * 3] += Math.sin(t * 0.3 + i) * 0.0018;
              if (arr[i * 3 + 1] > 9) arr[i * 3 + 1] = -2.4;
            }
            pGeo.attributes.position.needsUpdate = true;
            points.rotation.y = Math.sin(t * 0.08) * 0.06;
          }

          renderer.render(scene, camera);
        };

        if (reduced) {
          renderFrame(0, false);
        } else {
          let raf = 0;
          let visible = true;
          const io = new IntersectionObserver(
            (entries) => {
              visible = entries[0]?.isIntersecting ?? true;
            },
            { threshold: 0 },
          );
          io.observe(host);
          const loop = (now: number) => {
            if (disposed) return;
            if (visible) renderFrame(now, true);
            raf = window.requestAnimationFrame(loop);
          };
          raf = window.requestAnimationFrame(loop);
          cleanup = () => {
            window.cancelAnimationFrame(raf);
            io.disconnect();
          };
        }

        const baseCleanup = cleanup;
        cleanup = () => {
          baseCleanup?.();
          ro.disconnect();
          window.removeEventListener("pointermove", onPointer);
          bars.dispose();
          geo.dispose();
          mat.dispose();
          pGeo.dispose();
          pMat.dispose();
          renderer.dispose();
          if (canvas.parentElement === host) host.removeChild(canvas);
        };
      } catch {
        // WebGL unavailable — the CSS aurora behind the canvas is the fallback.
      }
    })();

    return () => {
      disposed = true;
      cleanup?.();
      cleanup = null;
    };
  }, [reduced]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 ${className}`}
    />
  );
}

"use client";

import { useSyncExternalStore } from "react";

const MOBILE_QUERY = "(max-width: 768px)";

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(MOBILE_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function getSnapshot() {
  return window.matchMedia(MOBILE_QUERY).matches;
}

function getServerSnapshot() {
  return false;
}

export function CinematicBackground() {
  const isMobile = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  return (
    <div
      aria-hidden="true"
      style={{ backgroundImage: "url(/videos/hero-poster.jpg)" }}
      className="no-print pointer-events-none fixed inset-0 z-0 overflow-hidden bg-night bg-cover bg-center"
    >
      <video
        key={isMobile ? "mobile" : "desktop"}
        className="bg-video h-full w-full object-cover opacity-[0.88]"
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        poster="/videos/hero-poster.jpg"
        tabIndex={-1}
        style={{ filter: "saturate(0.9) contrast(1.02) brightness(0.96)" }}
      >
        <source
          src={isMobile ? "/videos/hero-mobile.mp4" : "/videos/hero.mp4"}
          type="video/mp4"
        />
      </video>

      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(5,13,18,0.0) 0%, rgba(5,13,18,0.2) 60%, rgba(5,13,18,0.65) 100%)",
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-l from-night/60 via-night/15 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-b from-night/50 via-night/10 to-night/80" />
      <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-night/60 to-transparent" />
      <div className="grain absolute inset-0" />
    </div>
  );
}

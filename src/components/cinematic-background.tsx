export function CinematicBackground() {
  return (
    <div
      aria-hidden="true"
      style={{ backgroundImage: "url(/videos/hero-poster.jpg)" }}
      className="no-print pointer-events-none fixed inset-0 z-0 overflow-hidden bg-night bg-cover bg-center"
    >
      <video
        className="bg-video h-full w-full object-cover opacity-75"
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        poster="/videos/hero-poster.jpg"
        tabIndex={-1}
        style={{ filter: "saturate(0.82) contrast(1.06)" }}
      >
        <source src="/videos/hero.mp4" type="video/mp4" />
      </video>

      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(5,13,18,0.02) 0%, rgba(5,13,18,0.5) 58%, rgba(5,13,18,0.92) 100%)",
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-night/65 via-night/25 to-night/90" />
      <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-night/80 to-transparent" />
      <div className="grain absolute inset-0" />
    </div>
  );
}

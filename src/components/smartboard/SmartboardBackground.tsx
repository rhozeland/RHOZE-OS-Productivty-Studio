interface SmartboardBackgroundProps {
  color: string | null;
  url: string | null;
  blur: number;
  opacity: number;
  children: React.ReactNode;
  className?: string;
}

const SmartboardBackground = ({
  color,
  url,
  blur,
  opacity,
  children,
  className = "",
}: SmartboardBackgroundProps) => {
  const isGradient = color?.includes("gradient");
  // No custom background chosen: the dotted canvas with its slow brand glow.
  const isDefault = !url && !color;

  return (
    <div
      className={`relative ${isGradient ? "animated-gradient" : ""} ${isDefault ? "rz-canvas" : ""} ${className}`}
      style={{ background: !url && color ? color : undefined }}
    >
      {isDefault && <div className="rz-canvas-glow" aria-hidden />}
      {url && (
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{
            backgroundImage: `url(${url})`,
            filter: `blur(${blur}px)`,
            opacity: opacity / 100,
          }}
        />
      )}
      <div className="relative z-10">{children}</div>
    </div>
  );
};

export default SmartboardBackground;

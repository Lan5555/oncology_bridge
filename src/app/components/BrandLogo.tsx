import { useId } from "react";

/** Frames the symbol and wordmark from the supplied artwork. */
export default function BrandLogo({
  className = "",
  markOnly = false,
  compact = false,
}: {
  className?: string;
  markOnly?: boolean;
  compact?: boolean;
}) {
  const backgroundFilter = useId();
  const artwork = (
    <image href="/brand/oncosourz-original.jpeg" width="1200" height="1200" />
  );
  return (
    <svg
      viewBox={
        markOnly ? "75 245 355 370" : compact ? "0 0 657 146" : "65 245 935 370"
      }
      role="img"
      aria-label="Oncosourz"
      className={className}
    >
      {markOnly ? (
        artwork
      ) : (
        <>
          {compact ? (
            <defs>
              <filter id={backgroundFilter} colorInterpolationFilters="sRGB">
                {/* Convert the white JPEG background to transparency while retaining the artwork colors. */}
                <feColorMatrix
                  type="matrix"
                  values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  -1.6 -1.6 -1.6 0 4.8"
                />
                <feComposite in2="SourceAlpha" operator="in" />
              </filter>
            </defs>
          ) : (
            <rect x="65" y="245" width="935" height="370" fill="white" />
          )}
          <g filter={compact ? `url(#${backgroundFilter})` : undefined}>
            <svg
              x={compact ? 0 : 65}
              y={compact ? 0 : 245}
              width={compact ? 139 : 365}
              height={compact ? 146 : 370}
              viewBox={compact ? "77 247 349 366" : "65 245 365 370"}
              overflow="hidden"
              aria-hidden="true"
            >
              {artwork}
            </svg>
            <svg
              x={compact ? 155 : 450}
              y={compact ? 29 : 386}
              width={compact ? 500 : 530}
              height="88"
              viewBox={compact ? "465 346 500 88" : "450 346 530 88"}
              overflow="hidden"
              aria-hidden="true"
            >
              {artwork}
            </svg>
          </g>
        </>
      )}
    </svg>
  );
}

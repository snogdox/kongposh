"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";

const FALLBACK_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" fill="none"><rect width="400" height="400" fill="#F2ECE1"/><rect x="24" y="24" width="352" height="352" stroke="#E5DEC9" stroke-width="2"/><text x="200" y="195" text-anchor="middle" fill="#9E2A2B" font-family="Georgia,serif" font-size="22" letter-spacing="4">KONGPOSH</text><text x="200" y="222" text-anchor="middle" fill="#58413F" font-family="sans-serif" font-size="11" letter-spacing="2">KASHMIR HERITAGE</text></svg>`
  );

interface SafeImageProps extends Omit<ImageProps, "onError"> {
  fallbackSrc?: string;
}

export function SafeImage({
  src,
  alt,
  fallbackSrc = FALLBACK_SVG,
  ...rest
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  return (
    <Image
      {...rest}
      src={failed ? fallbackSrc : src}
      alt={alt}
      unoptimized={failed}
      onError={() => {
        if (!failed) setFailed(true);
      }}
    />
  );
}

// src/components/TownHallImage.js
 'use client';

import { useState } from 'react';
import Image from 'next/image';

export default function TownHallImage({ level, size = 'md' }) {
  const [imageError, setImageError] = useState(false);
  const [previousLevel, setPreviousLevel] = useState(level);

  if (previousLevel !== level) {
    setPreviousLevel(level);
    setImageError(false);
  }

  if (!level) return null;

  const imageLevel = Math.min(19, Math.max(1, Number(level)));
  const imageUrl = imageLevel === 19
    ? 'https://assets.clashk.ing/buildings/home-village/town_hall/level_19.webp'
    : `https://assets.clashk.ing/buildings/home-village/town_hall/level_${imageLevel}.webp`;
  const sizeClasses =
    size === 'xxs'
      ? 'h-4 w-4'
      : size === 'opponent'
      ? 'h-6 w-6'
      : size === 'xs'
      ? 'w-7 h-7 sm:w-8 sm:h-8'
      : size === 'sm'
      ? 'w-10 h-10'
      : 'w-14 h-14 sm:w-16 sm:h-16';
  const pixelSize = size === 'xxs' ? 16 : size === 'opponent' ? 24 : size === 'xs' ? 32 : size === 'sm' ? 40 : 64;

  return (
    <div className={`relative ${sizeClasses} shrink-0`}>
      {imageError ? (
        <span className="grid h-full w-full place-items-center rounded-md bg-neutral-200 text-[9px] font-bold text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300" aria-label={`Town Hall Level ${imageLevel}`}>
          TH{imageLevel}
        </span>
      ) : (
        <Image
          src={imageUrl}
          alt={`Town Hall Level ${imageLevel}`}
          fill
          sizes={`${pixelSize}px`}
          className="object-contain"
          onError={() => setImageError(true)}
        />
      )}
    </div>
  );
}

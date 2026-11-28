// src/components/LeagueBadge.js
 'use client';

import { useState } from 'react';
import Image from 'next/image';

export default function LeagueBadge({ leagueTier, showName = true, size = 'md' }) {
  if (!leagueTier?.iconUrls?.small) return null;

  return <LeagueBadgeImage key={leagueTier.iconUrls.small} leagueTier={leagueTier} showName={showName} size={size} />;
}

function LeagueBadgeImage({ leagueTier, showName, size }) {
  const [imageError, setImageError] = useState(false);
  const sizeClass = size === 'sm' ? 'w-5 h-5' : 'w-7 h-7 sm:w-8 sm:h-8';
  const pixelSize = size === 'sm' ? 20 : 32;

  return (
    <div className="flex items-center gap-1.5">
      <div className={`relative ${sizeClass} shrink-0`}>
        {!imageError ? (
          <Image
            src={leagueTier.iconUrls.small}
            alt={leagueTier.name || 'League Badge'}
            fill
            sizes={`${pixelSize}px`}
            className="object-contain"
            onError={() => setImageError(true)}
          />
        ) : (
          <span className="grid h-full w-full place-items-center rounded-full bg-neutral-200 text-[8px] font-bold text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300" aria-label={leagueTier.name || 'League'}>
            {leagueTier.name?.match(/\d+/)?.[0] || '★'}
          </span>
        )}
      </div>
      {showName && (
        <span className="text-xs sm:text-sm font-medium text-neutral-700 dark:text-neutral-300">
          {leagueTier.name}
        </span>
      )}
    </div>
  );
}

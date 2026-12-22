'use client';

import Image, { type ImageProps } from 'next/image';
import { useState } from 'react';

type Props = Omit<ImageProps, 'src' | 'onError'> & { src: string };

export default function ListingImage(props: Props) {
  return <Photo key={props.src} {...props} />;
}

function Photo({ src, alt, unoptimized, ...props }: Props) {
  const [direct, setDirect] = useState(Boolean(unoptimized));
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <span role="img" aria-label="Foto indisponível" className={`grid place-items-center bg-slate-100 text-slate-500 ${props.fill ? "absolute inset-0" : props.className ?? ""}`}>
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <circle cx="9" cy="10" r="2" />
          <path d="m4 18 5-4 3 2 4-5 5 6" />
        </svg>
      </span>
    );
  }

  return (
    <Image
      {...props}
      key={direct ? 'original' : 'optimized'}
      src={src}
      alt={alt}
      unoptimized={direct}
      referrerPolicy="no-referrer"
      onError={() => {
        if (!direct && /^https?:\/\//i.test(src)) setDirect(true);
        else setFailed(true);
      }}
    />
  );
}

import React from 'react';

type Props = {
  src: string;
  alt?: string;
  width?: number | string;
  height?: number | string;
  className?: string;
  priority?: boolean;
  unoptimized?: boolean;
  fill?: boolean;
  sizes?: string;
  quality?: number;
  placeholder?: string;
  blurDataURL?: string;
  loading?: 'lazy' | 'eager';
  decoding?: 'auto' | 'sync' | 'async';
  draggable?: boolean;
  style?: React.CSSProperties;
  onLoad?: React.ReactEventHandler<HTMLImageElement>;
  onError?: React.ReactEventHandler<HTMLImageElement>;
};

export default function Image({ src, alt = '', width, height, className, style, fill, loading, decoding, draggable, onLoad, onError }: Props) {
  if (!src?.trim()) {
    return null;
  }
  const finalStyle: React.CSSProperties = fill
    ? { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', ...style }
    : style ?? {};
  return (
    <img
      src={src}
      alt={alt}
      width={fill ? undefined : width as number}
      height={fill ? undefined : height as number}
      className={className}
      style={finalStyle}
      loading={loading}
      decoding={decoding}
      draggable={draggable}
      onLoad={onLoad}
      onError={onError}
    />
  );
}

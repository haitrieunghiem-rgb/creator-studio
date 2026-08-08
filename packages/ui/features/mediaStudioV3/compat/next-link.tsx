import React from 'react';

/* Standalone Link shim không cần Router. External link → target=_blank;
   internal href → window.location. */

type Props = {
  href: string;
  prefetch?: boolean;
  replace?: boolean;
  scroll?: boolean;
  children?: React.ReactNode;
  className?: string;
  target?: string;
  rel?: string;
  onClick?: React.MouseEventHandler<HTMLAnchorElement>;
};

export default function Link({ href, children, target, rel, className, onClick, replace }: Props) {
  const external = /^(https?:|mailto:|tel:)/i.test(href);
  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented) return;
    if (external) return;
    e.preventDefault();
    try {
      if (replace) window.location.replace(href);
      else if (href.startsWith('#')) window.history.pushState(null, '', href);
      else window.location.href = href;
    } catch {
      /* no-op */
    }
  };

  return (
    <a
      href={href}
      target={external ? (target ?? '_blank') : target}
      rel={external ? (rel ?? 'noopener noreferrer') : rel}
      className={className}
      onClick={handleClick}
    >
      {children}
    </a>
  );
}

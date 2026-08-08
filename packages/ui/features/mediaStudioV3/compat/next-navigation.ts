/* Standalone shim cho next/navigation, không cần Router context. Studio không
   có routing đa trang nên
   navigate() chỉ thay đổi location.hash, push/replace = no-op tới '/' fallback. */

type Router = {
  push: (href: string) => void;
  replace: (href: string) => void;
  back: () => void;
  forward: () => void;
  refresh: () => void;
  prefetch: (href: string) => void;
  pathname: string;
};

function safeNavigate(href: string, replace: boolean) {
  try {
    if (typeof window === 'undefined') return;
    if (/^(https?:|mailto:|tel:)/i.test(href)) {
      if (replace) window.location.replace(href);
      else window.location.href = href;
      return;
    }
    if (href.startsWith('#')) {
      if (replace) window.history.replaceState(null, '', href);
      else window.history.pushState(null, '', href);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  } catch {
    /* no-op — Studio không phụ thuộc routing */
  }
}

const ROUTER_SINGLETON: Router = {
  push: (href: string) => safeNavigate(href, false),
  replace: (href: string) => safeNavigate(href, true),
  back: () => { try { window.history.back(); } catch {} },
  forward: () => { try { window.history.forward(); } catch {} },
  refresh: () => {},
  prefetch: () => {},
  get pathname() { return typeof window !== 'undefined' ? window.location.pathname : '/'; },
};

export function useRouter(): Router {
  return ROUTER_SINGLETON;
}

export function usePathname(): string {
  if (typeof window === 'undefined') return '/';
  return window.location.pathname;
}

export function useSearchParams(): URLSearchParams {
  if (typeof window === 'undefined') return new URLSearchParams();
  return new URLSearchParams(window.location.search);
}

export function useParams<T extends Record<string, string | string[]> = Record<string, string | string[]>>(): T {
  return {} as T;
}

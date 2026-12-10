import type { ReactNode } from 'react';

export type IconName =
  | 'home'
  | 'list'
  | 'receipt'
  | 'plus'
  | 'chat'
  | 'target'
  | 'wallet'
  | 'arrow-down'
  | 'arrow-up'
  | 'transfer'
  | 'calendar'
  | 'note'
  | 'chevron-right'
  | 'back'
  | 'close'
  | 'backspace'
  | 'mic'
  | 'send'
  | 'check'
  | 'chart'
  | 'help'
  | 'user'
  | 'shield'
  | 'download'
  | 'trash'
  | 'sun'
  | 'moon'
  | 'device'
  | 'info'
  | 'settings'
  | 'mail'
  | 'camera'
  | 'edit'
  | 'google'
  | 'logout'
  | 'github'
  | 'external-link';

const NAV_HOME =
  'M4 10.5 10.8 4.4a1.8 1.8 0 0 1 2.4 0L20 10.5V19a2 2 0 0 1-2 2h-4.2v-5.6a1 1 0 0 0-1-1H10.6a1 1 0 0 0-1 1V21H6a2 2 0 0 1-2-2z';

const NAV_CHAT =
  'M6.5 4.5h11A3.5 3.5 0 0 1 21 8v5a3.5 3.5 0 0 1-3.5 3.5h-6l-4.4 3.1a.9.9 0 0 1-1.4-.74V16.5H6.5A3.5 3.5 0 0 1 3 13V8a3.5 3.5 0 0 1 3.5-3.5z';

const NAV_CHAT_SOLID =
  'M6.5 4.5h11A3.5 3.5 0 0 1 21 8v5a3.5 3.5 0 0 1-3.5 3.5h-6l-4.4 3.1a.9.9 0 0 1-1.4-.74V16.5H6.5A3.5 3.5 0 0 1 3 13V8a3.5 3.5 0 0 1 3.5-3.5zM8.5 9.35a1.15 1.15 0 1 0 0 2.3 1.15 1.15 0 0 0 0-2.3zM12 9.35a1.15 1.15 0 1 0 0 2.3 1.15 1.15 0 0 0 0-2.3zM15.5 9.35a1.15 1.15 0 1 0 0 2.3 1.15 1.15 0 0 0 0-2.3z';

const NAV_TARGET_SOLID =
  'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 10.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z';

const NAV_RECEIPT =
  'M7 4h10a2 2 0 0 1 2 2v14.5H16l-.5-1.4Q15 18.5 14.5 19.1L14 20.5H10l-.5-1.4Q9 18.5 8.5 19.1L8 20.5H5V6a2 2 0 0 1 2-2z';

const NAV_RECEIPT_SOLID =
  'M7 4h10a2 2 0 0 1 2 2v14.5H16l-.5-1.4Q15 18.5 14.5 19.1L14 20.5H10l-.5-1.4Q9 18.5 8.5 19.1L8 20.5H5V6a2 2 0 0 1 2-2zM8.3 7.2h7.4a.8.8 0 0 1 0 1.6H8.3a.8.8 0 0 1 0-1.6zM8.3 10.7h4.9a.8.8 0 0 1 0 1.6H8.3a.8.8 0 0 1 0-1.6z';

export function Icon({
  name,
  size = 20,
  active = false,
}: {
  name: IconName;
  size?: number;
  active?: boolean;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths(name, active)}
    </svg>
  );
}

function paths(name: IconName, active: boolean): ReactNode {
  switch (name) {
    case 'home':
      return active ? (
        <path d={NAV_HOME} fill="currentColor" stroke="none" />
      ) : (
        <path d={NAV_HOME} />
      );
    case 'list':
      return active ? (
        <>
          <rect x="3.3" y="4.9" width="2.2" height="2.2" rx="1.1" fill="currentColor" stroke="none" />
          <rect x="8.3" y="4.9" width="12.4" height="2.2" rx="1.1" fill="currentColor" stroke="none" />
          <rect x="3.3" y="10.9" width="2.2" height="2.2" rx="1.1" fill="currentColor" stroke="none" />
          <rect x="8.3" y="10.9" width="12.4" height="2.2" rx="1.1" fill="currentColor" stroke="none" />
          <rect x="3.3" y="16.9" width="2.2" height="2.2" rx="1.1" fill="currentColor" stroke="none" />
          <rect x="8.3" y="16.9" width="12.4" height="2.2" rx="1.1" fill="currentColor" stroke="none" />
        </>
      ) : (
        <>
          <path d="M8.5 6h11.5M8.5 12h11.5M8.5 18h11.5" />
          <path d="M4 6h.01M4 12h.01M4 18h.01" />
        </>
      );
    case 'receipt':
      return active ? (
        <path d={NAV_RECEIPT_SOLID} fill="currentColor" fillRule="evenodd" stroke="none" />
      ) : (
        <>
          <path d={NAV_RECEIPT} />
          <path d="M7.5 8h9M7.5 11.5h6.5" />
        </>
      );
    case 'plus':
      return <path d="M12 5v14M5 12h14" />;
    case 'chat':
      return active ? (
        <path d={NAV_CHAT_SOLID} fill="currentColor" fillRule="evenodd" stroke="none" />
      ) : (
        <>
          <path d={NAV_CHAT} />
          <path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01" />
        </>
      );
    case 'target':
      return active ? (
        <path d={NAV_TARGET_SOLID} fill="currentColor" fillRule="evenodd" stroke="none" />
      ) : (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 12h.01" />
        </>
      );
    case 'wallet':
      return (
        <>
          <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18a2 2 0 0 1 2 2v1" />
          <path d="M4 7.5V18a2 2 0 0 0 2 2h14V8H6.5" />
          <path d="M16.5 14h.01" />
        </>
      );
    case 'arrow-down':
      return (
        <>
          <path d="M12 4v15" />
          <path d="M6.5 13.5c1.9 1.9 3.7 3.7 5.5 5.5 1.8-1.8 3.6-3.6 5.5-5.5" />
        </>
      );
    case 'arrow-up':
      return (
        <>
          <path d="M12 20V5" />
          <path d="M6.5 10.5c1.9-1.9 3.7-3.7 5.5-5.5 1.8 1.8 3.6 3.6 5.5 5.5" />
        </>
      );
    case 'transfer':
      return (
        <>
          <path d="M5 8h14l-3-3" />
          <path d="M19 16H5l3 3" />
        </>
      );
    case 'calendar':
      return (
        <>
          <rect x="3.5" y="5.5" width="17" height="15" rx="2.5" />
          <path d="M8 3.5v4M16 3.5v4M3.5 10h17" />
        </>
      );
    case 'note':
      return (
        <>
          <rect x="5" y="4" width="14" height="16" rx="2.5" />
          <path d="M8.5 8h7M8.5 12h7M8.5 16h4" />
        </>
      );
    case 'chevron-right':
      return <path d="m9 5 7 7-7 7" />;
    case 'back':
      return <path d="M15 5 8 12l7 7" />;
    case 'close':
      return <path d="m6 6 12 12M18 6 6 18" />;
    case 'backspace':
      return (
        <>
          <path d="M20 6.5H9.4a1.6 1.6 0 0 0-1.2.55L3.7 11.5a.8.8 0 0 0 0 1l4.5 4.45a1.6 1.6 0 0 0 1.2.55H20a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 20 6.5z" />
          <path d="m12 9 6 6M18 9l-6 6" />
        </>
      );
    case 'mic':
      return (
        <>
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6" />
        </>
      );
    case 'send':
      return (
        <>
          <path d="M4 12 20 4l-4.5 16-4.3-6.2z" />
          <path d="M11.2 13.8 20 4" />
        </>
      );
    case 'check':
      return <path d="m4.5 12.5 5 5 10-11" />;
    case 'chart':
      return (
        <>
          <path d="M4 20V4M4 20h16" />
          <path d="m7.5 15 3.5-4 3 2 4.5-6" />
        </>
      );
    case 'help':
      return (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M9.7 9.2a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.3 1-1.3 1.9M12 16.7h.01" />
        </>
      );
    case 'user':
      return (
        <>
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 20c.8-3.5 3.5-5.5 7-5.5s6.2 2 7 5.5" />
        </>
      );
    case 'shield':
      return (
        <>
          <path d="M12 3.5 19 6v5.2c0 4.2-2.8 7.6-7 9.3-4.2-1.7-7-5.1-7-9.3V6z" />
          <path d="m9 12 2 2 4-4" />
        </>
      );
    case 'download':
      return (
        <>
          <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" />
          <path d="M5 19h14" />
        </>
      );
    case 'trash':
      return (
        <>
          <path d="M5 7h14M9 7V4.5h6V7M7 7l1 13h8l1-13" />
          <path d="M10 11v5M14 11v5" />
        </>
      );
    case 'sun':
      return (
        <>
          <circle cx="12" cy="12" r="3.5" />
          <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
        </>
      );
    case 'moon':
      return <path d="M20 15.5A8 8 0 0 1 8.5 4 8.2 8.2 0 1 0 20 15.5z" />;
    case 'device':
      return (
        <>
          <rect x="4" y="4" width="16" height="11" rx="2.5" />
          <path d="M9 20h6M12 15v5" />
        </>
      );
    case 'info':
      return (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 11v5M12 8h.01" />
        </>
      );
    case 'settings':
      return (
        <>
          <path d="M12 8.5A3.5 3.5 0 1 0 12 15.5 3.5 3.5 0 0 0 12 8.5z" />
          <path d="m19 13.5 1.2 1.8-2 3.4-2.1-.4a7 7 0 0 1-1.7 1l-.6 2h-4l-.6-2a7 7 0 0 1-1.7-1l-2.1.4-2-3.4L4.6 13a7 7 0 0 1 0-2L3.4 9.2l2-3.4 2.1.4a7 7 0 0 1 1.7-1l.6-2h4l.6 2a7 7 0 0 1 1.7 1l2.1-.4 2 3.4-1.2 1.8a7 7 0 0 1 0 2z" />
        </>
      );
    case 'mail':
      return (
        <>
          <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
          <path d="m4.5 7 7.5 6 7.5-6" />
        </>
      );
    case 'camera':
      return (
        <>
          <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h2l1.2-1.8a1.5 1.5 0 0 1 1.25-.7h2.1a1.5 1.5 0 0 1 1.25.7L15.5 6h2A2.5 2.5 0 0 1 20 8.5v8.5a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17z" />
          <circle cx="12" cy="12.5" r="3.25" />
        </>
      );
    case 'edit':
      return (
        <>
          <path d="M16.5 4.5a2.1 2.1 0 0 1 3 3L9 18l-4 1 1-4z" />
        </>
      );
    case 'google':
      return (
        <path
          d="M20 12.2c0-.7-.1-1.3-.2-1.9H12v3.7h4.5a3.9 3.9 0 0 1-1.7 2.6v2.1h2.7c1.6-1.5 2.5-3.7 2.5-6.5zM12 20.5c2.3 0 4.2-.8 5.5-2.1l-2.7-2.1c-.8.5-1.7.8-2.8.8-2.2 0-4-1.5-4.7-3.5H4.5v2.2A8.5 8.5 0 0 0 12 20.5zM7.3 13.6a5.1 5.1 0 0 1 0-3.2V8.2H4.5a8.5 8.5 0 0 0 0 7.6zM12 6.9c1.2 0 2.3.4 3.2 1.3l2.4-2.4A8.2 8.2 0 0 0 12 3.5a8.5 8.5 0 0 0-7.5 4.7l2.8 2.2c.7-2 2.5-3.5 4.7-3.5z"
          fill="currentColor"
          stroke="none"
        />
      );
    case 'logout':
      return (
        <>
          <path d="M10 5H6.5A2.5 2.5 0 0 0 4 7.5v9A2.5 2.5 0 0 0 6.5 19H10" />
          <path d="M14 8l4 4-4 4M18 12H9" />
        </>
      );
    case 'github':
      return (
        <path
          d="M12 2.5A9.5 9.5 0 0 0 9 21c.48.09.65-.21.65-.46v-1.7c-2.66.58-3.22-1.13-3.22-1.13-.44-1.1-1.06-1.4-1.06-1.4-.87-.59.07-.58.07-.58.96.07 1.46.98 1.46.98.85 1.46 2.24 1.04 2.78.8.09-.62.33-1.04.6-1.28-2.12-.24-4.35-1.06-4.35-4.72 0-1.04.37-1.9.98-2.57-.1-.24-.43-1.21.09-2.53 0 0 .8-.26 2.62.98a9.1 9.1 0 0 1 4.78 0c1.82-1.24 2.62-.98 2.62-.98.52 1.32.19 2.29.09 2.53.61.67.98 1.53.98 2.57 0 3.67-2.24 4.47-4.37 4.71.34.3.65.88.65 1.78v2.64c0 .25.17.55.66.46A9.5 9.5 0 0 0 12 2.5z"
          fill="currentColor"
          stroke="none"
        />
      );
    case 'external-link':
      return (
        <>
          <path d="M14 5h5v5" />
          <path d="M10 14 19 5" />
          <path d="M19 13v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 17.5v-11A1.5 1.5 0 0 1 6.5 5H11" />
        </>
      );
  }
}

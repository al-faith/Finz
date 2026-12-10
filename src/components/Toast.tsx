import { useCallback, useEffect, useRef, useState } from 'react';
import { Row } from './layout';

export interface ToastMessage {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

const TOAST_LIFETIME_MS = 5600;
const TOAST_EXIT_MS = 220;

export function Toast({
  toast,
  onDismiss,
}: {
  toast: ToastMessage;
  onDismiss: () => void;
}) {
  const [leaving, setLeaving] = useState(false);
  const dismissRef = useRef(onDismiss);
  const exitTimerRef = useRef<number | null>(null);
  dismissRef.current = onDismiss;

  const startLeave = useCallback(() => {
    setLeaving((prev) => {
      if (prev) return true;
      exitTimerRef.current = window.setTimeout(() => {
        dismissRef.current();
      }, TOAST_EXIT_MS);
      return true;
    });
  }, []);

  useEffect(() => {
    setLeaving(false);
    if (exitTimerRef.current) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    const timer = window.setTimeout(startLeave, TOAST_LIFETIME_MS);
    return () => {
      window.clearTimeout(timer);
      if (exitTimerRef.current) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, [toast.id, startLeave]);

  return (
    <Row
      key={toast.id}
      className="fz-toast"
      data-state={leaving ? 'leaving' : 'open'}
      justify="space-between"
      gap={3}
      role="status"
    >
      <span>{toast.message}</span>
      {toast.actionLabel && (
        <button
          className="fz-toast-action"
          type="button"
          disabled={leaving}
          onClick={() => {
            toast.onAction?.();
            startLeave();
          }}
        >
          {toast.actionLabel}
        </button>
      )}
    </Row>
  );
}

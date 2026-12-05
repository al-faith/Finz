import { useEffect, useRef } from 'react';
import { Row } from './layout';

export interface ToastMessage {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function Toast({
  toast,
  onDismiss,
}: {
  toast: ToastMessage;
  onDismiss: () => void;
}) {
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;

  useEffect(() => {
    const timer = window.setTimeout(() => dismissRef.current(), 6000);
    return () => window.clearTimeout(timer);
  }, [toast.id]);

  return (
    <Row className="fz-toast" justify="space-between" gap={3} role="status">
      <span>{toast.message}</span>
      {toast.actionLabel && (
        <button
          className="fz-toast-action"
          type="button"
          onClick={() => {
            toast.onAction?.();
            onDismiss();
          }}
        >
          {toast.actionLabel}
        </button>
      )}
    </Row>
  );
}

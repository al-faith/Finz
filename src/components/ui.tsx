import './ui.css';

export function Avatar({ children, onClick }: { children: string; onClick?: () => void }) {
  if (onClick) {
    return (
      <button className="dp-avatar dp-avatar-button" type="button" aria-label="Buka Pengaturan" onClick={onClick}>
        {children}
      </button>
    );
  }
  return <span className="dp-avatar" aria-hidden="true">{children}</span>;
}

export function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div className="dp-progress" aria-label={label}>
      <div className="dp-progress-track">
        <div className="dp-progress-fill" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

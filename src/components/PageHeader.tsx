import type { ReactNode } from 'react';
import { Avatar } from './ui';

export function PageHeader({
  eyebrow,
  title,
  description,
  initials,
  onOpenSettings,
  action,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  initials: string;
  onOpenSettings: () => void;
  action?: ReactNode;
}) {
  return (
    <header className="fz-page-header">
      <div className="fz-page-heading">
        <p className="fz-eyebrow">{eyebrow}</p>
        <h1 className="fz-display">{title}</h1>
        {description && <p className="fz-page-description">{description}</p>}
      </div>
      <div className="fz-page-actions">
        {action}
        <Avatar onClick={onOpenSettings}>{initials}</Avatar>
      </div>
    </header>
  );
}

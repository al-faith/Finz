import type { ReactNode } from 'react';
import { Avatar } from './ui';
import { Row, Stack } from './layout';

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
    <Row as="header" className="fz-page-header" align="flex-start">
      <Stack className="fz-page-heading" gap={1}>
        <p className="fz-eyebrow">{eyebrow}</p>
        <h1 className="fz-display">{title}</h1>
        {description && <p className="fz-page-description">{description}</p>}
      </Stack>
      <Row className="fz-page-actions" gap={2}>
        {action}
        <Avatar onClick={onOpenSettings}>{initials}</Avatar>
      </Row>
    </Row>
  );
}

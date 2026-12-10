import { Icon } from './Icon';
import { Row, Stack } from './layout';

export function SettingsButton({
  onClick,
  active = false,
}: {
  onClick?: () => void;
  active?: boolean;
}) {
  return (
    <button
      className="fz-icon-button fz-settings-button"
      type="button"
      aria-label="Pengaturan"
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
    >
      <Icon name="settings" size={20} />
    </button>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  initials: _initials,
  onOpenSettings,
  onBack,
  settingsActive = false,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  initials?: string;
  onOpenSettings?: () => void;
  onBack?: () => void;
  settingsActive?: boolean;
}) {
  return (
    <Row as="header" className="fz-page-header" align="flex-start" justify="space-between" gap={4}>
      <Row className="fz-page-header-left" align="flex-start" gap={3}>
        {onBack && (
          <button className="fz-icon-button" type="button" aria-label="Kembali" onClick={onBack}>
            <Icon name="back" size={20} />
          </button>
        )}
        <Stack className="fz-page-heading" gap={1}>
          <p className="fz-eyebrow">{eyebrow}</p>
          <h1 className="fz-display">{title}</h1>
          {description && <p className="fz-page-description">{description}</p>}
        </Stack>
      </Row>
      <Row className="fz-page-actions" gap={2}>
        <SettingsButton onClick={onOpenSettings} active={settingsActive} />
      </Row>
    </Row>
  );
}

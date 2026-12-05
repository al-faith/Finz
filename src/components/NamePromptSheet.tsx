import { useState } from 'react';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { Row, Stack } from './layout';

export function NamePromptSheet({
  onClose,
  onSave,
}: {
  onClose: () => void;
  onSave: (name: string) => void;
}) {
  const [name, setName] = useState('');
  const [notice, setNotice] = useState('');

  function validate(value: string) {
    const next = value.trim();
    if (next.length > 80) {
      setNotice('Nama maksimal 80 karakter.');
      return false;
    }
    return true;
  }

  return (
    <Sheet onClose={onClose} labelledBy="fz-name-title" panelClassName="fz-name-sheet">
      {(close) => (
        <>
          <div className="fz-sheet-handle" aria-hidden="true" />
          <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
            <Stack gap={1}>
              <p className="fz-eyebrow">Kenalan dulu</p>
              <h2 className="fz-display" id="fz-name-title">Mau dipanggil apa?</h2>
            </Stack>
            <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={() => close()}>
              <Icon name="close" size={20} />
            </button>
          </Row>

          <Stack
            as="form"
            className="fz-sheet-body fz-form"
            id="fz-name-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!validate(name)) return;
              const next = name.trim();
              close(() => onSave(next || 'Sahabat'));
            }}
          >
            <label className="fz-field">
              <span>Nama panggilan</span>
              <input
                value={name}
                maxLength={80}
                onChange={(event) => {
                  setName(event.target.value);
                  setNotice('');
                }}
                placeholder="Sahabat"
                aria-label="Nama panggilan"
                autoFocus
              />
            </label>
            <p className="fz-form-note">Boleh dilewati. Kami akan memanggilmu Sahabat.</p>
            {notice && <p className="fz-form-notice">{notice}</p>}
          </Stack>

          <Stack as="footer" className="fz-sheet-footer fz-name-footer">
            <button className="fz-primary-button" type="submit" form="fz-name-form">Simpan nama</button>
            <button className="fz-text-button" type="button" onClick={() => close()}>Lewati</button>
          </Stack>
        </>
      )}
    </Sheet>
  );
}

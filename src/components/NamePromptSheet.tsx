import { useRef, useState } from 'react';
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
  const submittedRef = useRef(false);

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
            className="fz-sheet-body fz-form fz-name-body"
            id="fz-name-form"
            gap={4}
            onSubmit={(event) => {
              event.preventDefault();
              if (submittedRef.current) return;
              if (!validate(name)) return;
              submittedRef.current = true;
              const next = name.trim();
              onSave(next || 'Sahabat');
              close();
            }}
          >
            <p className="fz-name-intro">
              Biar sapaan di Beranda dan obrolan bersama Sen terasa lebih akrab.
            </p>
            <label className="fz-field fz-name-field">
              <span>Nama panggilan</span>
              <input
                value={name}
                maxLength={80}
                onChange={(event) => {
                  setName(event.target.value);
                  setNotice('');
                }}
                placeholder="Misalnya Bima, Rara, atau Sahabat"
                aria-label="Nama panggilan"
                autoFocus
              />
            </label>
            <p className="fz-name-hint">
              Bisa diubah kapan saja di Pengaturan. Kalau dilewati, kami akan memanggilmu Sahabat.
            </p>
          </Stack>

          <Stack as="footer" className="fz-sheet-footer fz-name-footer" gap={2}>
            {notice && <p className="fz-form-notice" role="alert">{notice}</p>}
            <button className="fz-primary-button" type="submit" form="fz-name-form">
              Simpan nama
            </button>
            <button
              className="fz-secondary-button fz-name-skip"
              type="button"
              onClick={() => close()}
            >
              Lewati dulu
            </button>
          </Stack>
        </>
      )}
    </Sheet>
  );
}

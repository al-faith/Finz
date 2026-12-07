import { useState } from 'react';
import {
  ID_MONTHS,
  ID_WEEKDAYS,
  calendarGrid,
  localDateString,
  nextMonth,
  previousMonth,
} from '../design/dates';
import { formatDateShort } from '../design/format';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { Grid, Row, Stack } from './layout';

function dateFromValue(value: string): Date {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function DatePicker({
  value,
  today,
  onChange,
  label = 'Tanggal',
  showQuickChips = true,
  allowFuture = false,
  minDate,
}: {
  value: string;
  today: string;
  onChange: (value: string) => void;
  label?: string;
  showQuickChips?: boolean;
  allowFuture?: boolean;
  minDate?: string;
}) {
  const current = dateFromValue(value);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState({ year: current.getFullYear(), month: current.getMonth() });
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpYear, setJumpYear] = useState(current.getFullYear());
  const currentMonth = today.slice(0, 7);
  const currentYear = Number(today.slice(0, 4));
  const yesterdayDate = dateFromValue(today);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = localDateString(yesterdayDate);
  const selectedOther = value !== today && value !== yesterday;

  function toggleCalendar() {
    if (!open) {
      setView({ year: current.getFullYear(), month: current.getMonth() });
      setJumpOpen(false);
    }
    setOpen((next) => !next);
  }

  function choose(date: string) {
    onChange(date);
    setOpen(false);
  }

  function changeMonth(delta: -1 | 1) {
    setView((currentView) => delta === -1
      ? previousMonth(currentView.year, currentView.month)
      : nextMonth(currentView.year, currentView.month));
  }

  function changeHeader(delta: -1 | 1) {
    if (jumpOpen) {
      setJumpYear((year) => (delta === -1 ? year - 1 : allowFuture ? year + 1 : Math.min(currentYear, year + 1)));
      return;
    }
    changeMonth(delta);
  }

  function toggleJump() {
    if (!jumpOpen) setJumpYear(view.year);
    setJumpOpen((next) => !next);
  }

  const weeks = calendarGrid(view.year, view.month);
  const viewMonth = `${view.year}-${String(view.month + 1).padStart(2, '0')}`;
  const nextDisabled = allowFuture
    ? false
    : jumpOpen ? jumpYear >= currentYear : viewMonth >= currentMonth;

  return (
    <Stack className="fz-date-picker" gap={2}>
      <span className="fz-field-label">{label}</span>
      {showQuickChips ? (
        <Row className="fz-date-chips" gap={2}>
          <button type="button" className="fz-chip" aria-pressed={value === today} onClick={() => choose(today)}>
            Hari ini
          </button>
          <button type="button" className="fz-chip" aria-pressed={value === yesterday} onClick={() => choose(yesterday)}>
            Kemarin
          </button>
          <button
            type="button"
            className="fz-chip"
            aria-pressed={selectedOther}
            aria-expanded={open}
            aria-haspopup="dialog"
            onClick={toggleCalendar}
          >
            <Icon name="calendar" size={16} /> Pilih tanggal
          </button>
        </Row>
      ) : (
        <Row className="fz-date-chips" gap={2}>
          <button
            type="button"
            className="fz-chip"
            aria-pressed
            aria-expanded={open}
            aria-haspopup="dialog"
            onClick={toggleCalendar}
          >
            <Icon name="calendar" size={16} /> {formatDateShort(value)}
          </button>
        </Row>
      )}
      {showQuickChips && selectedOther && <p className="fz-date-selected">{formatDateShort(value)}</p>}

      {open && (
        <Sheet
          onClose={() => setOpen(false)}
          labelledBy="fz-calendar-title"
          elevated
          panelClassName="fz-calendar-sheet"
        >
          {(close) => (
            <>
              <div className="fz-sheet-handle" aria-hidden="true" />
              <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
                <Stack gap={1}>
                  <p className="fz-eyebrow">Tanggal transaksi</p>
                  <h2 className="fz-display" id="fz-calendar-title">Pilih tanggal</h2>
                </Stack>
                <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={() => close()}>
                  <Icon name="close" size={20} />
                </button>
              </Row>
              <Stack className="fz-calendar" gap={2}>
                <Row className="fz-calendar-head" justify="space-between" gap={2}>
                  <button
                    className="fz-calendar-nav"
                    type="button"
                    aria-label={jumpOpen ? 'Tahun sebelumnya' : 'Bulan sebelumnya'}
                    onClick={() => changeHeader(-1)}
                  >
                    <Icon name="back" size={18} />
                  </button>
                  <button
                    className="fz-calendar-head-button"
                    type="button"
                    aria-expanded={jumpOpen}
                    aria-label="Pilih bulan dan tahun"
                    onClick={toggleJump}
                  >
                    <strong>{jumpOpen ? jumpYear : `${ID_MONTHS[view.month]} ${view.year}`}</strong>
                    <Icon name="calendar" size={15} />
                  </button>
                  <button
                    className="fz-calendar-nav"
                    type="button"
                    aria-label={jumpOpen ? 'Tahun berikutnya' : 'Bulan berikutnya'}
                    disabled={nextDisabled}
                    onClick={() => {
                      if (!nextDisabled) changeHeader(1);
                    }}
                  >
                    <Icon name="chevron-right" size={18} />
                  </button>
                </Row>
                {jumpOpen ? (
                  <Grid className="fz-calendar-month-grid">
                    {ID_MONTHS.map((name, index) => {
                      const valueKey = `${jumpYear}-${String(index + 1).padStart(2, '0')}`;
                      return (
                        <button
                          key={name}
                          className="fz-calendar-month"
                          type="button"
                          aria-pressed={jumpYear === view.year && index === view.month}
                          disabled={!allowFuture && valueKey > currentMonth}
                          onClick={() => {
                            setView({ year: jumpYear, month: index });
                            setJumpOpen(false);
                          }}
                        >
                          {name}
                        </button>
                      );
                    })}
                  </Grid>
                ) : (
                  <>
                    <Grid className="fz-calendar-weekdays" aria-hidden="true">
                      {ID_WEEKDAYS.map((day) => <span key={day}>{day}</span>)}
                    </Grid>
                    <Stack className="fz-calendar-weeks" gap={1}>
                      {weeks.map((week) => (
                        <Grid className="fz-calendar-week" key={week[0].date}>
                          {week.map((day) => (
                            <button
                              key={day.date}
                              className="fz-calendar-day"
                              type="button"
                              data-outside={!day.inMonth}
                              aria-pressed={day.date === value}
                              disabled={!day.inMonth
                                || (!allowFuture && day.date > today)
                                || (minDate != null && day.date < minDate)}
                              onClick={() => {
                                onChange(day.date);
                                close();
                              }}
                            >
                              {day.day}
                            </button>
                          ))}
                        </Grid>
                      ))}
                    </Stack>
                  </>
                )}
              </Stack>
            </>
          )}
        </Sheet>
      )}
    </Stack>
  );
}

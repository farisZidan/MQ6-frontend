import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  evaluateGasStatusWithHysteresis,
  computeOverallSystemStatus,
  validateSettingsInput,
  filterReadingsByQuery,
  paginateItems,
  formatAdcPercentage,
  type DeviceStatusItem,
  type SensorReading,
} from './telemetry';

test('evaluateGasStatusWithHysteresis handles upward transitions accurately', () => {
  assert.equal(evaluateGasStatusWithHysteresis(150, 'NORMAL', DEFAULT_SETTINGS), 'NORMAL');
  assert.equal(evaluateGasStatusWithHysteresis(300, 'NORMAL', DEFAULT_SETTINGS), 'WARNING');
  assert.equal(evaluateGasStatusWithHysteresis(699, 'WARNING', DEFAULT_SETTINGS), 'WARNING');
  assert.equal(evaluateGasStatusWithHysteresis(700, 'WARNING', DEFAULT_SETTINGS), 'DANGER');
  assert.equal(evaluateGasStatusWithHysteresis(850, 'NORMAL', DEFAULT_SETTINGS), 'DANGER');
});

test('evaluateGasStatusWithHysteresis prevents chatter within hysteresis margin', () => {
  // Warning threshold is 300, hysteresis is 10 -> stays WARNING until <= 290
  assert.equal(evaluateGasStatusWithHysteresis(295, 'WARNING', DEFAULT_SETTINGS), 'WARNING');
  assert.equal(evaluateGasStatusWithHysteresis(291, 'WARNING', DEFAULT_SETTINGS), 'WARNING');
  assert.equal(evaluateGasStatusWithHysteresis(290, 'WARNING', DEFAULT_SETTINGS), 'NORMAL');

  // Danger threshold is 700, hysteresis is 10 -> stays DANGER until <= 690
  assert.equal(evaluateGasStatusWithHysteresis(695, 'DANGER', DEFAULT_SETTINGS), 'DANGER');
  assert.equal(evaluateGasStatusWithHysteresis(690, 'DANGER', DEFAULT_SETTINGS), 'WARNING');
  assert.equal(evaluateGasStatusWithHysteresis(200, 'DANGER', DEFAULT_SETTINGS), 'NORMAL');
});

test('computeOverallSystemStatus picks highest severity among online devices', () => {
  const devices: DeviceStatusItem[] = [
    {
      deviceId: 'D1',
      deviceCode: 'MQ6-D1',
      name: 'Node 1',
      location: 'Boiler',
      sensorType: 'MQ-6',
      status: 'ONLINE',
      last_seen_at: '2026-11-30T05:00:00Z',
      lastRawValue: 180,
      lastGasStatus: 'NORMAL',
    },
    {
      deviceId: 'D2',
      deviceCode: 'MQ6-D2',
      name: 'Node 2',
      location: 'Valve',
      sensorType: 'MQ-6',
      status: 'OFFLINE',
      last_seen_at: '2026-11-30T04:00:00Z',
      lastRawValue: 900,
      lastGasStatus: 'DANGER',
    },
    {
      deviceId: 'D3',
      deviceCode: 'MQ6-D3',
      name: 'Node 3',
      location: 'Kitchen',
      sensorType: 'MQ-6',
      status: 'ONLINE',
      last_seen_at: '2026-11-30T05:00:00Z',
      lastRawValue: 410,
      lastGasStatus: 'WARNING',
    },
  ];
  assert.equal(computeOverallSystemStatus(devices), 'WARNING');
});

test('validateSettingsInput rejects invalid bounds and accepts valid settings', () => {
  const valid = validateSettingsInput({
    warningThreshold: 350,
    dangerThreshold: 750,
    hysteresisMargin: 15,
    adcMaxValue: 4095,
  });
  assert.equal(valid.ok, true);

  const inverted = validateSettingsInput({
    warningThreshold: 800,
    dangerThreshold: 700,
    hysteresisMargin: 10,
    adcMaxValue: 1023,
  });
  assert.equal(inverted.ok, false);
  if (!inverted.ok) {
    assert.ok(inverted.errors.dangerThreshold);
  }

  const excessiveHysteresis = validateSettingsInput({
    warningThreshold: 300,
    dangerThreshold: 320,
    hysteresisMargin: 25,
    adcMaxValue: 1023,
  });
  assert.equal(excessiveHysteresis.ok, false);
});

test('filterReadingsByQuery and paginateItems slice correctly', () => {
  const readings: SensorReading[] = [
    { id: '1', deviceId: 'A', deviceCode: 'MQ6-A', rawValue: 100, gasStatus: 'NORMAL', capturedAt: '2026-11-30T01:00:00.000Z' },
    { id: '2', deviceId: 'B', deviceCode: 'MQ6-B', rawValue: 350, gasStatus: 'WARNING', capturedAt: '2026-11-30T02:00:00.000Z' },
    { id: '3', deviceId: 'A', deviceCode: 'MQ6-A', rawValue: 720, gasStatus: 'DANGER', capturedAt: '2026-11-30T03:00:00.000Z' },
    { id: '4', deviceId: 'A', deviceCode: 'MQ6-A', rawValue: 200, gasStatus: 'NORMAL', capturedAt: '2026-11-30T04:00:00.000Z' },
  ];

  const filtered = filterReadingsByQuery(readings, {
    deviceId: 'A',
    from: '2026-11-30T01:30:00.000Z',
    to: '2026-11-30T04:00:00.000Z',
  });
  assert.equal(filtered.length, 2);
  assert.deepEqual(filtered.map((r) => r.id), ['3', '4']);

  const page1 = paginateItems(readings, 1, 2);
  assert.equal(page1.totalPages, 2);
  assert.equal(page1.items.length, 2);

  const page2 = paginateItems(readings, 2, 2);
  assert.deepEqual(page2.items.map((r) => r.id), ['3', '4']);
});

test('formatAdcPercentage bounds percentage between 0 and 100', () => {
  assert.equal(formatAdcPercentage(512, 1023), 50.0);
  assert.equal(formatAdcPercentage(1500, 1023), 100);
});

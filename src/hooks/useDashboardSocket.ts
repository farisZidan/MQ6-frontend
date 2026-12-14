import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { API_BASE_URL, mapSensorReading, mapSystemEvent } from '../lib/api';
import type {
  DeviceConnectionStatus,
  GasStatus,
  SensorReading,
  SystemEvent,
} from '../shared/telemetry';

export interface GasStatusChangePayload {
  deviceId: string;
  deviceCode: string;
  previousStatus: GasStatus;
  newStatus: GasStatus;
  rawValue?: number;
  capturedAt: string;
  message: string;
}

export interface DeviceStatusUpdatePayload {
  deviceId: string;
  deviceCode: string;
  connectionStatus: DeviceConnectionStatus;
  lastSeenAt: string;
}

interface UseDashboardSocketHandlers {
  onSensorUpdate?: (reading: SensorReading) => void;
  onDeviceStatus?: (payload: DeviceStatusUpdatePayload) => void;
  onEventNew?: (event: SystemEvent) => void;
}

export function useDashboardSocket(handlers: UseDashboardSocketHandlers) {
  const [connected, setConnected] = useState(false);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    const socket: Socket = io(`${API_BASE_URL}/dashboard`, {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
    });

    socket.on('connect', () => {
      setConnected(true);
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    // Documented flat payload: { readingId, deviceId, deviceCode, rawValue, gasStatus, capturedAt }
    socket.on('sensor:update', (payload: Record<string, unknown>) => {
      const raw = (payload?.reading as Record<string, unknown> | undefined) ?? payload;
      if (!raw) return;
      handlersRef.current.onSensorUpdate?.(mapSensorReading(raw));
    });

    // Documented flat payload: { deviceId, deviceCode, connectionStatus, lastSeenAt }
    socket.on('device:status', (payload: Record<string, unknown>) => {
      const raw = (payload?.device as Record<string, unknown> | undefined) ?? payload;
      if (!raw) return;
      handlersRef.current.onDeviceStatus?.({
        deviceId: String(raw.deviceId || raw.id || ''),
        deviceCode: String(raw.deviceCode || raw.deviceId || ''),
        connectionStatus: (raw.connectionStatus || raw.status || 'OFFLINE') as DeviceConnectionStatus,
        lastSeenAt: String(raw.lastSeenAt || raw.last_seen_at || new Date().toISOString()),
      });
    });

    // Documented payload: { eventId, deviceId, deviceCode, eventType, severity, previousStatus, currentStatus, description, occurredAt }
    socket.on('event:new', (payload: Record<string, unknown>) => {
      if (!payload) return;
      handlersRef.current.onEventNew?.(mapSystemEvent(payload));
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  return { connected };
}

import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type {
  DashboardPayload,
  DeviceStatusItem,
  GasStatus,
  SensorReading,
  SystemEvent,
} from '../shared/telemetry';

export interface GasStatusChangePayload {
  deviceId: string;
  deviceCode: string;
  previousStatus: GasStatus;
  newStatus: GasStatus;
  rawValue: number;
  capturedAt: string;
  message: string;
}

export interface SensorUpdatePayload {
  reading: SensorReading;
  systemStatus: GasStatus;
  activeDevices: number;
  totalDevices: number;
}

export interface DeviceStatusPayload {
  device: DeviceStatusItem;
  activeDevices: number;
  totalDevices: number;
  systemStatus: GasStatus;
}

interface UseDashboardSocketHandlers {
  onDashboardSync?: (payload: DashboardPayload) => void;
  onSensorUpdate?: (payload: SensorUpdatePayload) => void;
  onGasStatusChange?: (payload: GasStatusChangePayload) => void;
  onDeviceStatus?: (payload: DeviceStatusPayload) => void;
  onEventNew?: (event: SystemEvent) => void;
}

export function useDashboardSocket(handlers: UseDashboardSocketHandlers) {
  const [connected, setConnected] = useState(false);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || 'https://mq6-api.home-lab-server.web.id';
    const socket: Socket = io(`${apiBaseUrl}/dashboard`, {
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

    socket.on('dashboard:sync', (payload: DashboardPayload) => {
      handlersRef.current.onDashboardSync?.(payload);
    });

    socket.on('sensor:update', (payload: SensorUpdatePayload) => {
      handlersRef.current.onSensorUpdate?.(payload);
    });

    socket.on('gas:status-change', (payload: GasStatusChangePayload) => {
      handlersRef.current.onGasStatusChange?.(payload);
    });

    socket.on('device:status', (payload: DeviceStatusPayload) => {
      handlersRef.current.onDeviceStatus?.(payload);
    });

    socket.on('event:new', (event: SystemEvent) => {
      handlersRef.current.onEventNew?.(event);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  return { connected };
}

'use client';

import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuthStore } from '@/lib/stores';
import { SOCKET_CONFIG } from '@/lib/constants/socket';

type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

interface SocketContextValue {
  socket: Socket | null;
  status: ConnectionStatus;
  isConnected: boolean;
}

const SocketContext = createContext<SocketContextValue | null>(null);

// Get Socket.IO server URL
// In production, set NEXT_PUBLIC_SOCKET_URL to your backend URL (e.g., https://manual.bitnexdial.com)
// In development, it uses the current origin with Next.js rewrite
function getSocketUrl(): string | undefined {
  if (typeof window === 'undefined') return undefined;

  const envUrl = process.env.NEXT_PUBLIC_SOCKET_URL;
  if (envUrl) {
    return envUrl;
  }

  // Use current origin (works with Next.js rewrite in dev)
  return undefined; // Socket.IO will use current origin
}

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { token, isAuthenticated } = useAuthStore();
  const socketRef = useRef<Socket | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');

  const connect = useCallback(() => {
    if (!isAuthenticated || !token) {
      return;
    }

    if (socketRef.current?.connected) {
      return;
    }

    // Disconnect existing socket if any
    if (socketRef.current) {
      socketRef.current.disconnect();
    }

    setStatus('connecting');

    const socketUrl = getSocketUrl();

    // Connect to Socket.IO server
    // Path configured via SOCKET_CONFIG constant (SSOT)
    const newSocket = io(socketUrl, {
      path: SOCKET_CONFIG.PATH,
      auth: { token },
      transports: [...SOCKET_CONFIG.TRANSPORTS],
      reconnection: true,
      reconnectionAttempts: Infinity, // Keep trying
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30000,
      timeout: 20000,
      // Force new connection on each auth change
      forceNew: true,
    });

    newSocket.on('connect', () => {
      setStatus('connected');
    });

    newSocket.on('disconnect', (reason) => {
      // Only set disconnected if not reconnecting
      if (reason === 'io server disconnect' || reason === 'io client disconnect') {
        setStatus('disconnected');
      }
      console.log('[Socket.IO] Disconnected:', reason);
    });

    newSocket.on('connect_error', (error) => {
      // Don't set error status during reconnection attempts
      if (!newSocket.active) {
        setStatus('error');
      }
      console.error('[Socket.IO] Connection error:', error.message);
    });

    newSocket.on('reconnect', (attemptNumber) => {
      setStatus('connected');
      console.log('[Socket.IO] Reconnected after', attemptNumber, 'attempts');
    });

    newSocket.on('reconnect_attempt', (attemptNumber) => {
      setStatus('connecting');
      console.log('[Socket.IO] Reconnection attempt', attemptNumber);
    });

    socketRef.current = newSocket;
    setSocket(newSocket);
  }, [isAuthenticated, token]);

  const disconnect = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
      setSocket(null);
    }
    setStatus('disconnected');
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      connect();
    } else {
      disconnect();
    }

    return () => {
      disconnect();
    };
  }, [isAuthenticated, connect, disconnect]);

  const value: SocketContextValue = {
    socket,
    status,
    isConnected: status === 'connected',
  };

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
};

/**
 * Hook to access socket connection.
 * Returns null values if used outside SocketProvider (safe to use anywhere).
 */
export const useSocket = () => {
  const context = useContext(SocketContext);

  // Return safe defaults if used outside provider
  if (!context) {
    return {
      socket: null,
      status: 'disconnected' as const,
      isConnected: false,
    };
  }

  return context;
};

export const useSocketEvent = <T = unknown,>(
  event: string,
  callback: (data: T) => void,
  deps: React.DependencyList = []
) => {
  const { socket } = useSocket();

  useEffect(() => {
    if (!socket) return;

    socket.on(event, callback);

    return () => {
      socket.off(event, callback);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, event, ...deps]);
};

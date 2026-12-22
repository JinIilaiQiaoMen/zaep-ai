"use client";

import { useCallback, useRef, useState } from 'react';
import type { Node, Edge } from '@xyflow/react';

export interface HistoryEntry {
  nodes: Node[];
  edges: Edge[];
  timestamp: number;
}

export interface Snapshot {
  nodes: Node[];
  edges: Edge[];
}

export interface HistoryState {
  undo: () => Snapshot | null;
  redo: () => Snapshot | null;
  canUndo: boolean;
  canRedo: boolean;
  pushHistory: (nodes: Node[], edges: Edge[]) => void;
  getCurrentSnapshot: () => Snapshot | null;
}

export function useHistory(maxHistorySize: number = 50): HistoryState {
  const [historyIndex, setHistoryIndex] = useState(-1);
  const historyRef = useRef<HistoryEntry[]>([]);

  const pushHistory = useCallback(
    (nodes: Node[], edges: Edge[]) => {
      const entry: HistoryEntry = {
        nodes: JSON.parse(JSON.stringify(nodes)),
        edges: JSON.parse(JSON.stringify(edges)),
        timestamp: Date.now(),
      };

      const history = historyRef.current;

      // Remove any forward history if we're not at the end
      if (historyIndex < history.length - 1) {
        history.splice(historyIndex + 1);
      }

      // Add new entry
      history.push(entry);

      // Trim if exceeding max size
      if (history.length > maxHistorySize) {
        history.shift();
      }

      setHistoryIndex(history.length - 1);
    },
    [historyIndex, maxHistorySize]
  );

  const getCurrentSnapshot = useCallback((): Snapshot | null => {
    const history = historyRef.current;
    if (historyIndex < 0 || historyIndex >= history.length) return null;
    const entry = history[historyIndex];
    return {
      nodes: JSON.parse(JSON.stringify(entry.nodes)),
      edges: JSON.parse(JSON.stringify(entry.edges)),
    };
  }, [historyIndex]);

  const undo = useCallback((): Snapshot | null => {
    if (historyIndex <= 0) return null;
    const newIndex = historyIndex - 1;
    setHistoryIndex(newIndex);
    const entry = historyRef.current[newIndex];
    return {
      nodes: JSON.parse(JSON.stringify(entry.nodes)),
      edges: JSON.parse(JSON.stringify(entry.edges)),
    };
  }, [historyIndex]);

  const redo = useCallback((): Snapshot | null => {
    const history = historyRef.current;
    if (historyIndex >= history.length - 1) return null;
    const newIndex = historyIndex + 1;
    setHistoryIndex(newIndex);
    const entry = history[newIndex];
    return {
      nodes: JSON.parse(JSON.stringify(entry.nodes)),
      edges: JSON.parse(JSON.stringify(entry.edges)),
    };
  }, [historyIndex]);

  const canUndo = historyIndex > 0;
  const canRedo = historyRef.current.length > 0 && historyIndex < historyRef.current.length - 1;

  return {
    undo,
    redo,
    canUndo,
    canRedo,
    pushHistory,
    getCurrentSnapshot,
  };
}

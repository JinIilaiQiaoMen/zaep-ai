import type { EdgeTypes } from '@xyflow/react';
import { CustomEdge } from './CustomEdge';

// edgeTypes must be defined outside of the component to prevent re-rendering
export const edgeTypes: EdgeTypes = {
  custom: CustomEdge,
};

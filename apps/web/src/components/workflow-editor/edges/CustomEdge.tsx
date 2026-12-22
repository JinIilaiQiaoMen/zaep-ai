import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type EdgeProps,
} from '@xyflow/react';

export function CustomEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps) {
  const edgeData = data as Record<string, unknown> | undefined;
  const label = (edgeData?.label as string) || '';

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        className={
          selected
            ? 'stroke-blue-400 stroke-2'
            : 'stroke-gray-400 stroke-2'
        }
      />
      {label && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            className={`px-2 py-1 rounded text-xs font-medium border ${
              selected
                ? 'bg-blue-900 text-blue-300 border-blue-400'
                : label === '否'
                ? 'bg-red-900/80 text-red-300 border-red-500/50'
                : label === '是'
                ? 'bg-green-900/80 text-green-300 border-green-500/50'
                : 'bg-gray-800 text-gray-300 border-gray-500/50'
            }`}
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

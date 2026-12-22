/**
 * 通用状态机（纯领域逻辑，零 IO）
 *
 * 交易闭环里订单、采购、履约三个域都需要「状态只能按合法边迁移、
 * 禁止跨状态直改」的约束。把这份规则抽成一个小内核，三个域各自
 * 声明自己的状态与迁移边，避免在每个数据管理器里各写一套 if/else。
 *
 * 约定：
 *   - 迁移边是**单向白名单**：不在表里的迁移一律拒绝。
 *   - 终态不可再迁出（除非显式出现在 transitions 中）。
 *   - 状态变更的**事实**由调用方追加到 *_status_log 表，本文件只判定合法性。
 */

export interface StateMachine<S extends string> {
  /** 领域名，用于错误信息 */
  name: string;
  /** 全部合法状态 */
  states: readonly S[];
  /** 初始状态 */
  initial: S;
  /** 合法迁移边：from → 允许到达的 to 列表 */
  transitions: Record<S, readonly S[]>;
  /** 终态（不再迁出） */
  terminal: readonly S[];
}

export class StateTransitionError extends Error {
  constructor(
    message: string,
    public readonly code: string = 'STATE_TRANSITION_INVALID'
  ) {
    super(message);
    this.name = 'StateTransitionError';
  }
}

export function isState<S extends string>(machine: StateMachine<S>, value: unknown): value is S {
  return typeof value === 'string' && (machine.states as readonly string[]).includes(value);
}

/** 从 from 出发可达的状态集合 */
export function nextStates<S extends string>(machine: StateMachine<S>, from: S): readonly S[] {
  return machine.transitions[from] ?? [];
}

export function canTransition<S extends string>(
  machine: StateMachine<S>,
  from: S,
  to: S
): boolean {
  if (from === to) return false;
  return nextStates(machine, from).includes(to);
}

export function isTerminal<S extends string>(machine: StateMachine<S>, state: S): boolean {
  return machine.terminal.includes(state);
}

/**
 * 断言迁移合法，非法即抛 StateTransitionError。
 * 错误信息带上「当前状态 / 目标状态 / 合法去向」，便于前端直接展示。
 */
export function assertTransition<S extends string>(
  machine: StateMachine<S>,
  from: S,
  to: S
): void {
  if (!isState(machine, from)) {
    throw new StateTransitionError(`${machine.name} 出现未知状态：${String(from)}`, 'STATE_UNKNOWN');
  }
  if (!isState(machine, to)) {
    throw new StateTransitionError(`${machine.name} 出现未知状态：${String(to)}`, 'STATE_UNKNOWN');
  }
  if (from === to) {
    throw new StateTransitionError(`${machine.name} 状态未变化（${from}）`, 'STATE_NOOP');
  }
  if (canTransition(machine, from, to)) return;

  const allowed = nextStates(machine, from);
  const hint =
    allowed.length > 0 ? `合法去向：${allowed.join(' / ')}` : '该状态为终态，不可再迁移';
  throw new StateTransitionError(
    `${machine.name} 不允许从「${from}」迁移到「${to}」。${hint}`,
    'STATE_TRANSITION_INVALID'
  );
}

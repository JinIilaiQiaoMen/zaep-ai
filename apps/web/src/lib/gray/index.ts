/**
 * 灰度上线门面
 *
 * 领域规则（开关解析 / 指标判据 / 影子比对）全部是无 IO 的纯函数，
 * 持久化在 @/storage/database/grayReleaseDataManager。
 * 业务代码只需要 `isEnabled` + `requireFlag` 两个入口做写前门控。
 */

export * from './feature-flags';
export * from './metrics';
export * from './shadow';

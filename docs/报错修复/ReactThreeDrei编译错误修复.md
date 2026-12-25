# React Three Drei 编译错误修复文档

---

## 一、错误概述

### 错误类型
**Build Error** - 构建编译错误

### 错误代码位置
`./node_modules/.pnpm/@react-three+drei@10.7.7_.../node_modules/@react-three/drei/core/Text3D.js:76:1`

### 错误严重程度
**高** - 导致项目无法正常构建和运行

---

## 二、报错内容

### 错误信息
```
x Unexpected token `...`. Expected yield, an identifier, [ or {

./node_modules/.pnpm/@react-three+drei@10.7.7_@react-three+fiber@9.6.1_@types+react@19.2.14_immer@9.0.21_react-dom_b5ycdkpghtunznvkitrvscntgi/node_modules/@react-three/drei/core/Text3D.js
Error:   x Unexpected token `...`. Expected yield, an identifier, [ or {
    ,-[C:\Users\rcg16\Downloads\project_20260427_023528\projects\node_modules\.pnpm\@react-three+drei@10.7.7_@react-three+fiber@9.6.1_@types+react@19.2.14_immer@9.0.21_react-dom_b5ycdkpghtunznvkitrvscntgi\node_modules\@react-three\drei\core\Text3D.js:76:1]
 73 |       return getTextFromChildren(children);
 74 |     }, [children]),
 75 |     label = _useMemo[0],
 76 |     ...rest = _useMemo[1];
    :     ^^^
 77 |   var args = React.useMemo(function () {
 78 |     return [label, opts];
 79 |   }, [label, opts]);
    `----

Caused by:
    Syntax Error

Import trace for requested module:
./node_modules/.pnpm/@react-three+drei@10.7.7_.../node_modules/@react-three/drei/core/Text3D.js
./node_modules/.pnpm/@react-three+drei@10.7.7_.../node_modules/@react-three/drei/index.js
./src/components/trade/Globe3D.tsx
./src/app/trade/global-dashboard/page.tsx

Next.js version: 16.1.1 (Webpack)
```

### 报错截图描述

**错误界面特征：**
- 红色错误条显示 "Unexpected token `...`"
- 指向 `Text3D.js` 文件第76行
- 使用了 `...rest` 展开语法但 Babel 无法解析
- 错误堆栈显示从 Globe3D.tsx 组件导入

---

## 三、错误原因分析

### 根本原因
1. **Babel 版本兼容性问题**：项目中存在 `.babelrc` 配置文件，导致 Next.js 使用 Babel 编译器而非默认的 SWC 编译器
2. **ES6+ 语法支持不足**：Babel 配置可能未正确配置 ES6+ 语法支持（如剩余参数语法 `...rest`）
3. **@react-three/drei 版本过高**：版本 10.7.7 使用了较新的 JavaScript 语法特性

### 技术背景
- **Next.js 16.x** 默认使用 SWC 编译器（Rust 编写，更快）
- **Babel** 是旧版编译器，需要配置预设才能支持现代 JS 语法
- **@react-three/drei** 10.x 版本使用了 ES2021+ 语法，需要相应的编译器支持

---

## 四、修复方案

### 方案一：移除 Babel 配置（推荐）

**适用场景**：项目不需要自定义 Babel 转换

**操作步骤**：

1. **重命名或删除 `.babelrc` 文件**
   ```bash
   # 方式一：重命名（推荐，保留备份）
   mv .babelrc .babelrc.bak
   
   # 方式二：直接删除
   rm .babelrc
   ```

2. **清理缓存并重启**
   ```bash
   rm -rf .next
   pnpm dev
   ```

**原理**：移除 `.babelrc` 后，Next.js 会自动使用更现代的 SWC 编译器，原生支持 ES6+ 语法

---

### 方案二：降级 @react-three/drei 包

**适用场景**：需要保留 Babel 配置的项目

**操作步骤**：

1. **修改 `package.json` 文件**，降低包版本：
   ```json
   {
     "dependencies": {
       "@react-three/drei": "^9.122.0",
       "@react-three/fiber": "^8.18.0"
     }
   }
   ```

2. **清理缓存并重新安装**
   ```bash
   rm -rf node_modules pnpm-lock.yaml .next
   pnpm install
   pnpm dev
   ```

**版本选择理由**：
- `@react-three/drei@9.122.0`：稳定版本，兼容旧版 Babel 配置
- `@react-three/fiber@8.18.0`：与 drei 9.x 版本配套使用

---

### 方案三：更新 Babel 配置

**适用场景**：需要自定义 Babel 转换且要使用最新包版本

**操作步骤**：

1. **修改 `.babelrc` 文件**，添加 ES6+ 支持：
   ```json
   {
     "presets": [
       "next/babel",
       ["@babel/preset-env", { "targets": { "node": "current" } }]
     ],
     "plugins": ["@babel/plugin-proposal-object-rest-spread"]
   }
   ```

2. **安装必要的 Babel 插件**
   ```bash
   pnpm add -D @babel/preset-env @babel/plugin-proposal-object-rest-spread
   ```

3. **清理缓存并重启**
   ```bash
   rm -rf .next
   pnpm dev
   ```

---

## 五、推荐修复方案

| 方案 | 优点 | 缺点 | 适用场景 |
|------|------|------|----------|
| **方案一** | 最简单、性能最好 | 无法使用自定义 Babel 转换 | 大多数场景 |
| **方案二** | 兼容性强 | 无法使用最新包特性 | 需要保留 Babel |
| **方案三** | 功能最完整 | 配置复杂、性能较差 | 高级定制需求 |

**推荐选择方案一**：移除 `.babelrc`，让 Next.js 使用 SWC 编译器

---

## 六、验证修复结果

### 验证步骤

1. **启动开发服务器**
   ```bash
   pnpm dev
   ```

2. **检查控制台输出**
   - ✅ 无编译错误
   - ✅ 服务器正常启动
   - ✅ 页面可以正常访问

3. **访问测试页面**
   ```
   http://localhost:5002/trade/global-dashboard
   ```

### 修复成功标志

- ✅ 编译成功，无 "Unexpected token" 错误
- ✅ 3D 地球可以正常渲染
- ✅ 业务节点、流向线等功能正常工作

---

## 七、预防措施

### 1. 定期检查依赖版本
```bash
# 检查过时依赖
pnpm outdated
```

### 2. 避免混合使用编译器
- 尽量使用 Next.js 默认的 SWC 编译器
- 仅在需要特殊转换时使用 Babel

### 3. 保持依赖版本兼容性
- @react-three/drei 和 @react-three/fiber 版本需要匹配
- 参考官方文档确认版本兼容性

### 4. 保留配置文件备份
- 修改配置前备份文件
- 使用版本控制管理配置变更

---

## 八、参考资源

- [Next.js Compiler (SWC)](https://nextjs.org/docs/architecture/nextjs-compiler)
- [@react-three/drei GitHub](https://github.com/pmndrs/drei)
- [Babel 预设配置](https://babeljs.io/docs/en/babel-preset-env)

---

**文档版本**: v1.0  
**创建时间**: 2026-05-19  
**修复状态**: ✅ 已修复  
**修复人**: BUFF

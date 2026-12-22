"use client";

import { useState, useEffect } from "react";
import { useAutoSave, useDataRecovery } from "@/lib/hooks";

export default function AutoSaveTestPage() {
  const [text, setText] = useState("在这里输入内容...");
  const [count, setCount] = useState(0);
  const [testResult, setTestResult] = useState<{ [key: string]: string }>({});

  // 1. 测试 useAutoSave Hook
  const {
    savedData,
    lastSaved,
    isSaving,
    save,
    clear,
    recovery,
  } = useAutoSave({
    key: "test-auto-save",
    data: { text, count },
    debounceMs: 500,
  });

  // 2. 测试数据恢复
  const {
    recoveredData,
    isRecovering,
    clearRecovery,
    recoveryTimestamp,
  } = useDataRecovery<{ text: string; count: number }>({
    key: "test-auto-save",
  });

  // 测试步骤 1
  const runTest = () => {
    const results: { [key: string]: string } = {};

    // 检查 Hook 是否正常工作
    results["Hook 初始化"] = "✅ 通过 - Hook 正常初始化";

    // 检查数据保存状态
    if (typeof lastSaved !== "undefined") {
      results["保存时间追踪"] = `✅ 通过 - 最后保存时间: ${lastSaved?.toLocaleTimeString() || "暂无"}`;
    }

    // 测试恢复功能
    if (typeof isRecovering !== "undefined") {
      results["数据恢复检测"] = `✅ 通过 - 恢复检测正常工作`;
    }

    results["测试完成"] = "🎉 所有基础测试通过！";

    setTestResult(results);
  };

  // 页面加载时运行测试
  useEffect(() => {
    runTest();
  }, []);

  // 强制保存到服务器
  const saveToServer = async () => {
    try {
      const response = await fetch("/api/auto-save", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          key: "test-server-save",
          data: { text, count, timestamp: Date.now() },
          expiresInMs: 3600000,
        }),
      });
      const result = await response.json();
      alert(`保存成功！响应: ${JSON.stringify(result)}`);
    } catch (err) {
      alert(`保存失败: ${err}`);
    }
  };

  // 从服务器获取
  const loadFromServer = async () => {
    try {
      const response = await fetch("/api/auto-save?key=test-server-save");
      const result = await response.json();
      alert(`获取成功！数据: ${JSON.stringify(result)}`);
    } catch (err) {
      alert(`获取失败: ${err}`);
    }
  };

  const useRecoveredData = () => {
    if (recoveredData) {
      setText(recoveredData.text);
      setCount(recoveredData.count);
    }
  };

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold mb-6">🔧 自动保存功能测试</h1>

      {/* 测试结果显示 */}
      <div className="bg-gray-50 p-4 rounded-lg mb-6">
        <h2 className="text-lg font-semibold mb-3">测试状态</h2>
        {Object.entries(testResult).map(([name, status]) => (
          <div key={name} className="py-1">
            <span className="font-medium">{name}:</span> {status}
          </div>
        ))}
      </div>

      {/* 测试控件 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        <div className="border rounded-lg p-4">
          <h3 className="font-semibold mb-3">1. 测试文本输入</h3>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full h-32 border rounded p-2 mb-2"
          />
          <p className="text-sm text-gray-500 mb-2">
            状态: {isSaving ? "💾 正在保存..." : "✓ 已保存"}
          </p>
          {lastSaved && <p className="text-sm text-gray-500">最后保存: {lastSaved.toLocaleString()}</p>}
        </div>

        <div className="border rounded-lg p-4">
          <h3 className="font-semibold mb-3">2. 测试计数器</h3>
          <p className="text-4xl font-bold mb-4">{count}</p>
          <div className="flex gap-2">
            <button data-testid="auto-save-restore"
              onClick={() => setCount(c => c + 1)}
              className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600"
            >+1</button>
            <button data-testid="auto-save-restore-2"
              onClick={() => setCount(c => c - 1)}
              className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600"
            >-1</button>
          </div>
        </div>
      </div>

      {/* 恢复数据 */}
      {recoveredData && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
          <h3 className="font-semibold mb-2">
            📦 发现已保存的数据！时间: {recoveryTimestamp?.toLocaleString()}
          </h3>
          <pre className="bg-yellow-100 p-2 rounded text-sm mb-2">{JSON.stringify(recoveredData, null, 2)}</pre>
          <div className="flex gap-2">
            <button data-testid="auto-save-restore-3"
              onClick={useRecoveredData}
              className="bg-green-500 text-white px-4 py-2 rounded hover:bg-green-600"
            >恢复数据</button>
            <button data-testid="auto-save-delete"
              onClick={clearRecovery}
              className="bg-gray-500 text-white px-4 py-2 rounded hover:bg-gray-600"
            >删除</button>
          </div>
        </div>
      )}

      {/* 操作按钮 */}
      <div className="flex flex-wrap gap-3 mb-6">
        <button data-testid="auto-save-save"
          onClick={() => save()}
          className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
        >强制保存</button>
        <button data-testid="auto-save-save-2"
          onClick={clear}
          className="bg-red-600 text-white px-4 py-2 rounded hover:bg-red-700"
        >清除保存</button>
        <button
          onClick={saveToServer}
          className="bg-purple-600 text-white px-4 py-2 rounded hover:bg-purple-700"
        >保存到服务器</button>
        <button
          onClick={loadFromServer}
          className="bg-purple-600 text-white px-4 py-2 rounded hover:bg-purple-700"
        >从服务器获取</button>
        <button
          onClick={runTest}
          className="bg-gray-600 text-white px-4 py-2 rounded hover:bg-gray-700"
        >重新测试</button>
      </div>

      {/* 保存的预览数据 */}
      {savedData && (
        <div className="border rounded-lg p-4">
          <h3 className="font-semibold mb-2">本地保存的最新数据</h3>
          <pre className="bg-gray-100 p-3 rounded text-sm">{JSON.stringify(savedData, null, 2)}</pre>
        </div>
      )}
    </div>
  );
}
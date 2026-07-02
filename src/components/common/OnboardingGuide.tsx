"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Rocket,
  BookOpen,
  Bot,
  Workflow,
  ChevronRight,
  ChevronLeft,
  Check,
  Sparkles,
  ArrowRight,
} from "lucide-react";

/**
 * M4-1.1 新手引导组件
 * 5步引导流程，让新用户快速了解产品
 */

interface OnboardingStep {
  id: number;
  title: string;
  description: string;
  icon: React.ReactNode;
  action: string;
  route?: string;
}

const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: 1,
    title: "认识智元 AI 中台",
    description: "智元是企业级AI智能化管理平台，集成 Agent、知识库、工作流三大核心能力，帮你用 AI 解决实际问题。",
    icon: <Sparkles className="h-10 w-10 text-blue-400" />,
    action: "开始探索",
  },
  {
    id: 2,
    title: "试试 AI 对话",
    description: "和 AI 助手开始一段对话，它能调用工具、检索知识库、帮你完成各种任务。试试输入问题或使用 / 快捷指令。",
    icon: <Bot className="h-10 w-10 text-green-400" />,
    action: "开始对话",
    route: "/agent-console/chat",
  },
  {
    id: 3,
    title: "创建你的知识库",
    description: "上传文档到知识库，AI 就能基于你的资料回答问题。支持 PDF、Word、Excel 等格式。",
    icon: <BookOpen className="h-10 w-10 text-purple-400" />,
    action: "创建知识库",
    route: "/agent-console/knowledge",
  },
  {
    id: 4,
    title: "编排一个工作流",
    description: "工作流可以把多个步骤串起来自动化。从模板库选一个试试，或者自己拖拽创建。",
    icon: <Workflow className="h-10 w-10 text-cyan-400" />,
    action: "查看工作流",
    route: "/agent-console/workflows",
  },
  {
    id: 5,
    title: "你准备好了！",
    description: "你已经了解了核心功能。现在可以自由探索更多模块：RPA自动化、多智能体协作、技能系统等。",
    icon: <Rocket className="h-10 w-10 text-orange-400" />,
    action: "开始使用",
  },
];

interface OnboardingGuideProps {
  /** 完成引导后的回调 */
  onComplete?: () => void;
  /** 跳过引导后的回调 */
  onSkip?: () => void;
}

export function OnboardingGuide({ onComplete, onSkip }: OnboardingGuideProps) {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState(0);
  const [completed, setCompleted] = useState(false);

  const step = ONBOARDING_STEPS[currentStep];
  const progress = ((currentStep + 1) / ONBOARDING_STEPS.length) * 100;

  const handleNext = useCallback(() => {
    if (currentStep < ONBOARDING_STEPS.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      setCompleted(true);
      onComplete?.();
    }
  }, [currentStep, onComplete]);

  const handlePrev = useCallback(() => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  }, [currentStep]);

  const handleSkip = useCallback(() => {
    setCompleted(true);
    onComplete?.();
    onSkip?.();
  }, [onComplete, onSkip]);

  const handleAction = useCallback(() => {
    if (step.route) {
      router.push(step.route);
    }
    handleNext();
  }, [step, handleNext, router]);

  if (completed) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[300px] text-center space-y-4">
        <div className="flex items-center justify-center w-16 h-16 rounded-full bg-green-900/30 border border-green-500/30">
          <Check className="h-8 w-8 text-green-400" />
        </div>
        <h2 className="text-xl font-bold text-gray-200">引导完成</h2>
        <p className="text-sm text-gray-500">你可以随时通过帮助中心重新查看引导</p>
        <Button
          onClick={onSkip}
          className="bg-blue-600 hover:bg-blue-700 text-white"
        >
          开始使用智元
          <ArrowRight className="h-4 w-4 ml-1" />
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto space-y-4">
      {/* 进度条 */}
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs text-gray-500">
          步骤 {currentStep + 1} / {ONBOARDING_STEPS.length}
        </span>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleSkip}
          className="text-xs text-gray-500 hover:text-gray-300"
        >
          跳过引导
        </Button>
      </div>
      <Progress value={progress} className="h-1 bg-gray-800 [&>div]:bg-blue-500" />

      {/* 步骤卡片 */}
      <Card className="border-gray-800 bg-gray-950/50 overflow-hidden">
        <CardContent className="py-8 flex flex-col items-center gap-4">
          {/* 图标 */}
          <div className="flex items-center justify-center w-20 h-20 rounded-full bg-gray-900/50 border border-gray-800">
            {step.icon}
          </div>

          {/* 标题 */}
          <h2 className="text-xl font-bold text-gray-200">{step.title}</h2>

          {/* 描述 */}
          <p className="text-sm text-gray-400 text-center max-w-[360px] leading-relaxed">
            {step.description}
          </p>

          {/* 步骤指示器 */}
          <div className="flex gap-1 mt-2">
            {ONBOARDING_STEPS.map((s, i) => (
              <div
                key={s.id}
                className={`w-2 h-2 rounded-full transition-all ${
                  i === currentStep ? "bg-blue-400 w-6" : i < currentStep ? "bg-blue-400/60" : "bg-gray-600"
                }`}
              />
            ))}
          </div>

          {/* 操作按钮 */}
          <div className="flex gap-3 mt-4">
            {currentStep > 0 && (
              <Button
                variant="outline"
                onClick={handlePrev}
                className="gap-1 text-gray-400 border-gray-700 hover:bg-gray-800"
              >
                <ChevronLeft className="h-4 w-4" />
                上一步
              </Button>
            )}
            <Button
              onClick={handleAction}
              className="gap-1 bg-blue-600 hover:bg-blue-700 text-white"
            >
              {step.action}
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default OnboardingGuide;

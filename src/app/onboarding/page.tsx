"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  Bot,
  BookOpen,
  MessageSquare,
  Settings,
  ArrowRight,
  ArrowLeft,
  Check,
  Sparkles,
  Rocket,
  ChevronRight,
} from "lucide-react";

const ONBOARDING_STEPS = [
  {
    id: "welcome",
    title: "欢迎来到智元AI中台",
    description: "让我们快速了解平台的核心功能，帮您快速上手",
    icon: <Rocket className="h-12 w-12" />,
    content: (
      <div className="space-y-4">
        <p className="text-muted-foreground">
          智元AI中台是您的企业AI助手管理平台。在这里，您可以：
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { icon: <Bot className="h-5 w-5" />, title: "创建智能体", desc: "配置AI助手，让它理解您的业务" },
            { icon: <BookOpen className="h-5 w-5" />, title: "构建知识库", desc: "上传文档，让AI拥有专业知识" },
            { icon: <MessageSquare className="h-5 w-5" />, title: "智能对话", desc: "与AI助手对话，获取专业建议" },
            { icon: <Settings className="h-5 w-5" />, title: "工作流自动化", desc: "编排自动化流程，提升效率" },
          ].map((item) => (
            <div key={item.title} className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
              <div className="text-primary mt-0.5">{item.icon}</div>
              <div>
                <p className="font-medium text-sm">{item.title}</p>
                <p className="text-xs text-muted-foreground">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
  },
  {
    id: "first-agent",
    title: "创建您的第一个智能体",
    description: "智能体是AI中台的核心，让我们来创建一个",
    icon: <Bot className="h-12 w-12" />,
    content: (
      <div className="space-y-4">
        <p className="text-muted-foreground">智能体是具备特定能力的AI助手。您可以根据业务需求创建不同类型的智能体：</p>
        <div className="space-y-2">
          {[
            { name: "客服助手", desc: "自动回答客户问题，7×24小时在线" },
            { name: "文档分析", desc: "智能分析文档内容，提取关键信息" },
            { name: "营销文案", desc: "生成营销文案、社交媒体内容" },
            { name: "数据分析", desc: "分析业务数据，生成洞察报告" },
          ].map((item) => (
            <div key={item.name} className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50 cursor-pointer">
              <div>
                <p className="font-medium text-sm">{item.name}</p>
                <p className="text-xs text-muted-foreground">{item.desc}</p>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </div>
          ))}
        </div>
      </div>
    ),
  },
  {
    id: "knowledge-base",
    title: "上传您的知识文档",
    description: "让AI拥有您的专业知识",
    icon: <BookOpen className="h-12 w-12" />,
    content: (
      <div className="space-y-4">
        <p className="text-muted-foreground">
          知识库让智能体拥有专业领域的知识。上传您的文档，AI将自动学习并运用：
        </p>
        <div className="grid grid-cols-2 gap-3">
          {[
            { type: "PDF文档", ext: ".pdf" },
            { type: "Word文档", ext: ".docx" },
            { type: "Excel表格", ext: ".xlsx" },
            { type: "图片OCR", ext: ".png/.jpg" },
            { type: "网页链接", ext: "URL" },
            { type: "纯文本", ext: ".txt/.md" },
          ].map((item) => (
            <div key={item.type} className="text-center p-3 rounded-lg border">
              <p className="font-medium text-sm">{item.type}</p>
              <p className="text-xs text-muted-foreground">{item.ext}</p>
            </div>
          ))}
        </div>
      </div>
    ),
  },
  {
    id: "complete",
    title: "一切就绪！",
    description: "您已了解核心功能，开始探索吧",
    icon: <Sparkles className="h-12 w-12" />,
    content: (
      <div className="space-y-4">
        <div className="text-center py-4">
          <div className="h-20 w-20 rounded-full bg-green-100 text-green-600 flex items-center justify-center mx-auto mb-4">
            <Check className="h-10 w-10" />
          </div>
          <p className="text-lg font-semibold">恭喜！您已完成新手引导</p>
        </div>
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground text-center">接下来您可以：</p>
          {[
            { label: "前往智能体控制台，创建您的第一个智能体", path: "/agent-console/chat" },
            { label: "上传文档到知识库，让AI学习您的专业知识", path: "/support/knowledge" },
            { label: "查看订阅套餐，升级获取更多功能", path: "/support/subscription" },
          ].map((item) => (
            <div key={item.path} className="flex items-center gap-2 p-2 rounded text-sm">
              <Check className="h-4 w-4 text-green-500" />
              <span className="text-muted-foreground">{item.label}</span>
            </div>
          ))}
        </div>
      </div>
    ),
  },
];

export default function OnboardingPage() {
  const [currentStep, setCurrentStep] = useState(0);
  const [userName, setUserName] = useState("");
  const router = useRouter();

  useEffect(() => {
    try {
      const userStr = localStorage.getItem("user");
      if (userStr) {
        const user = JSON.parse(userStr);
        setUserName(user.name || user.email || "用户");
      }
    } catch {}
  }, []);

  const step = ONBOARDING_STEPS[currentStep];
  const progress = ((currentStep + 1) / ONBOARDING_STEPS.length) * 100;

  const handleNext = () => {
    if (currentStep < ONBOARDING_STEPS.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      localStorage.setItem("onboarding_completed", "true");
      router.push("/agent-console/chat");
    }
  };

  const handleSkip = () => {
    localStorage.setItem("onboarding_completed", "true");
    router.push("/agent-console/chat");
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-2xl">
        <div className="mb-8">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-muted-foreground">
              步骤 {currentStep + 1} / {ONBOARDING_STEPS.length}
            </span>
            <button onClick={handleSkip} className="text-sm text-muted-foreground hover:text-foreground">
              跳过引导
            </button>
          </div>
          <Progress value={progress} className="h-2" />
        </div>

        <Card>
          <CardHeader className="text-center pb-2">
            <div className="mx-auto mb-4 text-primary">{step.icon}</div>
            <CardTitle className="text-xl">{step.title}</CardTitle>
            {userName && currentStep === 0 && (
              <CardDescription className="text-base mt-1">
                你好，{userName}！{step.description}
              </CardDescription>
            )}
            {!(userName && currentStep === 0) && (
              <CardDescription>{step.description}</CardDescription>
            )}
          </CardHeader>
          <CardContent className="pb-6">
            {step.content}

            <div className="flex items-center justify-between mt-8 pt-4 border-t">
              <Button
                variant="ghost"
                onClick={() => setCurrentStep(Math.max(0, currentStep - 1))}
                disabled={currentStep === 0}
              >
                <ArrowLeft className="h-4 w-4 mr-1" />
                上一步
              </Button>
              <Button onClick={handleNext}>
                {currentStep === ONBOARDING_STEPS.length - 1 ? (
                  <>
                    开始使用
                    <Rocket className="ml-2 h-4 w-4" />
                  </>
                ) : (
                  <>
                    下一步
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

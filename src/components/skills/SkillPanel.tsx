"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Code,
  TestTube,
  Rocket,
  Shield,
  Lightbulb,
  Search,
  FileCheck,
  Bug,
  Zap,
  Users,
  Sparkles,
  BookOpen,
  Target,
  Layers,
  Clock,
  CheckCircle,
  ArrowRight,
  Wrench,
  Eye,
} from "lucide-react";

interface Skill {
  name: string;
  description: string;
  category: string;
  icon: any;
  color: string;
}

const skills: Skill[] = [
  {
    name: "ideation",
    description: "产品构思阶段，帮助明确需求和方向",
    category: "planning",
    icon: Lightbulb,
    color: "text-yellow-500",
  },
  {
    name: "ceo-review",
    description: "商业价值评审，评估产品是否值得做",
    category: "planning",
    icon: Target,
    color: "text-purple-500",
  },
  {
    name: "eng-review",
    description: "技术可行性评审，评估架构方案",
    category: "planning",
    icon: Layers,
    color: "text-blue-500",
  },
  {
    name: "architect",
    description: "系统架构设计和咨询服务",
    category: "planning",
    icon: Wrench,
    color: "text-indigo-500",
  },
  {
    name: "review",
    description: "代码审查，发现潜在问题",
    category: "development",
    icon: FileCheck,
    color: "text-green-500",
  },
  {
    name: "debug",
    description: "系统性调试，追踪问题根因",
    category: "development",
    icon: Bug,
    color: "text-red-500",
  },
  {
    name: "test",
    description: "测试用例生成和测试策略规划",
    category: "testing",
    icon: TestTube,
    color: "text-cyan-500",
  },
  {
    name: "benchmark",
    description: "性能基准测试和分析",
    category: "testing",
    icon: Zap,
    color: "text-orange-500",
  },
  {
    name: "deploy",
    description: "发布检查和部署流程指导",
    category: "deployment",
    icon: Rocket,
    color: "text-emerald-500",
  },
  {
    name: "security",
    description: "安全审计，OWASP + STRIDE",
    category: "security",
    icon: Shield,
    color: "text-red-600",
  },
];

const categories = [
  { id: "planning", name: "📋 产品规划", icon: Lightbulb },
  { id: "development", name: "💻 代码开发", icon: Code },
  { id: "testing", name: "🧪 测试", icon: TestTube },
  { id: "deployment", name: "🚀 部署", icon: Rocket },
  { id: "security", name: "🔒 安全", icon: Shield },
];

interface SkillPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectSkill: (skill: string) => void;
}

export function SkillPanel({ open, onOpenChange, onSelectSkill }: SkillPanelProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("planning");
  const [selectedSkill, setSelectedSkill] = useState<Skill | null>(null);

  const filteredSkills = skills.filter(skill => skill.category === selectedCategory);

  const handleSelectSkill = (skill: Skill) => {
    setSelectedSkill(skill);
    onSelectSkill(`/${skill.name}`);
    onOpenChange(false);
    setSelectedSkill(null);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            智元技能中心
          </DialogTitle>
          <DialogDescription>
            选择一个技能来增强你的开发流程，支持 10 种专业技能（完全自主知识产权）
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-4 flex-1 overflow-hidden">
          <div className="w-48 border-r pr-4">
            <div className="space-y-1">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                    selectedCategory === cat.id
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-muted"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-hidden">
            <ScrollArea className="h-full pr-4">
              <div className="space-y-2">
                {filteredSkills.map((skill) => {
                  const Icon = skill.icon;
                  return (
                    <button
                      key={skill.name}
                      onClick={() => handleSelectSkill(skill)}
                      className="w-full text-left p-4 rounded-lg border hover:border-primary hover:bg-primary/5 transition-all group"
                    >
                      <div className="flex items-start gap-3">
                        <div className={`p-2 rounded-lg bg-muted ${skill.color}`}>
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-medium">/{skill.name}</span>
                            <Badge variant="outline" className="text-xs">
                              {skill.category}
                            </Badge>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {skill.description}
                          </p>
                        </div>
                        <ArrowRight className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </ScrollArea>
          </div>
        </div>

        <div className="border-t pt-4 mt-4">
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              <span>点击技能直接使用</span>
            </div>
            <div className="flex items-center gap-1">
              <BookOpen className="h-3 w-3" />
              <span>输入 /技能名 也可以</span>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function SkillQuickButton({
  skill,
  onClick,
}: {
  skill: Skill;
  onClick: () => void;
}) {
  const Icon = skill.icon;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          onClick={onClick}
          className="gap-2"
        >
          <Icon className={`h-4 w-4 ${skill.color}`} />
          <span>/{skill.name}</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        <p>{skill.description}</p>
      </TooltipContent>
    </Tooltip>
  );
}

export default SkillPanel;

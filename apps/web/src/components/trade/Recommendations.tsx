"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Lightbulb, TrendingUp, ArrowRight } from "lucide-react";

interface DimensionScore {
  label: string;
  score: number;
  color: string;
}

interface RecommendationsProps {
  recommendations: string[];
  dimensionScores?: {
    revenue: number;
    customer: number;
    product: number;
    supplyChain: number;
  };
}

const scoreColor = (score: number): string => {
  if (score >= 80) return "text-green-600";
  if (score >= 60) return "text-amber-600";
  return "text-red-600";
};

const scoreBg = (score: number): string => {
  if (score >= 80) return "bg-green-500";
  if (score >= 60) return "bg-amber-500";
  return "bg-red-500";
};

const scoreLabel = (score: number): string => {
  if (score >= 80) return "健康";
  if (score >= 60) return "关注";
  return "风险";
};

export function Recommendations({
  recommendations,
  dimensionScores,
}: RecommendationsProps) {
  const dimensions: DimensionScore[] = dimensionScores
    ? [
        { label: "营收", score: dimensionScores.revenue, color: scoreColor(dimensionScores.revenue) },
        { label: "客户", score: dimensionScores.customer, color: scoreColor(dimensionScores.customer) },
        { label: "产品", score: dimensionScores.product, color: scoreColor(dimensionScores.product) },
        { label: "供应链", score: dimensionScores.supplyChain, color: scoreColor(dimensionScores.supplyChain) },
      ]
    : [];

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Lightbulb className="h-4 w-4 text-amber-500" />
          行动建议
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* 维度评分 */}
        {dimensions.length > 0 && (
          <div>
            <p className="text-xs text-muted-foreground mb-3 font-medium">
              四维度健康评分
            </p>
            <div className="grid grid-cols-2 gap-3">
              {dimensions.map((dim) => (
                <div
                  key={dim.label}
                  className="p-3 rounded-lg border bg-gray-50/50"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium">{dim.label}</span>
                    <Badge
                      variant="outline"
                      className={`text-xs ${dim.color} border-current`}
                    >
                      {scoreLabel(dim.score)}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${scoreBg(dim.score)}`}
                        style={{ width: `${dim.score}%` }}
                      />
                    </div>
                    <span className={`text-sm font-bold ${dim.color}`}>
                      {dim.score}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 建议列表 */}
        <div>
          <p className="text-xs text-muted-foreground mb-3 font-medium">
            优先执行建议
          </p>
          <div className="space-y-2">
            {recommendations.map((rec, index) => (
              <div
                key={index}
                className="flex items-start gap-3 p-3 rounded-lg border border-blue-100 bg-blue-50/50 hover:bg-blue-50 transition-colors"
              >
                <div className="mt-0.5 flex-shrink-0 w-5 h-5 rounded-full bg-blue-500 text-white flex items-center justify-center text-xs font-bold">
                  {index + 1}
                </div>
                <div className="flex-1">
                  <p className="text-sm text-blue-900">{rec}</p>
                </div>
                <ArrowRight className="h-4 w-4 text-blue-400 flex-shrink-0 mt-0.5" />
              </div>
            ))}
          </div>
        </div>

        {recommendations.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-4">
            正在进行 AI 分析，建议将在分析完成后生成...
          </p>
        )}
      </CardContent>
    </Card>
  );
}

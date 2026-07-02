"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  AlertTriangle,
  Package,
  CreditCard,
  Users,
  Truck,
  ChevronRight,
} from "lucide-react";
import type { AnalysisWarning } from "@/lib/trade-data";

interface RiskWarningsProps {
  warnings: AnalysisWarning[];
}

const typeIcons: Record<string, React.ReactNode> = {
  stock: <Package className="h-4 w-4" />,
  payment: <CreditCard className="h-4 w-4" />,
  customer: <Users className="h-4 w-4" />,
  supplier: <Truck className="h-4 w-4" />,
};

const typeLabels: Record<string, string> = {
  stock: "库存",
  payment: "账款",
  customer: "客户",
  supplier: "供应商",
};

export function RiskWarnings({ warnings }: RiskWarningsProps) {
  if (warnings.length === 0) {
    return (
      <Card className="border-green-200 bg-green-50/50">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2 text-green-700">
            <AlertTriangle className="h-4 w-4" />
            业务预警
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-green-600">
            ✅ 当前时间范围内未检测到明显风险信号
          </p>
        </CardContent>
      </Card>
    );
  }

  const dangerCount = warnings.filter((w) => w.level === "danger").length;
  const warningCount = warnings.filter((w) => w.level === "warning").length;

  return (
    <Card
      className={
        dangerCount > 0 ? "border-red-200 bg-red-50/50" : "border-amber-200 bg-amber-50/50"
      }
    >
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <AlertTriangle
            className={`h-4 w-4 ${
              dangerCount > 0 ? "text-red-600" : "text-amber-600"
            }`}
          />
          <span>业务预警</span>
          {dangerCount > 0 && (
            <Badge className="ml-2 bg-red-100 text-red-700 border-red-200">
              {dangerCount} 严重
            </Badge>
          )}
          {warningCount > 0 && (
            <Badge className="ml-1 bg-amber-100 text-amber-700 border-amber-200">
              {warningCount} 注意
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {warnings.map((warning, index) => (
            <div
              key={index}
              className={`flex items-start gap-3 p-3 rounded-lg border transition-colors ${
                warning.level === "danger"
                  ? "bg-red-50 border-red-200 hover:bg-red-100"
                  : "bg-amber-50 border-amber-200 hover:bg-amber-100"
              }`}
            >
              <div
                className={`mt-0.5 p-1.5 rounded-full ${
                  warning.level === "danger"
                    ? "bg-red-200 text-red-700"
                    : "bg-amber-200 text-amber-700"
                }`}
              >
                {typeIcons[warning.type] || <AlertTriangle className="h-4 w-4" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <Badge
                    variant="outline"
                    className={`text-xs ${
                      warning.level === "danger"
                        ? "border-red-300 text-red-700"
                        : "border-amber-300 text-amber-700"
                    }`}
                  >
                    {typeLabels[warning.type] || warning.type}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={
                      warning.level === "danger"
                        ? "text-xs border-red-300 text-red-700 bg-red-100"
                        : "text-xs border-amber-300 text-amber-700 bg-amber-100"
                    }
                  >
                    {warning.level === "danger" ? "严重" : "注意"}
                  </Badge>
                </div>
                <p
                  className={`text-sm font-medium ${
                    warning.level === "danger" ? "text-red-800" : "text-amber-800"
                  }`}
                >
                  {warning.message}
                </p>
                {warning.detail && (
                  <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                    <ChevronRight className="h-3 w-3" />
                    {warning.detail}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

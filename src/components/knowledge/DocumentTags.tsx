"use client";

import { useState, useRef } from "react";
import { X, Plus, Tag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { DocumentTag } from "./types";
import { tagColorOptions } from "./types";

interface DocumentTagsProps {
  tags: DocumentTag[];
  availableTags?: DocumentTag[];
  onAdd?: (tag: DocumentTag) => void;
  onRemove?: (tagId: string) => void;
  onCreate?: (name: string, color: string) => void;
  readOnly?: boolean;
  className?: string;
}

function getTagStyleClasses(color: string) {
  const option = tagColorOptions.find((o) => o.color === color) || tagColorOptions[0];
  return {
    bg: option.bg,
    text: option.text,
  };
}

export function DocumentTags({
  tags,
  availableTags = [],
  onAdd,
  onRemove,
  onCreate,
  readOnly = false,
  className,
}: DocumentTagsProps) {
  const [isCreating, setIsCreating] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const [selectedColor, setSelectedColor] = useState(tagColorOptions[0].color);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleCreate = () => {
    const name = newTagName.trim();
    if (!name) return;

    onCreate?.(name, selectedColor);
    onAdd?.({ id: `tag-${Date.now()}`, name, color: selectedColor });
    setNewTagName("");
    setIsCreating(false);
  };

  const suggestedTags = availableTags.filter(
    (available) => !tags.some((t) => t.name === available.name)
  );

  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {tags.length === 0 && !readOnly && (
        <span className="text-xs text-muted-foreground mr-1">无标签</span>
      )}

      {tags.map((tag) => {
        const style = getTagStyleClasses(tag.color);
        return (
          <Badge
            key={tag.id}
            variant="outline"
            className={cn(
              "gap-1 px-2 py-0.5 text-xs font-normal cursor-default",
              style.bg,
              style.text,
              "border-transparent"
            )}
          >
            <Tag className="h-3 w-3" />
            {tag.name}
            {!readOnly && onRemove && (
              <button
                onClick={() => onRemove(tag.id)}
                className="ml-0.5 rounded-sm hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </Badge>
        );
      })}

      {!readOnly && (
        <Popover open={isCreating} onOpenChange={setIsCreating}>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <Plus className="h-3 w-3 mr-1" />
              标签
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-64 p-3" align="start">
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium">新标签</label>
                <Input
                  ref={inputRef}
                  placeholder="输入标签名称"
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleCreate();
                  }}
                  className="h-8 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium">颜色</label>
                <div className="flex flex-wrap gap-1.5">
                  {tagColorOptions.map((option) => (
                    <button
                      key={option.color}
                      onClick={() => setSelectedColor(option.color)}
                      className={cn(
                        "w-6 h-6 rounded-full border-2 transition-all",
                        selectedColor === option.color
                          ? "border-foreground scale-110"
                          : "border-transparent hover:scale-105"
                      )}
                      style={{ backgroundColor: option.color }}
                    />
                  ))}
                </div>
              </div>

              {suggestedTags.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">已有标签</label>
                  <div className="flex flex-wrap gap-1">
                    {suggestedTags.map((tag) => {
                      const style = getTagStyleClasses(tag.color);
                      return (
                        <button
                          key={tag.id}
                          onClick={() => {
                            onAdd?.(tag);
                            setIsCreating(false);
                          }}
                          className={cn(
                            "text-xs px-2 py-0.5 rounded-full border",
                            style.bg,
                            style.text,
                            "border-transparent hover:opacity-80"
                          )}
                        >
                          {tag.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => setIsCreating(false)}
                >
                  取消
                </Button>
                <Button
                  size="sm"
                  className="h-7 px-2 text-xs"
                  disabled={!newTagName.trim()}
                  onClick={handleCreate}
                >
                  添加
                </Button>
              </div>
            </div>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}

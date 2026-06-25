"use client"

import { toast as sonnerToast, type ExternalToast } from "sonner"

type ToastVariant = "default" | "destructive"

interface ToastProps {
  title?: string
  description?: string
  variant?: ToastVariant
  action?: React.ReactNode
}

export function useToast() {
  const toast = (props: ToastProps) => {
    const { title, description, variant, action } = props
    
    const options: ExternalToast = {
      description,
      action,
    }
    
    if (variant === "destructive") {
      return sonnerToast.error(title || "", options)
    }
    
    return sonnerToast.success(title || "", options)
  }

  return { toast }
}

export { sonnerToast as toast }

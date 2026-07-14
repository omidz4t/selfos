import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      closeButton={false}
      duration={2500}
      gap={8}
      icons={{
        success: <CircleCheckIcon className="size-3 text-green-600 dark:text-green-500" />,
        info: <InfoIcon className="size-3 text-muted-foreground" />,
        warning: <TriangleAlertIcon className="size-3 text-amber-600 dark:text-amber-500" />,
        error: <OctagonXIcon className="size-3 text-destructive" />,
        loading: <Loader2Icon className="size-3 animate-spin text-muted-foreground" />,
      }}
      toastOptions={{
        classNames: {
          toast:
            "!py-1.5 !px-3 !gap-2 !min-h-0 !max-w-sm !text-xs !shadow-sm !rounded-md !border-border/50 !bg-background/90 backdrop-blur-sm",
          title: "!text-xs !font-normal",
          description: "!text-xs !text-muted-foreground",
          icon: "!size-3 !shrink-0",
          content: "!gap-0.5",
        },
      }}
      style={
        {
          "--normal-bg": "var(--background)",
          "--normal-text": "var(--foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius-md)",
          "--width": "max-content",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }

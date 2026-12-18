import { motion } from "framer-motion";
import { cn } from "../../lib/utils";

interface ProgressBarProps {
  value: number;
  color?: string;
  height?: number;
  delay?: number;
  className?: string;
}

export function ProgressBar({ value, color = "var(--info)", height = 8, delay = 0, className }: ProgressBarProps) {
  return (
    <div
      className={cn("w-full rounded-full overflow-hidden bg-[var(--bg-overlay)]", className)}
      style={{ height }}
    >
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${Math.min(value * 100, 100)}%` }}
        transition={{ duration: 0.5, delay, ease: "easeOut" }}
        className="h-full rounded-full"
        style={{ background: color }}
      />
    </div>
  );
}

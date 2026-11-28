import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import styles from "./InputIcon.module.css";

export default function InputIcon({
  icon: Icon,
  className,
  children,
}: {
  icon?: LucideIcon;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      data-icon-field=""
      className={className ? `${styles.field} ${className}` : styles.field}
    >
      {Icon && (
        <Icon className={styles.icon} strokeWidth={1.7} aria-hidden="true" />
      )}
      {children}
    </span>
  );
}

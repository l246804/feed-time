import { Button } from "@base-ui/react/button";
import type { ReactNode } from "react";

export default function AppPage({
  title,
  eyebrow,
  backLabel = "返回",
  onBack,
  headerAction,
  footer,
  children,
  className = "",
}: {
  title: string;
  eyebrow?: string;
  backLabel?: string;
  onBack?: () => void;
  headerAction?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <main
      aria-label={title}
      className={`app-page ${footer ? "app-page-with-footer" : ""} ${className}`}
    >
      <header className="app-page-header">
        <div className="app-page-header-side">
          {onBack && (
            <Button className="app-page-back" onClick={onBack} type="button">
              <span aria-hidden="true" className="i-lucide-chevron-left" />
              {backLabel}
            </Button>
          )}
        </div>
        <div className="app-page-title">
          {eyebrow && <span>{eyebrow}</span>}
          <strong>{title}</strong>
        </div>
        <div className="app-page-header-side app-page-header-action">{headerAction}</div>
      </header>
      <div
        aria-label={`${title}内容`}
        className="app-page-scroll"
        data-page-scroll
        role="region"
        tabIndex={0}
      >
        {children}
      </div>
      {footer && <footer className="app-page-footer">{footer}</footer>}
    </main>
  );
}

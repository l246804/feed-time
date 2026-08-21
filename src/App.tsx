import { Button } from "@base-ui/react/button";
import { useEffect, useState } from "react";

type ThemeMode = "light" | "dark";

function getInitialTheme(): ThemeMode {
  const saved = window.localStorage.getItem("feedtime.theme");
  if (saved === "dark" || saved === "light") return saved;
  const prefersDark =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  return prefersDark ? "dark" : "light";
}

function ThemeToggle({ theme, onChange }: { theme: ThemeMode; onChange: () => void }) {
  const nextLabel = theme === "dark" ? "切换到浅色模式" : "切换到深色模式";
  return (
    <Button
      aria-label={nextLabel}
      className="icon-button"
      data-testid="theme-toggle"
      onClick={onChange}
      type="button"
    >
      <span aria-hidden="true" className={theme === "dark" ? "i-lucide-sun" : "i-lucide-moon"} />
    </Button>
  );
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    window.localStorage.setItem("feedtime.theme", theme);
  }, [theme]);

  return (
    <div className="app-shell">
      <header className="top-bar">
        <a className="brand" href="/" aria-label="喂养时光首页">
          <span aria-hidden="true" className="i-lucide-baby brand-icon" />
          <span>喂养时光</span>
        </a>
        <div className="top-actions">
          <Button className="icon-button" aria-label="打开设置" type="button">
            <span aria-hidden="true" className="i-lucide-settings" />
          </Button>
          <ThemeToggle
            theme={theme}
            onChange={() => setTheme(theme === "dark" ? "light" : "dark")}
          />
        </div>
      </header>

      <main className="app-content" id="main-content">
        <section aria-labelledby="welcome-title" className="welcome-panel">
          <div>
            <p className="eyebrow">家庭照护记录</p>
            <h1 id="welcome-title">准备好记录今天了吗？</h1>
            <p className="muted-text">从一条记录开始，和家人一起了解宝宝的日常。</p>
          </div>
          <Button className="primary-button" type="button">
            <span aria-hidden="true" className="i-lucide-plus" />
            新增记录
          </Button>
        </section>

        <section aria-label="功能入口" className="starter-grid">
          <Button className="starter-card" type="button">
            <span aria-hidden="true" className="i-lucide-clock-3" />
            <span>
              <strong>记录时间线</strong>
              <small>查看最近的照护记录</small>
            </span>
          </Button>
          <Button className="starter-card" type="button">
            <span aria-hidden="true" className="i-lucide-chart-no-axes-column" />
            <span>
              <strong>照护统计</strong>
              <small>了解记录中的变化</small>
            </span>
          </Button>
        </section>
      </main>
    </div>
  );
}

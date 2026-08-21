import { Button } from "@base-ui/react/button";
import { Dialog } from "@base-ui/react/dialog";
import { Drawer } from "@base-ui/react/drawer";
import { useEffect, useState, type FormEvent } from "react";
import {
  ApiError,
  clearSession,
  createBaby,
  createHousehold,
  fetchBabies,
  fetchConfig,
  fetchRecords,
  joinHousehold,
  loadBabyId,
  loadSession,
  saveBabyId,
  saveSession,
} from "./api";
import RecordDetail from "./components/RecordDetail";
import RecordEditor from "./components/RecordEditor";
import RecordTimeline from "./components/RecordTimeline";
import SettingsView from "./components/SettingsView";
import StatsView from "./components/StatsView";
import type { Baby, HouseholdConfig, RecordItem, Session } from "./types/app";

type ThemeMode = "light" | "dark";
type AppView = "timeline" | "stats" | "settings";

function getInitialTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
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

function onboardingSession(
  result: Awaited<ReturnType<typeof createHousehold>> | Awaited<ReturnType<typeof joinHousehold>>,
  inviteCode: string,
): Session {
  return {
    householdId: result.household.id,
    householdName: result.household.name,
    inviteCode,
    caregiverId: result.caregiver.id,
    caregiverNickname: result.caregiver.nickname,
    sessionToken: result.sessionToken,
  };
}

function OnboardingView({ onComplete }: { onComplete: (session: Session) => void }) {
  const [mode, setMode] = useState<"create" | "join">("create");
  const [householdName, setHouseholdName] = useState("");
  const [nickname, setNickname] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      if (mode === "create") {
        const result = await createHousehold(householdName.trim(), nickname.trim());
        onComplete(onboardingSession(result, result.household.inviteCode));
      } else {
        const code = inviteCode.trim().toUpperCase();
        const result = await joinHousehold(code, nickname.trim());
        onComplete(onboardingSession(result, code));
      }
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "操作失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="onboarding-page">
      <section className="onboarding-card" aria-labelledby="onboarding-title">
        <span aria-hidden="true" className="i-lucide-baby onboarding-icon" />
        <p className="eyebrow">家庭照护记录</p>
        <h1 id="onboarding-title">开始使用喂养时光</h1>
        <p className="muted-text">创建一个家庭，和照护者一起记录宝宝的日常。</p>
        <div className="mode-switch" aria-label="家庭操作">
          <Button
            className={
              mode === "create" ? "segment-button segment-button-active" : "segment-button"
            }
            onClick={() => setMode("create")}
            type="button"
          >
            创建家庭
          </Button>
          <Button
            className={mode === "join" ? "segment-button segment-button-active" : "segment-button"}
            onClick={() => setMode("join")}
            type="button"
          >
            加入家庭
          </Button>
        </div>
        <form className="onboarding-form" onSubmit={(event) => void submit(event)}>
          {mode === "create" && (
            <div className="field-stack">
              <label className="field-label" htmlFor="household-name">
                家庭名称
              </label>
              <input
                className="text-input"
                id="household-name"
                required
                value={householdName}
                onChange={(event) => setHouseholdName(event.target.value)}
              />
            </div>
          )}
          {mode === "join" && (
            <div className="field-stack">
              <label className="field-label" htmlFor="invite-code">
                邀请码
              </label>
              <input
                className="text-input invite-input"
                id="invite-code"
                maxLength={6}
                required
                value={inviteCode}
                onChange={(event) => setInviteCode(event.target.value.toUpperCase())}
              />
            </div>
          )}
          <div className="field-stack">
            <label className="field-label" htmlFor="caregiver-name">
              你的昵称
            </label>
            <input
              className="text-input"
              id="caregiver-name"
              required
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
            />
          </div>
          {error && (
            <p className="error-message" role="alert">
              {error}
            </p>
          )}
          <Button className="primary-button full-button" disabled={saving} type="submit">
            <span
              aria-hidden="true"
              className={mode === "create" ? "i-lucide-house-plus" : "i-lucide-log-in"}
            />
            {saving ? "处理中…" : mode === "create" ? "创建并开始" : "加入并开始"}
          </Button>
        </form>
      </section>
    </main>
  );
}

function BabySetupView({
  session,
  onCreated,
  onSignOut,
}: {
  session: Session;
  onCreated: (baby: Baby) => void;
  onSignOut: () => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      onCreated(await createBaby(session.householdId, name.trim()));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "宝宝创建失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="onboarding-page" aria-labelledby="baby-title">
      <section className="onboarding-card" aria-labelledby="baby-title">
        <span aria-hidden="true" className="i-lucide-baby onboarding-icon" />
        <p className="eyebrow">{session.householdName}</p>
        <h1 id="baby-title">先添加宝宝</h1>
        <p className="muted-text">记录会按宝宝分别保存，后续可以在顶部切换。</p>
        <form className="onboarding-form" onSubmit={(event) => void submit(event)}>
          <div className="field-stack">
            <label className="field-label" htmlFor="baby-name">
              宝宝名称
            </label>
            <input
              className="text-input"
              id="baby-name"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          {error && (
            <p className="error-message" role="alert">
              {error}
            </p>
          )}
          <Button className="primary-button full-button" disabled={saving} type="submit">
            <span aria-hidden="true" className="i-lucide-plus" />
            {saving ? "保存中…" : "添加宝宝"}
          </Button>
        </form>
        <Button className="text-button" onClick={onSignOut} type="button">
          退出当前家庭
        </Button>
      </section>
    </section>
  );
}

function AddBabyDialog({
  open,
  onOpenChange,
  onCreated,
  session,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (baby: Baby) => void;
  session: Session;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function close(): void {
    setName("");
    setError("");
    onOpenChange(false);
  }

  function handleOpenChange(nextOpen: boolean): void {
    if (!nextOpen) {
      setName("");
      setError("");
    }
    onOpenChange(nextOpen);
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      onCreated(await createBaby(session.householdId, name.trim()));
      close();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "宝宝创建失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="dialog-backdrop" />
        <Dialog.Viewport className="dialog-viewport">
          <Dialog.Popup className="dialog-popup">
            <Dialog.Title>添加宝宝</Dialog.Title>
            <Dialog.Close className="icon-button dialog-close" aria-label="关闭添加宝宝">
              <span aria-hidden="true" className="i-lucide-x" />
            </Dialog.Close>
            <p className="muted-text">添加后可以在顶部切换不同宝宝的记录。</p>
            <form className="onboarding-form" onSubmit={(event) => void submit(event)}>
              <div className="field-stack">
                <label className="field-label" htmlFor="additional-baby-name">
                  宝宝名称
                </label>
                <input
                  autoFocus
                  className="text-input"
                  id="additional-baby-name"
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </div>
              {error && (
                <p className="error-message" role="alert">
                  {error}
                </p>
              )}
              <div className="editor-actions">
                <Button className="secondary-button" onClick={close} type="button">
                  取消
                </Button>
                <Button className="primary-button" disabled={saving} type="submit">
                  {saving ? "保存中…" : "添加"}
                </Button>
              </div>
            </form>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function AppTopBar({
  session,
  babies,
  babyId,
  view,
  theme,
  onBabyChange,
  onAddBaby,
  onViewChange,
  onSignOut,
  onThemeChange,
}: {
  session: Session | null;
  babies: Baby[];
  babyId: string | null;
  view: AppView;
  theme: ThemeMode;
  onBabyChange: (id: string) => void;
  onAddBaby: () => void;
  onViewChange: (view: AppView) => void;
  onSignOut: () => void;
  onThemeChange: () => void;
}) {
  return (
    <header className="top-bar">
      <a className="brand" href="/" aria-label="喂养时光首页">
        <span aria-hidden="true" className="i-lucide-baby brand-icon" />
        <span>喂养时光</span>
      </a>
      {session && babies.length > 0 && (
        <div className="top-context">
          <select
            aria-label="选择宝宝"
            className="baby-select"
            value={babyId ?? ""}
            onChange={(event) => onBabyChange(event.target.value)}
          >
            {babies.map((baby) => (
              <option key={baby.id} value={baby.id}>
                {baby.name}
              </option>
            ))}
          </select>
          <Button aria-label="添加宝宝" className="nav-button" onClick={onAddBaby} type="button">
            <span aria-hidden="true" className="i-lucide-user-round-plus" />
            <span className="nav-button-label">添加宝宝</span>
          </Button>
          <nav className="main-nav" aria-label="主导航">
            <Button
              className={view === "timeline" ? "nav-button nav-button-active" : "nav-button"}
              onClick={() => onViewChange("timeline")}
              type="button"
            >
              时间线
            </Button>
            <Button
              className={view === "stats" ? "nav-button nav-button-active" : "nav-button"}
              onClick={() => onViewChange("stats")}
              type="button"
            >
              统计
            </Button>
            <Button
              aria-label="打开设置"
              className={view === "settings" ? "nav-button nav-button-active" : "nav-button"}
              onClick={() => onViewChange("settings")}
              type="button"
            >
              <span aria-hidden="true" className="i-lucide-settings" />
              <span className="nav-button-label">设置</span>
            </Button>
          </nav>
        </div>
      )}
      <div className="top-actions">
        {session && (
          <Button
            aria-label="退出当前家庭"
            className="icon-button"
            onClick={onSignOut}
            type="button"
          >
            <span aria-hidden="true" className="i-lucide-log-out" />
          </Button>
        )}
        <ThemeToggle onChange={onThemeChange} theme={theme} />
      </div>
    </header>
  );
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [session, setSession] = useState<Session | null>(loadSession);
  const [config, setConfig] = useState<HouseholdConfig | null>(null);
  const [babies, setBabies] = useState<Baby[]>([]);
  const [babyId, setBabyId] = useState<string | null>(loadBabyId);
  const [view, setView] = useState<AppView>("timeline");
  const [showVoided, setShowVoided] = useState(true);
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [selectedRecord, setSelectedRecord] = useState<RecordItem | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [babyDialogOpen, setBabyDialogOpen] = useState(false);
  const [loadingContext, setLoadingContext] = useState(Boolean(session));
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [contextError, setContextError] = useState("");
  const [recordsError, setRecordsError] = useState("");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    window.localStorage.setItem("feedtime.theme", theme);
  }, [theme]);

  useEffect(() => {
    if (!session) {
      setConfig(null);
      setBabies([]);
      setBabyId(null);
      setLoadingContext(false);
      return;
    }
    let active = true;
    setLoadingContext(true);
    setContextError("");
    void Promise.all([fetchConfig(session.householdId), fetchBabies(session.householdId)])
      .then(([nextConfig, nextBabies]) => {
        if (!active) return;
        setConfig(nextConfig);
        setBabies(nextBabies);
        const storedBabyId = loadBabyId();
        const nextBabyId = nextBabies.some((baby) => baby.id === storedBabyId)
          ? storedBabyId
          : (nextBabies[0]?.id ?? null);
        setBabyId(nextBabyId);
        if (nextBabyId) saveBabyId(nextBabyId);
      })
      .catch((cause: unknown) => {
        if (active)
          setContextError(
            cause instanceof ApiError ? cause.message : "家庭数据加载失败，请刷新重试",
          );
      })
      .finally(() => {
        if (active) setLoadingContext(false);
      });
    return () => {
      active = false;
    };
  }, [session?.householdId]);

  useEffect(() => {
    if (!session || !babyId) {
      setRecords([]);
      setLoadingRecords(false);
      return;
    }
    let active = true;
    setLoadingRecords(true);
    setRecordsError("");
    void fetchRecords(session.householdId, babyId, showVoided)
      .then((nextRecords) => {
        if (active) setRecords(nextRecords);
      })
      .catch((cause: unknown) => {
        if (active)
          setRecordsError(cause instanceof ApiError ? cause.message : "记录加载失败，请稍后重试");
      })
      .finally(() => {
        if (active) setLoadingRecords(false);
      });
    return () => {
      active = false;
    };
  }, [babyId, session?.householdId, showVoided]);

  function completeOnboarding(nextSession: Session): void {
    saveSession(nextSession);
    setSession(nextSession);
    setView("timeline");
  }

  function signOut(): void {
    clearSession();
    setSession(null);
    setConfig(null);
    setBabies([]);
    setBabyId(null);
    setRecords([]);
    setSelectedRecord(null);
    setBabyDialogOpen(false);
  }

  function replaceRecord(nextRecord: RecordItem): void {
    setRecords((current) => {
      if (nextRecord.status === "voided" && !showVoided) {
        return current.filter((record) => record.id !== nextRecord.id);
      }
      const exists = current.some((record) => record.id === nextRecord.id);
      return exists
        ? current.map((record) => (record.id === nextRecord.id ? nextRecord : record))
        : [nextRecord, ...current];
    });
    setSelectedRecord(nextRecord);
  }

  function addRecord(nextRecord: RecordItem): void {
    setRecords((current) => [
      nextRecord,
      ...current.filter((record) => record.id !== nextRecord.id),
    ]);
    setEditorOpen(false);
  }

  if (!session) {
    return (
      <div className="app-shell">
        <AppTopBar
          babies={[]}
          babyId={null}
          onBabyChange={() => undefined}
          onAddBaby={() => undefined}
          onSignOut={() => undefined}
          onThemeChange={() => setTheme(theme === "dark" ? "light" : "dark")}
          onViewChange={setView}
          session={null}
          theme={theme}
          view={view}
        />
        <OnboardingView onComplete={completeOnboarding} />
      </div>
    );
  }

  return (
    <div className="app-shell">
      <AppTopBar
        babies={babies}
        babyId={babyId}
        onBabyChange={(nextBabyId) => {
          setBabyId(nextBabyId);
          saveBabyId(nextBabyId);
          setSelectedRecord(null);
        }}
        onAddBaby={() => setBabyDialogOpen(true)}
        onSignOut={signOut}
        onThemeChange={() => setTheme(theme === "dark" ? "light" : "dark")}
        onViewChange={setView}
        session={session}
        theme={theme}
        view={view}
      />
      <main className="app-content" id="main-content">
        {loadingContext && <div className="loading-state">正在加载家庭数据…</div>}
        {contextError && (
          <p className="error-message" role="alert">
            {contextError}
          </p>
        )}
        {!loadingContext && !contextError && babies.length === 0 && (
          <BabySetupView
            onCreated={(baby) => {
              setBabies([baby]);
              setBabyId(baby.id);
              saveBabyId(baby.id);
            }}
            onSignOut={signOut}
            session={session}
          />
        )}
        {!loadingContext && !contextError && config && babies.length > 0 && babyId && (
          <>
            {view === "settings" && (
              <SettingsView config={config} onConfigChange={setConfig} session={session} />
            )}
            {view === "stats" && (
              <StatsView
                baby={babies.find((baby) => baby.id === babyId) ?? babies[0]}
                session={session}
              />
            )}
            {view === "timeline" && (
              <div className="page-stack">
                <section className="page-heading timeline-heading">
                  <div>
                    <p className="eyebrow">
                      {babies.find((baby) => baby.id === babyId)?.name ?? "宝宝"}
                    </p>
                    <h1>记录时间线</h1>
                    <p className="muted-text">按发生日期查看照护记录，短时间内的记录会自动聚合。</p>
                  </div>
                  <Button
                    className="primary-button"
                    onClick={() => setEditorOpen(true)}
                    type="button"
                  >
                    <span aria-hidden="true" className="i-lucide-plus" />
                    新增记录
                  </Button>
                </section>
                <div className="timeline-toolbar">
                  <label className="check-label">
                    <input
                      checked={showVoided}
                      type="checkbox"
                      onChange={(event) => setShowVoided(event.target.checked)}
                    />
                    <span>显示作废记录</span>
                  </label>
                  <span className="muted-text">聚合窗口 {config.groupWindowMinutes} 分钟</span>
                </div>
                {loadingRecords && <div className="loading-state">正在加载记录…</div>}
                {recordsError && (
                  <p className="error-message" role="alert">
                    {recordsError}
                  </p>
                )}
                {!loadingRecords && !recordsError && (
                  <RecordTimeline config={config} onSelect={setSelectedRecord} records={records} />
                )}
              </div>
            )}
          </>
        )}
      </main>

      {config && babyId && (
        <Drawer.Root open={editorOpen} onOpenChange={setEditorOpen}>
          <Drawer.Portal>
            <Drawer.Backdrop className="drawer-backdrop" />
            <Drawer.Viewport className="drawer-viewport">
              <Drawer.Popup className="drawer-popup editor-drawer">
                <Drawer.Content>
                  <Drawer.Title className="sr-only">新增记录</Drawer.Title>
                  <div className="drawer-heading drawer-heading-compact">
                    <h2>新增记录</h2>
                    <Drawer.Close className="icon-button" aria-label="关闭新增记录">
                      <span aria-hidden="true" className="i-lucide-x" />
                    </Drawer.Close>
                  </div>
                  <RecordEditor
                    key={editorOpen ? "new-record-open" : "new-record-closed"}
                    babyId={babyId}
                    config={config}
                    onCancel={() => setEditorOpen(false)}
                    onSaved={addRecord}
                    session={session}
                  />
                </Drawer.Content>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      )}

      {config && (
        <RecordDetail
          config={config}
          onOpenChange={(open) => {
            if (!open) setSelectedRecord(null);
          }}
          onUpdated={replaceRecord}
          open={selectedRecord !== null}
          record={selectedRecord}
          session={session}
        />
      )}

      <AddBabyDialog
        onCreated={(baby) => {
          setBabies((current) => [...current.filter((item) => item.id !== baby.id), baby]);
          setBabyId(baby.id);
          saveBabyId(baby.id);
        }}
        onOpenChange={setBabyDialogOpen}
        open={babyDialogOpen}
        session={session}
      />
    </div>
  );
}

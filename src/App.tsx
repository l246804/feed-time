import { Button } from "@base-ui/react/button";
import { Dialog } from "@base-ui/react/dialog";
import { Select } from "@base-ui/react/select";
import AddCircleOutlineIcon from "@mui/icons-material/AddCircleOutlined";
import BrightnessAutoIcon from "@mui/icons-material/BrightnessAuto";
import DarkModeIcon from "@mui/icons-material/DarkMode";
import LightModeIcon from "@mui/icons-material/LightMode";
import ListAltIcon from "@mui/icons-material/ListAlt";
import SettingsIcon from "@mui/icons-material/Settings";
import {
  BottomNavigation as MuiBottomNavigation,
  BottomNavigationAction,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Paper,
  Tooltip,
  useMediaQuery,
} from "@mui/material";
import { useColorScheme, useTheme } from "@mui/material/styles";
import { useEffect, useState, type FormEvent, type MouseEvent } from "react";
import {
  ApiError,
  clearSession,
  createBaby,
  createHousehold,
  fetchBabies,
  fetchConfig,
  fetchRecordTypes,
  fetchRecords,
  joinHousehold,
  loadBabyId,
  loadSession,
  saveBabyId,
  saveSession,
} from "./api";
import RecordDetail from "./components/RecordDetail";
import RecordEditor from "./components/RecordEditor";
import RecordFlowView from "./components/RecordFlowView";
import AppPage from "./components/AppPage";
import RecordTimeline from "./components/RecordTimeline";
import RecordTypeEditorView from "./components/RecordTypeEditorView";
import SettingsView from "./components/SettingsView";
import AppThemeProvider from "./AppThemeProvider";
import type {
  Baby,
  HouseholdConfig,
  RecordItem,
  RecordSnapshot,
  RecordTypeDefinition,
  Session,
} from "./types/app";

type AppView = "timeline" | "settings";

const RECORD_FLOW_QUERY = "new-record";
const RECORD_TYPE_EDITOR_QUERY = "new-record-type";

function mainViewFromLocation(): AppView {
  if (typeof window === "undefined") return "timeline";
  const view = new URL(window.location.href).searchParams.get("view");
  return view === "settings" ? view : "timeline";
}

function mainViewUrl(view: AppView): string {
  const url = new URL(window.location.href);
  url.searchParams.delete("step");
  url.searchParams.delete("recordId");
  if (view === "timeline") url.searchParams.delete("view");
  else url.searchParams.set("view", view);
  return `${url.pathname}${url.search}${url.hash}`;
}

function recordRouteFromLocation(): { page: "detail" | "edit"; recordId: string } | null {
  if (typeof window === "undefined") return null;
  const url = new URL(window.location.href);
  const view = url.searchParams.get("view");
  const recordId = url.searchParams.get("recordId");
  if (!recordId || (view !== "record" && view !== "edit-record")) return null;
  return { page: view === "edit-record" ? "edit" : "detail", recordId };
}

function recordRouteUrl(recordId: string, page: "detail" | "edit"): string {
  const url = new URL(window.location.href);
  url.searchParams.set("view", page === "edit" ? "edit-record" : "record");
  url.searchParams.set("recordId", recordId);
  url.searchParams.delete("step");
  return `${url.pathname}${url.search}${url.hash}`;
}

function isRecordFlowLocation(): boolean {
  return (
    typeof window !== "undefined" &&
    new URL(window.location.href).searchParams.get("view") === RECORD_FLOW_QUERY
  );
}

function isRecordTypeEditorLocation(): boolean {
  return (
    typeof window !== "undefined" &&
    [RECORD_TYPE_EDITOR_QUERY, "edit-record-type"].includes(
      new URL(window.location.href).searchParams.get("view") ?? "",
    )
  );
}

function recordTypeEditorIdFromLocation(): string | null {
  if (typeof window === "undefined") return null;
  const url = new URL(window.location.href);
  return url.searchParams.get("view") === "edit-record-type"
    ? url.searchParams.get("recordTypeId")
    : null;
}

function recordTypeEditorUrl(open: boolean, recordTypeId?: string): string {
  const url = new URL(window.location.href);
  url.searchParams.delete("recordId");
  url.searchParams.delete("step");
  url.searchParams.delete("recordTypeId");
  if (open) {
    url.searchParams.set("view", recordTypeId ? "edit-record-type" : RECORD_TYPE_EDITOR_QUERY);
    if (recordTypeId) url.searchParams.set("recordTypeId", recordTypeId);
  } else url.searchParams.set("view", "settings");
  return `${url.pathname}${url.search}${url.hash}`;
}

function recordFlowUrl(open: boolean): string {
  const url = new URL(window.location.href);
  if (open) {
    url.searchParams.set("view", RECORD_FLOW_QUERY);
    url.searchParams.delete("step");
    url.searchParams.delete("recordId");
  } else {
    url.searchParams.delete("view");
    url.searchParams.delete("step");
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

const THEME_MODE_LABELS = {
  system: "跟随系统",
  light: "浅色",
  dark: "深色",
} as const;

function ThemeModeSelector() {
  const { mode = "system", setMode, systemMode } = useColorScheme();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const effectiveMode = mode === "system" ? systemMode : mode;

  useEffect(() => {
    document.documentElement.dataset.themeMode = mode;
    document.documentElement.classList.toggle("dark", effectiveMode === "dark");
  }, [effectiveMode, mode]);

  const ModeIcon =
    mode === "system" ? BrightnessAutoIcon : mode === "dark" ? DarkModeIcon : LightModeIcon;

  return (
    <>
      <Tooltip title="选择主题模式">
        <IconButton
          aria-label={`主题模式：${THEME_MODE_LABELS[mode]}`}
          color="inherit"
          onClick={(event: MouseEvent<HTMLElement>) => setAnchor(event.currentTarget)}
        >
          <ModeIcon />
        </IconButton>
      </Tooltip>
      <Menu anchorEl={anchor} onClose={() => setAnchor(null)} open={Boolean(anchor)}>
        {(Object.keys(THEME_MODE_LABELS) as Array<keyof typeof THEME_MODE_LABELS>).map((option) => (
          <MenuItem
            key={option}
            onClick={() => {
              setMode(option);
              setAnchor(null);
            }}
            selected={mode === option}
          >
            {THEME_MODE_LABELS[option]}
          </MenuItem>
        ))}
      </Menu>
    </>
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

function BabySwitcher({
  babies,
  babyId,
  onChange,
}: {
  babies: Baby[];
  babyId: string | null;
  onChange: (id: string) => void;
}) {
  return (
    <Select.Root
      itemToStringLabel={(id) => babies.find((baby) => baby.id === id)?.name ?? String(id)}
      value={babyId ?? null}
      onValueChange={(next) => {
        if (next !== null) onChange(String(next));
      }}
    >
      <Select.Trigger aria-label="选择宝宝" className="baby-select-trigger">
        <span aria-hidden="true" className="i-lucide-baby" />
        <Select.Value className="select-value" placeholder="选择宝宝" />
        <Select.Icon>
          <span aria-hidden="true" className="i-lucide-chevron-down" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner className="select-positioner" sideOffset={4}>
          <Select.Popup className="select-popup baby-select-popup">
            <Select.List>
              {babies.map((baby) => (
                <Select.Item className="select-item" key={baby.id} value={baby.id}>
                  <Select.ItemText>{baby.name}</Select.ItemText>
                  <Select.ItemIndicator>
                    <span aria-hidden="true" className="i-lucide-check" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}

function AppTopBar({
  session,
  babies,
  babyId,
  onBabyChange,
  onAddBaby,
  onSignOut,
}: {
  session: Session | null;
  babies: Baby[];
  babyId: string | null;
  onBabyChange: (id: string) => void;
  onAddBaby: () => void;
  onSignOut: () => void;
}) {
  return (
    <header className="top-bar">
      <a className="brand" href="/" aria-label="喂养时光首页">
        <span aria-hidden="true" className="i-lucide-baby brand-icon" />
        <span>喂养时光</span>
      </a>
      {session && babies.length > 0 && (
        <div className="top-context">
          {babies.length > 1 ? (
            <BabySwitcher babies={babies} babyId={babyId} onChange={onBabyChange} />
          ) : (
            <span
              aria-label={`当前宝宝：${babies[0].name}`}
              className="current-baby-chip"
              title="当前宝宝"
            >
              <span aria-hidden="true" className="i-lucide-baby" />
              <span className="current-baby-name">{babies[0].name}</span>
            </span>
          )}
          <Button aria-label="添加宝宝" className="nav-button" onClick={onAddBaby} type="button">
            <span aria-hidden="true" className="i-lucide-user-round-plus" />
            <span className="nav-button-label">添加宝宝</span>
          </Button>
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
        <ThemeModeSelector />
      </div>
    </header>
  );
}

function BottomNavigation({
  view,
  onAdd,
  onViewChange,
  canAdd,
}: {
  view: AppView;
  onAdd: () => void;
  onViewChange: (view: AppView) => void;
  canAdd: boolean;
}) {
  const items = navigationItems(view, onAdd, onViewChange, canAdd);
  return (
    <Paper
      aria-label="底部导航"
      component="nav"
      elevation={8}
      sx={{ bottom: 0, left: 0, pb: "env(safe-area-inset-bottom)", position: "fixed", right: 0 }}
    >
      <MuiBottomNavigation showLabels value={view}>
        {items.map((item) => (
          <BottomNavigationAction
            aria-current={item.selected ? "page" : undefined}
            icon={item.icon}
            key={item.value}
            label={item.label}
            onClick={item.onClick}
            disabled={item.disabled}
            value={item.value}
          />
        ))}
      </MuiBottomNavigation>
    </Paper>
  );
}

function navigationItems(
  view: AppView,
  onAdd: () => void,
  onViewChange: (view: AppView) => void,
  canAdd: boolean,
) {
  return [
    {
      value: "timeline",
      label: "记录",
      icon: <ListAltIcon />,
      selected: view === "timeline",
      onClick: () => onViewChange("timeline"),
    },
    {
      value: "add",
      label: "新增",
      icon: <AddCircleOutlineIcon />,
      selected: false,
      onClick: onAdd,
      disabled: !canAdd,
    },
    {
      value: "settings",
      label: "设置",
      icon: <SettingsIcon />,
      selected: view === "settings",
      onClick: () => onViewChange("settings"),
    },
  ];
}

function WideNavigation({
  view,
  onAdd,
  onViewChange,
  canAdd,
}: {
  view: AppView;
  onAdd: () => void;
  onViewChange: (view: AppView) => void;
  canAdd: boolean;
}) {
  const items = navigationItems(view, onAdd, onViewChange, canAdd);
  return (
    <Paper
      aria-label="主导航"
      component="nav"
      elevation={0}
      sx={{
        borderRight: 1,
        borderColor: "divider",
        bottom: 0,
        left: 0,
        position: "fixed",
        top: 64,
        width: 184,
        zIndex: 2,
      }}
    >
      <List sx={{ px: 1, py: 2 }}>
        {items.map((item) => (
          <ListItemButton
            aria-current={item.selected ? "page" : undefined}
            disabled={item.disabled}
            key={item.value}
            onClick={item.onClick}
            selected={item.selected}
          >
            <ListItemIcon>{item.icon}</ListItemIcon>
            <ListItemText primary={item.label} />
          </ListItemButton>
        ))}
      </List>
    </Paper>
  );
}

function AppContent() {
  const muiTheme = useTheme();
  const wide = useMediaQuery(muiTheme.breakpoints.up("md"));
  const [session, setSession] = useState<Session | null>(loadSession);
  const [config, setConfig] = useState<HouseholdConfig | null>(null);
  const [recordTypes, setRecordTypes] = useState<RecordTypeDefinition[]>([]);
  const [babies, setBabies] = useState<Baby[]>([]);
  const [babyId, setBabyId] = useState<string | null>(loadBabyId);
  const [view, setView] = useState<AppView>(mainViewFromLocation);
  const [showVoided, setShowVoided] = useState(true);
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [selectedRecord, setSelectedRecord] = useState<RecordItem | null>(null);
  const [recordEdit, setRecordEdit] = useState<{ snapshot?: RecordSnapshot } | null>(null);
  const [recordFlowOpen, setRecordFlowOpen] = useState(isRecordFlowLocation);
  const [recordTypeEditorOpen, setRecordTypeEditorOpen] = useState(isRecordTypeEditorLocation);
  const [recordTypeEditorId, setRecordTypeEditorId] = useState(recordTypeEditorIdFromLocation);
  const [babyDialogOpen, setBabyDialogOpen] = useState(false);
  const [loadingContext, setLoadingContext] = useState(Boolean(session));
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [contextError, setContextError] = useState("");
  const [recordsError, setRecordsError] = useState("");

  useEffect(() => {
    function syncLocation(): void {
      setRecordFlowOpen(isRecordFlowLocation());
      setRecordTypeEditorOpen(isRecordTypeEditorLocation());
      setRecordTypeEditorId(recordTypeEditorIdFromLocation());
      setView(mainViewFromLocation());
      const recordRoute = recordRouteFromLocation();
      if (recordRoute) {
        const found = records.find((record) => record.id === recordRoute.recordId);
        if (found) setSelectedRecord(found);
        setRecordEdit(recordRoute.page === "edit" ? {} : null);
      } else if (!isRecordFlowLocation() && !isRecordTypeEditorLocation()) {
        setSelectedRecord(null);
        setRecordEdit(null);
      }
    }
    syncLocation();
    window.addEventListener("popstate", syncLocation);
    return () => window.removeEventListener("popstate", syncLocation);
  }, [records]);

  useEffect(() => {
    if (!session) {
      setConfig(null);
      setRecordTypes([]);
      setBabies([]);
      setBabyId(null);
      setLoadingContext(false);
      return;
    }
    let active = true;
    setLoadingContext(true);
    setContextError("");
    void Promise.all([
      fetchConfig(session.householdId),
      fetchBabies(session.householdId),
      fetchRecordTypes(session.householdId),
    ])
      .then(([nextConfig, nextBabies, nextRecordTypes]) => {
        if (!active) return;
        setConfig(nextConfig);
        setRecordTypes(nextRecordTypes);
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

  function changeMainView(nextView: AppView): void {
    if (view === nextView && !recordFlowOpen) return;
    window.history.pushState(window.history.state, "", mainViewUrl(nextView));
    setRecordFlowOpen(false);
    setRecordTypeEditorOpen(false);
    setView(nextView);
  }

  function signOut(): void {
    clearSession();
    setSession(null);
    setConfig(null);
    setRecordTypes([]);
    setBabies([]);
    setBabyId(null);
    setRecords([]);
    setSelectedRecord(null);
    setRecordEdit(null);
    setRecordFlowOpen(false);
    setRecordTypeEditorOpen(false);
    setBabyDialogOpen(false);
  }

  function openRecordFlow(): void {
    window.history.pushState(
      { ...window.history.state, recordFlow: true, recordStep: undefined },
      "",
      recordFlowUrl(true),
    );
    setRecordFlowOpen(true);
  }

  function openRecordTypeEditor(recordTypeId?: string): void {
    window.history.pushState(
      { ...window.history.state, recordTypeEditor: true, recordTypeId },
      "",
      recordTypeEditorUrl(true, recordTypeId),
    );
    setRecordTypeEditorOpen(true);
    setRecordTypeEditorId(recordTypeId ?? null);
  }

  function closeRecordTypeEditor(): void {
    if (window.history.state?.recordTypeEditor) window.history.back();
    else {
      window.history.replaceState(window.history.state, "", recordTypeEditorUrl(false));
      setView("settings");
    }
    setRecordTypeEditorOpen(false);
    setRecordTypeEditorId(null);
  }

  function closeRecordFlow(): void {
    if (window.history.state?.recordFlow) {
      const distance = window.history.state.recordStep === "details" ? -2 : -1;
      window.history.go(distance);
      setRecordFlowOpen(false);
      return;
    }
    window.history.replaceState(window.history.state, "", recordFlowUrl(false));
    setRecordFlowOpen(false);
  }

  function openRecordDetail(record: RecordItem): void {
    window.history.pushState(
      { ...window.history.state, recordPage: "detail" },
      "",
      recordRouteUrl(record.id, "detail"),
    );
    setSelectedRecord(record);
    setRecordEdit(null);
  }

  function closeRecordDetail(): void {
    if (window.history.state?.recordPage) {
      window.history.back();
    } else {
      window.history.replaceState(window.history.state, "", mainViewUrl("timeline"));
    }
    setSelectedRecord(null);
    setRecordEdit(null);
  }

  function openRecordEdit(snapshot?: RecordSnapshot): void {
    if (!selectedRecord) return;
    window.history.pushState(
      { ...window.history.state, recordPage: "edit" },
      "",
      recordRouteUrl(selectedRecord.id, "edit"),
    );
    setRecordEdit({ snapshot });
  }

  function closeRecordEdit(): void {
    if (window.history.state?.recordPage === "edit") window.history.back();
    else if (selectedRecord) {
      window.history.replaceState(
        { ...window.history.state, recordPage: "detail" },
        "",
        recordRouteUrl(selectedRecord.id, "detail"),
      );
    }
    setRecordEdit(null);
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
    closeRecordFlow();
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
          session={null}
        />
        <OnboardingView onComplete={completeOnboarding} />
      </div>
    );
  }

  if (recordFlowOpen && config && babyId && babies.length > 0) {
    return (
      <div className="app-shell">
        <RecordFlowView
          baby={babies.find((baby) => baby.id === babyId) ?? babies[0]}
          onCancel={closeRecordFlow}
          onSaved={addRecord}
          recordTypes={recordTypes}
          session={session}
        />
      </div>
    );
  }

  if (recordTypeEditorOpen) {
    const editingRecordType = recordTypeEditorId
      ? recordTypes.find((recordType) => recordType.id === recordTypeEditorId)
      : undefined;
    if (recordTypeEditorId && !editingRecordType) {
      return (
        <div className="app-shell">
          <div className="loading-state">正在加载记录类型…</div>
        </div>
      );
    }
    return (
      <div className="app-shell">
        <RecordTypeEditorView
          onBack={closeRecordTypeEditor}
          onSaved={(saved) => {
            setRecordTypes((current) =>
              editingRecordType
                ? current.map((recordType) => (recordType.id === saved.id ? saved : recordType))
                : [...current, saved],
            );
            closeRecordTypeEditor();
          }}
          recordType={editingRecordType}
          session={session}
        />
      </div>
    );
  }

  if (selectedRecord && recordEdit) {
    return (
      <div className="app-shell">
        <AppPage
          backLabel="详情"
          className="record-edit-page"
          eyebrow="记录编辑"
          onBack={closeRecordEdit}
          title="编辑记录"
        >
          <div className="app-page-content record-flow-content">
            <RecordEditor
              babyId={selectedRecord.babyId}
              record={selectedRecord}
              recordTypes={recordTypes}
              session={session}
              snapshot={recordEdit.snapshot}
              onCancel={closeRecordEdit}
              onSaved={(saved) => {
                replaceRecord(saved);
                closeRecordEdit();
              }}
            />
          </div>
        </AppPage>
      </div>
    );
  }

  if (selectedRecord) {
    return (
      <div className="app-shell">
        <RecordDetail
          onBack={closeRecordDetail}
          onEdit={openRecordEdit}
          onUpdated={replaceRecord}
          record={selectedRecord}
          recordTypes={recordTypes}
          session={session}
        />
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
        session={session}
      />
      <main className={wide ? "app-content app-content-wide" : "app-content"} id="main-content">
        {loadingContext && <div className="loading-state">正在加载家庭数据…</div>}
        {contextError && (
          <p className="error-message" role="alert">
            {contextError}
          </p>
        )}
        {!loadingContext && !contextError && babies.length === 0 && view !== "settings" && (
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
        {!loadingContext && !contextError && config && view === "settings" && (
          <SettingsView
            config={config}
            onAddRecordType={openRecordTypeEditor}
            onConfigChange={setConfig}
            onEditRecordType={(recordType) => openRecordTypeEditor(recordType.id)}
            onRecordTypesChange={setRecordTypes}
            recordTypes={recordTypes}
            session={session}
          />
        )}
        {!loadingContext && !contextError && config && babies.length > 0 && babyId && (
          <>
            {view === "timeline" && (
              <div className="page-stack timeline-page">
                <section className="page-heading timeline-heading">
                  <div>
                    <div className="timeline-baby-context">
                      <span aria-hidden="true" className="i-lucide-baby" />
                      <span>当前宝宝</span>
                      <strong>{babies.find((baby) => baby.id === babyId)?.name ?? "宝宝"}</strong>
                    </div>
                    <h1>记录时间线</h1>
                    <p className="muted-text">按发生日期查看照护记录，短时间内的记录会自动聚合。</p>
                  </div>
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
                  <RecordTimeline
                    config={config}
                    onSelect={openRecordDetail}
                    records={records}
                    recordTypes={recordTypes}
                  />
                )}
              </div>
            )}
          </>
        )}
      </main>

      {config &&
        (wide ? (
          <WideNavigation
            canAdd={Boolean(babyId)}
            onAdd={openRecordFlow}
            onViewChange={changeMainView}
            view={view}
          />
        ) : (
          <BottomNavigation
            canAdd={Boolean(babyId)}
            onAdd={openRecordFlow}
            onViewChange={changeMainView}
            view={view}
          />
        ))}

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

export default function App() {
  return (
    <AppThemeProvider>
      <AppContent />
    </AppThemeProvider>
  );
}

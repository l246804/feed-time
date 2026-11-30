import AddCircleOutlineIcon from "@mui/icons-material/AddCircleOutlined";
import AddIcon from "@mui/icons-material/Add";
import BrightnessAutoIcon from "@mui/icons-material/BrightnessAuto";
import ChildCareIcon from "@mui/icons-material/ChildCare";
import DarkModeIcon from "@mui/icons-material/DarkMode";
import ListAltIcon from "@mui/icons-material/ListAlt";
import LightModeIcon from "@mui/icons-material/LightMode";
import LoginIcon from "@mui/icons-material/Login";
import LogoutIcon from "@mui/icons-material/Logout";
import PersonAddIcon from "@mui/icons-material/PersonAdd";
import SettingsIcon from "@mui/icons-material/Settings";
import {
  AppBar,
  Box,
  BottomNavigation as MuiBottomNavigation,
  BottomNavigationAction,
  Button,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  FormControl,
  Checkbox,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { useColorScheme, useTheme } from "@mui/material/styles";
import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import {
  ApiError,
  clearSession,
  createBaby,
  createHousehold,
  deleteBaby,
  fetchBabies,
  fetchConfig,
  fetchRecord,
  fetchRecordTypes,
  fetchRecords,
  joinHousehold,
  loadBabyId,
  loadSession,
  type RecordCursor,
  saveBabyId,
  saveSession,
} from "./api";
import AppThemeProvider from "./AppThemeProvider";
import { useAppFeedback } from "./components/AppFeedback";
import AppPage from "./components/AppPage";
import RecordDetail from "./components/RecordDetail";
import RecordEditor from "./components/RecordEditor";
import RecordFlowView from "./components/RecordFlowView";
import RecordTimeline from "./components/RecordTimeline";
import RecordTypeCreateDialog from "./components/RecordTypeCreateDialog";
import RecordTypeEditorView from "./components/RecordTypeEditorView";
import SettingsView from "./components/SettingsView";
import { sortRecordsDescending } from "./domain/timeline";
import type {
  Baby,
  HouseholdConfig,
  RecordItem,
  RecordSnapshot,
  RecordTypeDefinition,
  Session,
} from "./types/app";

type AppView = "timeline" | "add" | "settings";

function appViewTitle(view: AppView): string {
  if (view === "add") return "新增记录";
  if (view === "settings") return "记录配置";
  return "记录时间线";
}

function mainViewFromLocation(): AppView {
  if (typeof window === "undefined") return "timeline";
  const view = new URL(window.location.href).searchParams.get("view");
  if (view === "settings") return "settings";
  if (view === "add") return "add";
  return "timeline";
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
  const recordId = url.searchParams.get("recordId");
  const view = url.searchParams.get("view");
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

function isRecordTypeEditorLocation(): boolean {
  return (
    typeof window !== "undefined" &&
    new URL(window.location.href).searchParams.get("view") === "edit-record-type"
  );
}

function recordTypeEditorIdFromLocation(): string | null {
  if (typeof window === "undefined") return null;
  const url = new URL(window.location.href);
  return url.searchParams.get("view") === "edit-record-type"
    ? url.searchParams.get("recordTypeId")
    : null;
}

function recordTypeEditorUrl(recordTypeId?: string): string {
  const url = new URL(window.location.href);
  url.searchParams.delete("recordId");
  url.searchParams.delete("step");
  url.searchParams.delete("recordTypeId");
  if (recordTypeId) {
    url.searchParams.set("view", "edit-record-type");
    url.searchParams.set("recordTypeId", recordTypeId);
  } else url.searchParams.set("view", "settings");
  return `${url.pathname}${url.search}${url.hash}`;
}

const THEME_MODE_LABELS = { system: "跟随系统", light: "浅色", dark: "深色" } as const;

function ThemeModeSelector() {
  const { mode = "system", setMode } = useColorScheme();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const Icon =
    mode === "system" ? BrightnessAutoIcon : mode === "dark" ? DarkModeIcon : LightModeIcon;
  return (
    <>
      <Tooltip title="选择主题模式">
        <IconButton
          aria-label={`主题模式：${THEME_MODE_LABELS[mode]}`}
          color="inherit"
          onClick={(event: MouseEvent<HTMLElement>) => setAnchor(event.currentTarget)}
        >
          <Icon />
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
  const { showSnackbar } = useAppFeedback();
  const [mode, setMode] = useState<"create" | "join">("create");
  const [householdName, setHouseholdName] = useState("");
  const [nickname, setNickname] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    householdName?: boolean;
    inviteCode?: boolean;
    nickname?: boolean;
  }>({});
  const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const nextFieldErrors = {
      ...(mode === "create" && !householdName.trim() ? { householdName: true } : {}),
      ...(mode === "join" && !inviteCode.trim() ? { inviteCode: true } : {}),
      ...(!nickname.trim() ? { nickname: true } : {}),
    };
    setFieldErrors(nextFieldErrors);
    if (Object.keys(nextFieldErrors).length > 0) {
      return;
    }
    setSaving(true);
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
      showSnackbar(cause instanceof ApiError ? cause.message : "操作失败，请稍后重试", "error");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Container component="main" maxWidth="sm" sx={{ py: { xs: 6, sm: 10 } }}>
      <Paper elevation={2} sx={{ p: { xs: 3, sm: 5 } }}>
        <Stack spacing={2} sx={{ alignItems: "center" }}>
          <ChildCareIcon color="primary" sx={{ fontSize: 56 }} />
          <Typography color="text.secondary" variant="overline">
            家庭照护记录
          </Typography>
          <Typography sx={{ textAlign: "center" }} variant="h4">
            开始使用喂养时光
          </Typography>
          <Typography color="text.secondary" sx={{ textAlign: "center" }}>
            创建一个家庭，和照护者一起记录宝宝的日常。
          </Typography>
          <Stack direction="row" sx={{ width: "100%" }}>
            <Button
              fullWidth
              onClick={() => {
                setMode("create");
                setFieldErrors({});
              }}
              variant={mode === "create" ? "contained" : "outlined"}
            >
              创建家庭
            </Button>
            <Button
              fullWidth
              onClick={() => {
                setMode("join");
                setFieldErrors({});
              }}
              variant={mode === "join" ? "contained" : "outlined"}
            >
              加入家庭
            </Button>
          </Stack>
          <Stack
            component="form"
            noValidate
            onSubmit={(event) => void submit(event)}
            spacing={2}
            sx={{ width: "100%" }}
          >
            {mode === "create" ? (
              <TextField
                error={fieldErrors.householdName === true}
                fullWidth
                helperText={fieldErrors.householdName ? "请填写家庭名称" : undefined}
                label="家庭名称"
                required
                value={householdName}
                onChange={(event) => {
                  setHouseholdName(event.target.value);
                  setFieldErrors((current) => ({ ...current, householdName: false }));
                }}
              />
            ) : (
              <TextField
                error={fieldErrors.inviteCode === true}
                fullWidth
                helperText={fieldErrors.inviteCode ? "请填写邀请码" : undefined}
                slotProps={{ htmlInput: { maxLength: 6 } }}
                label="邀请码"
                required
                value={inviteCode}
                onChange={(event) => {
                  setInviteCode(event.target.value.toUpperCase());
                  setFieldErrors((current) => ({ ...current, inviteCode: false }));
                }}
              />
            )}
            <TextField
              error={fieldErrors.nickname === true}
              fullWidth
              helperText={fieldErrors.nickname ? "请填写你的昵称" : undefined}
              label="你的昵称"
              required
              value={nickname}
              onChange={(event) => {
                setNickname(event.target.value);
                setFieldErrors((current) => ({ ...current, nickname: false }));
              }}
            />
            <Button
              disabled={saving}
              startIcon={mode === "create" ? <AddIcon /> : <LoginIcon />}
              type="submit"
              variant="contained"
            >
              {saving ? "处理中…" : mode === "create" ? "创建并开始" : "加入并开始"}
            </Button>
          </Stack>
        </Stack>
      </Paper>
    </Container>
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
  const { showSnackbar } = useAppFeedback();
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState(false);
  const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!name.trim()) {
      setNameError(true);
      return;
    }
    setNameError(false);
    setSaving(true);
    try {
      onCreated(await createBaby(session.householdId, name.trim()));
    } catch (cause) {
      showSnackbar(cause instanceof ApiError ? cause.message : "宝宝创建失败，请稍后重试", "error");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Container maxWidth="sm" sx={{ py: 6 }}>
      <Paper component="section" sx={{ p: 4 }}>
        <Stack component="form" noValidate onSubmit={(event) => void submit(event)} spacing={2}>
          <Typography color="text.secondary" variant="overline">
            {session.householdName}
          </Typography>
          <Typography component="h1" variant="h4">
            先添加宝宝
          </Typography>
          <Typography color="text.secondary">记录会按宝宝分别保存，后续可以在顶部切换。</Typography>
          <TextField
            autoFocus
            error={nameError}
            fullWidth
            helperText={nameError ? "请填写宝宝名称" : undefined}
            label="宝宝名称"
            required
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setNameError(false);
            }}
          />
          <Button disabled={saving} startIcon={<AddIcon />} type="submit" variant="contained">
            {saving ? "保存中…" : "添加宝宝"}
          </Button>
          <Button onClick={onSignOut}>退出当前家庭</Button>
        </Stack>
      </Paper>
    </Container>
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
  const { showSnackbar } = useAppFeedback();
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState(false);
  const [saving, setSaving] = useState(false);
  function close(): void {
    setName("");
    setNameError(false);
    onOpenChange(false);
  }
  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!name.trim()) {
      setNameError(true);
      return;
    }
    setNameError(false);
    setSaving(true);
    try {
      onCreated(await createBaby(session.householdId, name.trim()));
      close();
    } catch (cause) {
      showSnackbar(cause instanceof ApiError ? cause.message : "宝宝创建失败，请稍后重试", "error");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Dialog fullWidth maxWidth="xs" onClose={close} open={open}>
      <DialogTitle>添加宝宝</DialogTitle>
      <Box component="form" noValidate onSubmit={(event) => void submit(event)}>
        <DialogContent>
          <Stack spacing={2}>
            <Typography color="text.secondary">添加后可以在顶部切换不同宝宝的记录。</Typography>
            <TextField
              autoFocus
              error={nameError}
              fullWidth
              helperText={nameError ? "请填写宝宝名称" : undefined}
              label="宝宝名称"
              required
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setNameError(false);
              }}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>取消</Button>
          <Button disabled={saving} type="submit" variant="contained">
            {saving ? "保存中…" : "添加宝宝"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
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
    <FormControl
      size="small"
      sx={{
        color: "inherit",
        maxWidth: { sm: 240, xs: "40vw" },
        minWidth: 0,
        width: "max-content",
      }}
    >
      <Select
        aria-label="选择宝宝"
        autoWidth
        displayEmpty
        value={babyId ?? ""}
        onChange={(event) => onChange(event.target.value)}
        sx={{
          "& .MuiOutlinedInput-notchedOutline": { borderColor: "currentColor" },
          "& .MuiSvgIcon-root": { color: "inherit" },
          color: "inherit",
        }}
      >
        {babies.map((baby) => (
          <MenuItem key={baby.id} value={baby.id}>
            {baby.name}
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
}

function AppTopBar({
  title,
  session,
  babies,
  babyId,
  onBabyChange,
  onAddBaby,
  onSignOut,
}: {
  title: string;
  session: Session | null;
  babies: Baby[];
  babyId: string | null;
  onBabyChange: (id: string) => void;
  onAddBaby: () => void;
  onSignOut: () => void;
}) {
  return (
    <AppBar position="static">
      <Toolbar sx={{ gap: 1 }}>
        <Typography component="h1" sx={{ color: "inherit", flex: 1 }} variant="h6">
          {title}
        </Typography>
        {session && babies.length > 0 && (
          <>
            <BabySwitcher babies={babies} babyId={babyId} onChange={onBabyChange} />
            <Tooltip title="添加宝宝">
              <IconButton aria-label="添加宝宝" color="inherit" onClick={onAddBaby}>
                <PersonAddIcon />
              </IconButton>
            </Tooltip>
          </>
        )}
        {session && (
          <Tooltip title="退出当前家庭">
            <IconButton aria-label="退出当前家庭" color="inherit" onClick={onSignOut}>
              <LogoutIcon />
            </IconButton>
          </Tooltip>
        )}
        <ThemeModeSelector />
      </Toolbar>
    </AppBar>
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
      selected: view === "add",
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

function Navigation({
  wide,
  view,
  onAdd,
  onViewChange,
  canAdd,
}: {
  wide: boolean;
  view: AppView;
  onAdd: () => void;
  onViewChange: (view: AppView) => void;
  canAdd: boolean;
}) {
  const items = navigationItems(view, onAdd, onViewChange, canAdd);
  if (wide)
    return (
      <Paper
        aria-label="主导航"
        component="nav"
        square
        sx={{ position: "fixed", bottom: 0, left: 0, top: 64, width: 200, zIndex: 1 }}
      >
        <List>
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
  return (
    <Paper
      aria-label="底部导航"
      component="nav"
      sx={{
        bottom: 0,
        left: 0,
        pb: "env(safe-area-inset-bottom)",
        position: "fixed",
        right: 0,
        zIndex: 2,
      }}
    >
      <MuiBottomNavigation showLabels value={view}>
        {items.map((item) => (
          <BottomNavigationAction
            aria-current={item.selected ? "page" : undefined}
            disabled={item.disabled}
            icon={item.icon}
            key={item.value}
            label={item.label}
            onClick={item.onClick}
            value={item.value}
          />
        ))}
      </MuiBottomNavigation>
    </Paper>
  );
}

function recordCursorOf(record: RecordItem): RecordCursor {
  return { recordTime: record.recordTime, id: record.id };
}

function mergeRecords(current: RecordItem[], incoming: RecordItem[]): RecordItem[] {
  const byId = new Map(current.map((record) => [record.id, record]));
  for (const record of incoming) byId.set(record.id, record);
  return sortRecordsDescending([...byId.values()]);
}

function AppContent() {
  const { showSnackbar } = useAppFeedback();
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up("md"));
  const [session, setSession] = useState<Session | null>(loadSession);
  const [config, setConfig] = useState<HouseholdConfig | null>(null);
  const [recordTypes, setRecordTypes] = useState<RecordTypeDefinition[]>([]);
  const [babies, setBabies] = useState<Baby[]>([]);
  const [babyId, setBabyId] = useState<string | null>(loadBabyId);
  const [view, setView] = useState<AppView>(mainViewFromLocation);
  const [showVoided, setShowVoided] = useState(true);
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [recordsHasMore, setRecordsHasMore] = useState(false);
  const [recordsCursor, setRecordsCursor] = useState<RecordCursor | null>(null);
  const [loadingMoreRecords, setLoadingMoreRecords] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<RecordItem | null>(null);
  const [recordEdit, setRecordEdit] = useState<{ snapshot?: RecordSnapshot } | null>(null);
  const [recordTypeEditorOpen, setRecordTypeEditorOpen] = useState(isRecordTypeEditorLocation);
  const [recordTypeEditorId, setRecordTypeEditorId] = useState(recordTypeEditorIdFromLocation);
  const [recordTypeCreateOpen, setRecordTypeCreateOpen] = useState(false);
  const [babyDialogOpen, setBabyDialogOpen] = useState(false);
  const [loadingContext, setLoadingContext] = useState(Boolean(session));
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [contextError, setContextError] = useState("");
  const [recordsError, setRecordsError] = useState("");
  const deepLinkFetchRef = useRef(new Set<string>());
  const recordsQueryRef = useRef(0);

  useEffect(() => {
    function syncLocation(): void {
      setRecordTypeEditorOpen(isRecordTypeEditorLocation());
      setRecordTypeEditorId(recordTypeEditorIdFromLocation());
      setView(mainViewFromLocation());
      const route = recordRouteFromLocation();
      if (route) {
        const found = records.find((record) => record.id === route.recordId);
        if (found) setSelectedRecord(found);
        setRecordEdit(route.page === "edit" ? {} : null);
      } else if (!isRecordTypeEditorLocation()) {
        setSelectedRecord(null);
        setRecordEdit(null);
      }
    }
    syncLocation();
    window.addEventListener("popstate", syncLocation);
    return () => window.removeEventListener("popstate", syncLocation);
  }, [records]);

  useEffect(() => {
    if (!session || loadingContext || loadingRecords) return;
    const route = recordRouteFromLocation();
    if (!route) return;
    if (records.some((record) => record.id === route.recordId)) return;
    if (selectedRecord?.id === route.recordId) return;
    if (deepLinkFetchRef.current.has(route.recordId)) return;
    deepLinkFetchRef.current.add(route.recordId);
    void fetchRecord(route.recordId, session.householdId)
      .then((record) => setSelectedRecord(record))
      .catch((cause) => {
        showSnackbar(
          cause instanceof ApiError ? cause.message : "记录加载失败，请稍后重试",
          "error",
        );
      });
  }, [loadingContext, loadingRecords, records, selectedRecord, session, showSnackbar]);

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
      .then(([nextConfig, nextBabies, nextTypes]) => {
        if (!active) return;
        setConfig(nextConfig);
        setRecordTypes(nextTypes);
        setBabies(nextBabies);
        const stored = loadBabyId();
        const nextBaby = nextBabies.some((baby) => baby.id === stored)
          ? stored
          : (nextBabies[0]?.id ?? null);
        setBabyId(nextBaby);
        if (nextBaby) saveBabyId(nextBaby);
      })
      .catch((cause) => {
        if (active) {
          const message =
            cause instanceof ApiError ? cause.message : "家庭数据加载失败，请刷新重试";
          setContextError(message);
          showSnackbar(message, "error");
        }
      })
      .finally(() => {
        if (active) setLoadingContext(false);
      });
    return () => {
      active = false;
    };
  }, [session?.householdId, showSnackbar]);

  useEffect(() => {
    recordsQueryRef.current += 1;
    if (!session || !babyId) {
      setRecords([]);
      setRecordsHasMore(false);
      setRecordsCursor(null);
      setLoadingRecords(false);
      setLoadingMoreRecords(false);
      return;
    }
    let active = true;
    setLoadingRecords(true);
    setLoadingMoreRecords(false);
    setRecordsError("");
    setRecordsHasMore(false);
    setRecordsCursor(null);
    void fetchRecords({ householdId: session.householdId, babyId, includeVoided: showVoided })
      .then((page) => {
        if (!active) return;
        setRecords(page.records);
        setRecordsHasMore(page.hasMore);
        const last = page.records.at(-1);
        setRecordsCursor(last ? recordCursorOf(last) : null);
      })
      .catch((cause) => {
        if (active) {
          const message = cause instanceof ApiError ? cause.message : "记录加载失败，请稍后重试";
          setRecordsError(message);
          showSnackbar(message, "error");
        }
      })
      .finally(() => {
        if (active) setLoadingRecords(false);
      });
    return () => {
      active = false;
    };
  }, [babyId, session?.householdId, showSnackbar, showVoided]);

  function completeOnboarding(next: Session): void {
    saveSession(next);
    setSession(next);
    setView("timeline");
  }
  function changeMainView(next: AppView): void {
    if (view === next) return;
    window.history.pushState({}, "", mainViewUrl(next));
    setRecordTypeEditorOpen(false);
    setRecordTypeCreateOpen(false);
    setView(next);
  }
  function signOut(): void {
    clearSession();
    setSession(null);
    setConfig(null);
    setRecordTypes([]);
    setBabies([]);
    setBabyId(null);
    setRecords([]);
    setRecordsHasMore(false);
    setRecordsCursor(null);
    setSelectedRecord(null);
    setRecordEdit(null);
    setRecordTypeEditorOpen(false);
    setRecordTypeCreateOpen(false);
    setBabyDialogOpen(false);
  }
  function openAddView(): void {
    changeMainView("add");
  }
  function openRecordTypeCreate(): void {
    setRecordTypeCreateOpen(true);
  }
  function openRecordTypeEditor(recordTypeId?: string): void {
    if (!recordTypeId) {
      openRecordTypeCreate();
      return;
    }
    window.history.pushState(
      { recordTypeEditor: true, recordTypeId },
      "",
      recordTypeEditorUrl(recordTypeId),
    );
    setRecordTypeEditorOpen(true);
    setRecordTypeEditorId(recordTypeId);
  }
  function closeRecordTypeEditor(): void {
    window.history.replaceState({}, "", recordTypeEditorUrl());
    setRecordTypeEditorOpen(false);
    setRecordTypeEditorId(null);
    setView("settings");
  }
  function openRecordDetail(record: RecordItem): void {
    window.history.pushState({}, "", recordRouteUrl(record.id, "detail"));
    setSelectedRecord(record);
    setRecordEdit(null);
  }
  function closeRecordDetail(): void {
    window.history.replaceState({}, "", mainViewUrl("timeline"));
    setSelectedRecord(null);
    setRecordEdit(null);
  }
  function openRecordEdit(snapshot?: RecordSnapshot): void {
    if (!selectedRecord) return;
    window.history.pushState({}, "", recordRouteUrl(selectedRecord.id, "edit"));
    setRecordEdit({ snapshot });
  }
  function closeRecordEdit(): void {
    if (selectedRecord)
      window.history.replaceState({}, "", recordRouteUrl(selectedRecord.id, "detail"));
    setRecordEdit(null);
  }
  async function loadMoreRecords(): Promise<void> {
    if (!session || !babyId || !recordsCursor || loadingMoreRecords) return;
    const generation = recordsQueryRef.current;
    setLoadingMoreRecords(true);
    try {
      const page = await fetchRecords({
        householdId: session.householdId,
        babyId,
        includeVoided: showVoided,
        olderThan: recordsCursor,
      });
      if (recordsQueryRef.current !== generation) return;
      setRecords((current) => mergeRecords(current, page.records));
      setRecordsHasMore(page.hasMore);
      const last = page.records.at(-1);
      if (last) setRecordsCursor(recordCursorOf(last));
    } catch (cause) {
      if (recordsQueryRef.current === generation) {
        showSnackbar(
          cause instanceof ApiError ? cause.message : "加载更多记录失败，请稍后重试",
          "error",
        );
      }
    } finally {
      setLoadingMoreRecords(false);
    }
  }
  function replaceRecord(next: RecordItem): void {
    setRecords((current) => {
      if (!current.some((item) => item.id === next.id)) return current;
      if (!showVoided && next.status === "voided") {
        return current.filter((item) => item.id !== next.id);
      }
      return sortRecordsDescending(current.map((item) => (item.id === next.id ? next : item)));
    });
    setSelectedRecord(next);
  }
  function addRecord(next: RecordItem): void {
    setRecords((current) => mergeRecords(current, [next]));
    window.history.replaceState({}, "", mainViewUrl("timeline"));
    setView("timeline");
  }
  async function removeBaby(baby: Baby): Promise<void> {
    if (!session || babies.length <= 1) return;
    await deleteBaby(session.householdId, baby.id);
    const remaining = babies.filter((item) => item.id !== baby.id);
    const nextBabyId = babyId === baby.id ? (remaining[0]?.id ?? null) : babyId;
    setBabies(remaining);
    if (babyId === baby.id) {
      setBabyId(nextBabyId);
      setSelectedRecord(null);
      setRecordEdit(null);
      setRecords([]);
      setRecordsHasMore(false);
      setRecordsCursor(null);
      if (nextBabyId) saveBabyId(nextBabyId);
    }
  }

  if (!session)
    return (
      <>
        <AppTopBar
          babies={[]}
          babyId={null}
          title="开始使用"
          onAddBaby={() => undefined}
          onBabyChange={() => undefined}
          onSignOut={() => undefined}
          session={null}
        />
        <OnboardingView onComplete={completeOnboarding} />
      </>
    );
  if (recordTypeEditorOpen) {
    const editing = recordTypeEditorId
      ? recordTypes.find((item) => item.id === recordTypeEditorId)
      : undefined;
    if (!recordTypeEditorId || !editing)
      return <Typography sx={{ p: 4 }}>正在加载记录类型…</Typography>;
    return (
      <RecordTypeEditorView
        onBack={closeRecordTypeEditor}
        onRecordTypeChange={(updated) => {
          setRecordTypes((current) =>
            current.map((item) => (item.id === updated.id ? updated : item)),
          );
        }}
        onSaved={(saved) => {
          setRecordTypes((current) =>
            editing
              ? current.map((item) => (item.id === saved.id ? saved : item))
              : [...current, saved],
          );
          closeRecordTypeEditor();
        }}
        recordType={editing}
        session={session}
      />
    );
  }
  if (selectedRecord && recordEdit)
    return (
      <AppPage backLabel="详情" eyebrow="记录编辑" onBack={closeRecordEdit} title="编辑记录">
        <RecordEditor
          babyId={selectedRecord.babyId}
          onCancel={closeRecordEdit}
          onSaved={(saved) => {
            replaceRecord(saved);
            closeRecordEdit();
          }}
          record={selectedRecord}
          recordTypes={recordTypes}
          session={session}
          snapshot={recordEdit.snapshot}
        />
      </AppPage>
    );
  if (selectedRecord)
    return (
      <RecordDetail
        onBack={closeRecordDetail}
        onEdit={openRecordEdit}
        onUpdated={replaceRecord}
        record={selectedRecord}
        session={session}
      />
    );

  return (
    <Box sx={{ minHeight: "100dvh", pb: { xs: 8, md: 0 } }}>
      <AppTopBar
        babies={babies}
        babyId={babyId}
        title={appViewTitle(view)}
        onAddBaby={() => setBabyDialogOpen(true)}
        onBabyChange={(id) => {
          setBabyId(id);
          saveBabyId(id);
          setSelectedRecord(null);
        }}
        onSignOut={signOut}
        session={session}
      />
      <Box
        component="main"
        id="main-content"
        sx={{ ml: { md: wide ? "200px" : 0 }, p: { xs: 2, sm: 3 }, pb: { xs: 10, md: 4 } }}
      >
        {loadingContext && <Typography color="text.secondary">正在加载家庭数据…</Typography>}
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
            babies={babies}
            babyId={babyId}
            config={config}
            onAddRecordType={openRecordTypeCreate}
            onConfigChange={setConfig}
            onDeleteBaby={removeBaby}
            onEditRecordType={(item) => openRecordTypeEditor(item.id)}
            onRecordTypesChange={setRecordTypes}
            recordTypes={recordTypes}
            session={session}
          />
        )}
        {!loadingContext &&
          !contextError &&
          config &&
          babies.length > 0 &&
          babyId &&
          view === "timeline" && (
            <Stack spacing={3}>
              <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={showVoided}
                      onChange={(event) => setShowVoided(event.target.checked)}
                    />
                  }
                  label="显示作废记录"
                />
                <Typography color="text.secondary" variant="body2">
                  聚合窗口 {config.groupWindowMinutes} 分钟
                </Typography>
              </Stack>
              {loadingRecords && <Typography color="text.secondary">正在加载记录…</Typography>}
              {!loadingRecords && !recordsError && (
                <RecordTimeline
                  config={config}
                  onSelect={openRecordDetail}
                  records={records}
                  loadMore={{
                    hasMore: recordsHasMore,
                    loading: loadingMoreRecords,
                    onLoadMore: () => void loadMoreRecords(),
                  }}
                />
              )}
            </Stack>
          )}
        {!loadingContext &&
          !contextError &&
          config &&
          babies.length > 0 &&
          babyId &&
          view === "add" && (
            <RecordFlowView
              baby={babies.find((baby) => baby.id === babyId) ?? babies[0]}
              onSaved={addRecord}
              recordTypes={recordTypes}
              session={session}
            />
          )}
      </Box>
      <Navigation
        canAdd={Boolean(babyId)}
        onAdd={openAddView}
        onViewChange={changeMainView}
        view={view}
        wide={wide}
      />
      <AddBabyDialog
        onCreated={(baby) => {
          setBabies((current) => [...current.filter((item) => item.id !== baby.id), baby]);
          setBabyId(baby.id);
          saveBabyId(baby.id);
          showSnackbar("宝宝已添加", "success");
        }}
        onOpenChange={setBabyDialogOpen}
        open={babyDialogOpen}
        session={session}
      />
      <RecordTypeCreateDialog
        onClose={() => setRecordTypeCreateOpen(false)}
        onSaved={(saved) => {
          setRecordTypes((current) => [...current, saved]);
          setRecordTypeCreateOpen(false);
          showSnackbar("记录类型已创建", "success");
        }}
        open={recordTypeCreateOpen}
        session={session}
      />
    </Box>
  );
}

export default function App() {
  return (
    <AppThemeProvider>
      <AppContent />
    </AppThemeProvider>
  );
}
